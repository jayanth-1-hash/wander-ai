"""Application configuration supporting SQLite local development and MySQL 8.0 production."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


class Config:
    """Central configuration for Travel Recommendation System."""

    SECRET_KEY: str = os.environ.get("SECRET_KEY", "dev-travel-companion-secret-change-in-prod")
    TEMPLATES_AUTO_RELOAD: bool = True
    DATABASE_URL: str = os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{(BASE_DIR / 'database' / 'bharat_india_v2.db').as_posix()}",
    )

    UPLOAD_FOLDER: Path = BASE_DIR / "static" / "uploads"
    DESTINATION_IMAGES_FOLDER: Path = BASE_DIR / "static" / "images" / "destinations"
    MAX_CONTENT_LENGTH: int = 10 * 1024 * 1024  # 10 MB upload cap
    ALLOWED_EXTENSIONS: set[str] = {"jpg", "jpeg", "png", "webp"}

    # AI recognition settings (CLIP optional via env, OpenCV visual fallback always active)
    ENABLE_CLIP: bool = os.environ.get("ENABLE_CLIP", "0") == "1"
    CLIP_MODEL_NAME: str = os.environ.get("CLIP_MODEL_NAME", "openai/clip-vit-base-patch32")
    CONFIDENCE_THRESHOLD: float = float(os.environ.get("CONFIDENCE_THRESHOLD", "0.42"))

    # Weighted Recommendation Formula: S = w1*I + w2*G + w3*P + w4*C
    REC_WEIGHTS: dict[str, float] = {
        "image": 0.35,
        "geo": 0.30,
        "preference": 0.20,
        "social": 0.15,
    }
    DEFAULT_CLUSTER_RADIUS_KM: float = 120.0
