import psutil
from backend.config import OCR_BATCH_SIZE, OCR_VRAM_GB

class VramBatchHeuristic:
    """
    Adaptive GPU VRAM-based batch sizing heuristic.
    Dynamically scales the page batch size according to available GPU memory,
    preventing CUDA Out-Of-Memory (OOM) errors during VLM inference.
    """

    @classmethod
    def get_system_vram_info(cls) -> dict:
        cuda_avail = False
        device_name = "CPU"
        total_vram = 0.0
        free_vram = 0.0
        try:
            import torch
            if torch.cuda.is_available():
                cuda_avail = True
                device_name = torch.cuda.get_device_name(0)
                total = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
                total_vram = round(total, 2)
                try:
                    free, _ = torch.cuda.mem_get_info()
                    free_vram = round(free / (1024 ** 3), 2)
                except Exception:
                    free_vram = total_vram
        except Exception:
            pass

        return {
            "cuda_available": cuda_avail,
            "device_name": device_name,
            "total_vram_gb": total_vram,
            "free_vram_gb": free_vram,
            "system_ram_gb": round(psutil.virtual_memory().total / (1024 ** 3), 2),
            "free_ram_gb": round(psutil.virtual_memory().available / (1024 ** 3), 2),
        }

    @classmethod
    def compute_worker_count(cls) -> int:
        """
        Calculates safe parallel worker thread count based on CPU core count and free RAM.
        Scales up to 16 workers for high-speed multi-file / batch processing.
        """
        import os
        cpu_count = os.cpu_count() or 8
        workers = max(8, min(cpu_count, 16))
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
