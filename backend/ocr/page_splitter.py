import io
import logging
import threading
import uuid
from typing import List, Dict, Any, Tuple
from PIL import Image
from backend.ocr.image_preprocessor import ImagePreprocessor

logger = logging.getLogger(__name__)
_pdf_lock = threading.Lock()

try:
    import pypdfium2 as pdfium
except ImportError:
    pdfium = None

class PageData:
    def __init__(
        self,
        page_number: int,
        page_id: str,
        image: Image.Image,
        width: int,
        height: int,
        raw_text: str = ""
    ):
        self.page_number = page_number
        self.page_id = page_id
        self.image = image
        self.width = width
        self.height = height
        self.raw_text = raw_text or ""

    def to_png_bytes(self) -> bytes:
        buf = io.BytesIO()
        self.image.save(buf, format="PNG", optimize=True)
        return buf.getvalue()

    def to_jpeg_bytes(self, quality: int = 90) -> bytes:
        buf = io.BytesIO()
        rgb_img = self.image.convert("RGB") if self.image.mode != "RGB" else self.image
        rgb_img.save(buf, format="JPEG", quality=quality)
        return buf.getvalue()

class PageSplitter:
    """
    Splits any multi-page document (PDF, multi-page TIFF) or single-page image
    into individual preprocessed page units. Extracts native page text when available.
    """

    @classmethod
    def split_document(
        cls,
        file_bytes: bytes,
        file_name: str,
        doc_id: str = None,
        scale: float = 2.0,
        apply_preprocessing: bool = True
    ) -> List[PageData]:
        if not doc_id:
            doc_id = f"doc_{uuid.uuid4().hex[:10]}"

        ext = file_name.split(".")[-1].lower() if "." in file_name else ""
        pages: List[PageData] = []

        if ext == "pdf" or file_bytes[:4] == b"%PDF":
            pages = cls._split_pdf(file_bytes, doc_id, scale, apply_preprocessing)
        else:
            pages = cls._split_image(file_bytes, doc_id, apply_preprocessing)

        return pages

    @classmethod
    def _split_pdf(
        cls,
        file_bytes: bytes,
        doc_id: str,
        scale: float,
        apply_preprocessing: bool
    ) -> List[PageData]:
        pages = []
        if pdfium is not None:
            try:
                with _pdf_lock:
                    pdf = pdfium.PdfDocument(file_bytes)
                    num_pages = len(pdf)
                    for i in range(num_pages):
                        page_num = i + 1
                        page = pdf[i]
                        
                        # Extract embedded text from digital PDF page
                        native_text = ""
                        try:
                            textpage = page.get_textpage()
                            native_text = textpage.get_text_range() or ""
                        except Exception:
                            native_text = ""

                        from backend.ocr.schema_parser import SchemaParser
                        try:
                            clean_text = SchemaParser.clean_document_text(native_text).strip()
                        except Exception:
                            clean_text = native_text.strip()
                        is_digital = len(clean_text) >= 30

                        # Tier 1 Digital Fast Path: if born-digital, render at lightweight scale (1.0)
                        # and skip OpenCV deskew/denoise filters entirely
                        actual_scale = 1.0 if is_digital else min(scale, 1.5)
                        pil_image = page.render(scale=actual_scale).to_pil()
                        
                        if apply_preprocessing and not is_digital:
                            pil_image = ImagePreprocessor.preprocess_page(pil_image)

                        page_id = f"{doc_id}_p{page_num}"
                        pages.append(PageData(
                            page_number=page_num,
                            page_id=page_id,
                            image=pil_image,
                            width=pil_image.width,
                            height=pil_image.height,
                            raw_text=clean_text
                        ))
            except Exception as err:
                logger.warning(f"PDFium decoding failed for doc {doc_id} ({err}); falling back to raster image decoder.")
                try:
                    return cls._split_image(file_bytes, doc_id, apply_preprocessing)
                except Exception as img_err:
                    logger.error(f"Image fallback also failed for doc {doc_id}: {img_err}")
                    return []
        else:
            raise RuntimeError("pypdfium2 is required for high-fidelity PDF page image rendering")

        return pages

    @classmethod
    def _split_image(
        cls,
        file_bytes: bytes,
        doc_id: str,
        apply_preprocessing: bool
    ) -> List[PageData]:
        pages = []
        try:
            with Image.open(io.BytesIO(file_bytes)) as img:
                n_frames = getattr(img, "n_frames", 1)
                for i in range(n_frames):
                    page_num = i + 1
                    if n_frames > 1:
                        img.seek(i)
                    frame = img.convert("RGB")
                    
                    if apply_preprocessing:
                        frame = ImagePreprocessor.preprocess_page(frame)

                    page_id = f"{doc_id}_p{page_num}"
                    pages.append(PageData(
                        page_number=page_num,
                        page_id=page_id,
                        image=frame.copy(),
                        width=frame.width,
                        height=frame.height,
                        raw_text=""
                    ))
        except Exception as e:
            logger.warning(f"Failed to decode image for doc {doc_id}: {e}")
        return pages
