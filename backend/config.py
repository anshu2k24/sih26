import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)

# Hugging Face Auth Token
HF_TOKEN = (os.getenv("HF_TOKEN") or "").strip()
if HF_TOKEN:
    os.environ["HF_TOKEN"] = HF_TOKEN
    os.environ["HUGGING_FACE_HUB_TOKEN"] = HF_TOKEN

# Base Data Directory for persistent local storage, uploads & checkpoint manifests
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "backend" / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

UPLOADS_DIR = DATA_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

# Tesseract executable configuration
TESSERACT_PATH = os.getenv("TESSERACT_PATH", r"C:\Program Files\Tesseract-OCR\tesseract.exe").strip()
if os.path.exists(TESSERACT_PATH):
    try:
        import pytesseract
        pytesseract.pytesseract.tesseract_cmd = TESSERACT_PATH
    except Exception:
        pass

# Supabase Credentials (cloud storage)
SUPABASE_URL = (os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or "").strip()
SUPABASE_ANON_KEY = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY") or os.getenv("VITE_SUPABASE_ANON_KEY") or "").strip()
SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "documents").strip()

# Step 1: OCR & Parsing Configuration
OCR_PRIMARY_MODEL = os.getenv("OCR_PRIMARY_MODEL", "./models/nanonets-ocr2-3b").strip()
OCR_ESCALATION_MODEL = os.getenv("OCR_ESCALATION_MODEL", "./models/got-ocr-2.0").strip()
OCR_BATCH_SIZE = os.getenv("OCR_BATCH_SIZE", "auto").strip()
OCR_VRAM_GB = os.getenv("OCR_VRAM_GB", "auto").strip()
OCR_PRIMARY_ENDPOINT = os.getenv("OCR_PRIMARY_ENDPOINT", "").strip()
OCR_ESCALATION_ENDPOINT = os.getenv("OCR_ESCALATION_ENDPOINT", "").strip()
try:
    OCR_CONFIDENCE_THRESHOLD = float(os.getenv("OCR_CONFIDENCE_THRESHOLD", "0.75"))
except ValueError:
    OCR_CONFIDENCE_THRESHOLD = 0.75

# Step 2: Embedding & Vector Store Configuration
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2").strip()
VECTOR_STORE_PATH = os.getenv("VECTOR_STORE_PATH", str(DATA_DIR / "vector_store")).strip()
VECTOR_STORE_URL = os.getenv("VECTOR_STORE_URL", "").strip()
VECTOR_STORE_COLLECTION = os.getenv("VECTOR_STORE_COLLECTION", "oris_telemetry_chunks").strip()

# Step 3 & 4: LLM Chatbot Configuration
LLM_API_KEY = (os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("VITE_GEMINI_API_KEY") or "").strip()
_env_provider = os.getenv("LLM_PROVIDER", "").strip().lower()
if _env_provider == "gemini" or (LLM_API_KEY and (LLM_API_KEY.startswith("AIza") or os.getenv("RAG_LLM_PROVIDER") == "gemini")):
    LLM_PROVIDER = "gemini"
elif _env_provider in ["openai", "ollama", "local"]:
    LLM_PROVIDER = _env_provider
else:
    LLM_PROVIDER = "gemini" if LLM_API_KEY else "local"

LLM_MODEL = os.getenv("LLM_MODEL", os.getenv("RAG_LLM_MODEL", "gemini-2.5-flash")).strip()
if "1.5" in LLM_MODEL:
    LLM_MODEL = "gemini-2.5-flash"
LLM_ENDPOINT = os.getenv("LLM_ENDPOINT", "http://localhost:8000/v1").strip()
try:
    RAG_TOP_K = int(os.getenv("RAG_TOP_K", "5"))
except ValueError:
    RAG_TOP_K = 5
try:
    RAG_SIMILARITY_THRESHOLD = float(os.getenv("RAG_SIMILARITY_THRESHOLD", "0.15"))
except ValueError:
    RAG_SIMILARITY_THRESHOLD = 0.15

# Persistent database paths
MANIFEST_DB_PATH = str(DATA_DIR / "ingestion_manifest.db")
LOCAL_DOCS_DB_PATH = str(DATA_DIR / "documents.db")

def get_config():
    """Returns runtime configuration status for frontend settings / health check."""
    return {
        "supabase_url": SUPABASE_URL,
        "supabase_connected": bool(SUPABASE_URL and SUPABASE_ANON_KEY),
        "ocr_primary_model": OCR_PRIMARY_MODEL,
        "ocr_escalation_model": OCR_ESCALATION_MODEL,
        "ocr_batch_size": OCR_BATCH_SIZE,
        "ocr_vram_gb": OCR_VRAM_GB,
        "embedding_model": EMBEDDING_MODEL,
        "vector_store_collection": VECTOR_STORE_COLLECTION,
        "llm_provider": LLM_PROVIDER,
        "llm_model": LLM_MODEL,
        "rag_top_k": RAG_TOP_K,
        "rag_similarity_threshold": RAG_SIMILARITY_THRESHOLD,
        "tesseract_available": os.path.exists(TESSERACT_PATH),
        "hf_token_configured": bool(HF_TOKEN)
    }
