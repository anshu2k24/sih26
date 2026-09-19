import io
import math
import numpy as np
from PIL import Image
import cv2

class ImagePreprocessor:
    """
    Page-level preprocessing engine applying:
    1. Deskewing (rotational alignment via minAreaRect / Hough transforms)
    2. Denoising (bilateral / non-local means noise reduction)
    3. Adaptive Contrast Normalization (CLAHE for faded/faxed/carbon copy recovery)
    """

    @staticmethod
    def pil_to_cv(img: Image.Image) -> np.ndarray:
        """Converts PIL Image (RGB/L) to OpenCV BGR/Grayscale format."""
        if img.mode == "RGBA":
            img = img.convert("RGB")
        arr = np.array(img)
        if len(arr.shape) == 2:
            return arr
        return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)

    @staticmethod
    def cv_to_pil(cv_img: np.ndarray) -> Image.Image:
        """Converts OpenCV image back to PIL Image (RGB)."""
        if len(cv_img.shape) == 2:
            return Image.fromarray(cv_img)
        rgb = cv2.cvtColor(cv_img, cv2.COLOR_BGR2RGB)
        return Image.fromarray(rgb)

    @staticmethod
    def deskew(image: np.ndarray) -> np.ndarray:
        """
        Fast document deskewing: estimates rotation angle on downscaled thumbnail
        and applies affine warp only if rotation is significant (>0.5 deg).
        """
        # Grayscale conversion
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
        (h, w) = gray.shape[:2]

        # Fast angle detection on downscaled representation
        scale_factor = max(1, max(h, w) // 600)
        small_gray = gray[::scale_factor, ::scale_factor]

        # Invert colors so text is foreground (white) on black background
        thresh = cv2.threshold(small_gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]

        coords = np.column_stack(np.where(thresh > 0))
        if len(coords) < 50:
            return image

        angle = cv2.minAreaRect(coords)[-1]
        if angle < -45:
            angle = -(90 + angle)
        elif angle > 45:
            angle = 90 - angle
        else:
            angle = -angle

        # If skew is negligible (< 0.5 deg), skip expensive affine warp
        if abs(angle) < 0.5:
            return image

        center = (w // 2, h // 2)
        m = cv2.getRotationMatrix2D(center, angle, 1.0)
        
        cos = np.abs(m[0, 0])
        sin = np.abs(m[0, 1])
        new_w = int((h * sin) + (w * cos))
        new_h = int((h * cos) + (w * sin))
        m[0, 2] += (new_w / 2) - center[0]
        m[1, 2] += (new_h / 2) - center[1]

        border_val = (255, 255, 255) if len(image.shape) == 3 else 255
        rotated = cv2.warpAffine(
            image, m, (new_w, new_h),
            flags=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=border_val
        )
        return rotated

    @staticmethod
    def denoise(image: np.ndarray) -> np.ndarray:
        """
        Fast noise reduction preserving sharp text edges without slow bilateral filter overhead.
        """
        if len(image.shape) == 3:
            # Fast 3x3 Gaussian smoothing across color channels
            return cv2.GaussianBlur(image, (3, 3), 0)
        else:
            return cv2.GaussianBlur(image, (3, 3), 0)

    @staticmethod
    def adaptive_contrast_normalization(image: np.ndarray) -> np.ndarray:
        """
        Fast CLAHE (Contrast Limited Adaptive Histogram Equalization).
        Normalizes local illumination, sharpening faded inks and photocopied forms.
        """
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        if len(image.shape) == 3:
            lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
            l, a, b = cv2.split(lab)
            cl = clahe.apply(l)
            merged = cv2.merge((cl, a, b))
            return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)
        else:
            return clahe.apply(image)

    @classmethod
    def preprocess_page(cls, image_input) -> Image.Image:
        """
        Full per-page preprocessing pipeline:
        1. Deskew -> 2. Denoise -> 3. Adaptive Contrast Normalization
        Returns clean PIL Image ready for VLM OCR inference.
        """
        if isinstance(image_input, (bytes, bytearray)):
            cv_img = cv2.imdecode(np.frombuffer(image_input, np.uint8), cv2.IMREAD_COLOR)
        elif isinstance(image_input, Image.Image):
            cv_img = cls.pil_to_cv(image_input)
        elif isinstance(image_input, np.ndarray):
            cv_img = image_input
        else:
            raise ValueError(f"Unsupported image input type: {type(image_input)}")

        if cv_img is None:
            raise ValueError("Failed to decode image for preprocessing")

        # 1. Deskew
        deskewed = cls.deskew(cv_img)
        # 2. Denoise
        denoised = cls.denoise(deskewed)
        # 3. Adaptive Contrast Normalization (CLAHE)
        normalized = cls.adaptive_contrast_normalization(denoised)

        return cls.cv_to_pil(normalized)
