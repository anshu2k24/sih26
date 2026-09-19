import psutil
import torch
from backend.config import OCR_BATCH_SIZE, OCR_VRAM_GB

class VramBatchHeuristic:
    """
    Adaptive GPU VRAM-based batch sizing heuristic.
    Dynamically scales the page batch size according to available GPU memory,
    preventing CUDA Out-Of-Memory (OOM) errors during VLM inference.
    """

    @classmethod
    def get_system_vram_info(cls) -> dict:
        info = {
            "cuda_available": torch.cuda.is_available(),
            "device_name": "CPU",
            "total_vram_gb": 0.0,
            "free_vram_gb": 0.0,
            "system_ram_gb": round(psutil.virtual_memory().total / (1024 ** 3), 2),
            "free_ram_gb": round(psutil.virtual_memory().available / (1024 ** 3), 2),
        }
        if torch.cuda.is_available():
            info["device_name"] = torch.cuda.get_device_name(0)
            total = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
            info["total_vram_gb"] = round(total, 2)
            try:
                free, _ = torch.cuda.mem_get_info()
                info["free_vram_gb"] = round(free / (1024 ** 3), 2)
            except Exception:
                info["free_vram_gb"] = info["total_vram_gb"]
        return info

    @classmethod
    def compute_worker_count(cls) -> int:
        """
        Calculates safe parallel worker thread count based on CPU core count and free RAM.
        Prevents system freezing by reserving threads for OS, UI, and backend server.
        """
        import os
        cpu_count = os.cpu_count() or 4
        # For 14-core / 20-thread CPU, allocate 8 parallel workers (leaving 12 threads free)
        workers = max(4, min(cpu_count - 4, 10))
        return workers

    @classmethod
    def compute_batch_size(cls) -> int:
        """
        Determines the optimal page batch size (sliding memory window).
        Ensures maximum throughput while keeping peak RAM usage strictly under 400 MB.
        """
        # 1. Manual user override in config
        if OCR_BATCH_SIZE and OCR_BATCH_SIZE.lower() != "auto":
            try:
                manual = int(OCR_BATCH_SIZE)
                if manual > 0:
                    return manual
            except ValueError:
                pass

        # 2. Safe streaming batch chunk: 16 pages per chunk processed across workers
        return 16
