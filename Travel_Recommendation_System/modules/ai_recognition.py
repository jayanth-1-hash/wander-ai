"""India Top-50 AI Recognition using trained ONNX CLIP ViT-B/32 vector index + geo/hint fusion."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from config import BASE_DIR, Config
from database.models import Destination
from modules.geolocation import haversine_km
from modules.train_india_model import INDEX_FILE, build_india_top50_index, encode_image_clip


@dataclass
class RecognitionCandidate:
    """A candidate Indian destination matched from CLIP embeddings, geo, and hints."""

    destination: Destination
    visual_score: float
    geo_score: float
    combined_confidence: float
    distance_km: float | None


@dataclass
class RecognitionResult:
    """Full output from the recognition pipeline including uncertainty flag."""

    candidates: list[RecognitionCandidate]
    best_destination: Destination | None
    confidence_score: float
    model_used: str
    needs_clarification: bool
    notes: str


def _compute_opencv_signature(image_path: Path) -> np.ndarray | None:
    """Fallback OpenCV HSV + edge descriptor when ONNX CLIP index is unavailable."""
    img = cv2.imread(str(image_path))
    if img is None:
        return None
    resized = cv2.resize(img, (256, 256), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([hsv], [0, 1, 2], None, [12, 8, 8], [0, 180, 0, 256, 0, 256])
    cv2.normalize(hist, hist, alpha=1.0, norm_type=cv2.NORM_L2)
    flat_hist = hist.flatten()

    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 80, 180)
    grid = cv2.resize(edges.astype(np.float32) / 255.0, (8, 8), interpolation=cv2.INTER_AREA).flatten()
    grid_norm = np.linalg.norm(grid)
    if grid_norm > 0:
        grid = grid / grid_norm

    combined = np.concatenate([flat_hist * 0.75, grid * 0.25]).astype(np.float32)
    norm = np.linalg.norm(combined)
    return combined / norm if norm > 0 else combined


def _keyword_hint_boost(dest: Destination, scene_hint: str) -> float:
    """Compute lexical match score when user provides an optional place/scene hint."""
    hint = scene_hint.strip().lower()
    if not hint:
        return 0.0
    tokens = {t for t in hint.replace(",", " ").split() if len(t) >= 2}
    if not tokens:
        return 0.0
    haystack = f"{dest.name} {dest.state} {dest.region} {dest.category} {dest.description}".lower()
    matches = sum(1 for tok in tokens if tok in haystack)
    return min(1.0, matches / max(1, len(tokens)))


def _score_with_trained_clip_index(
    db: Session,
    query_image_path: Path,
    destinations: list[Destination],
) -> dict[int, float] | None:
    """Score uploaded image against the trained India Top-50 ONNX CLIP embedding index."""
    query_vec = encode_image_clip(query_image_path)
    if query_vec is None:
        return None

    if not INDEX_FILE.exists():
        build_india_top50_index(db, INDEX_FILE)
    if not INDEX_FILE.exists():
        return None

    data = np.load(INDEX_FILE)
    indexed_ids = data["destination_ids"].tolist()
    matrix = data["embeddings"]  # shape: (N, 512)

    valid_ids = {d.id for d in destinations}
    raw_sims = matrix @ query_vec

    # Temperature-scaled softmax sharpens genuine matches while staying flat for blank/ambiguous photos
    scaled = (raw_sims - np.max(raw_sims)) * 35.0
    exp_scores = np.exp(scaled)
    probs = exp_scores / np.sum(exp_scores)

    # Blend normalized raw cosine margin + softmax probability into [0, 1]
    spread = float(np.max(raw_sims) - np.median(raw_sims))
    scores: dict[int, float] = {}
    for idx, dest_id in enumerate(indexed_ids):
        if dest_id in valid_ids:
            prob = float(probs[idx])
            margin_factor = min(1.0, max(0.25, spread / 0.08))
            scores[int(dest_id)] = round(min(1.0, prob * margin_factor * 1.4), 4)
    return scores


def identify_destination(
    db: Session,
    image_path: Path,
    exif_lat: float | None = None,
    exif_lon: float | None = None,
    browser_lat: float | None = None,
    browser_lon: float | None = None,
    scene_hint: str = "",
) -> RecognitionResult:
    """Identify the best matching Indian destination from trained CLIP index + geo + hints."""
    destinations = list(db.scalars(select(Destination)).all())
    if not destinations:
        return RecognitionResult(
            candidates=[],
            best_destination=None,
            confidence_score=0.0,
            model_used="none",
            needs_clarification=True,
            notes="India Top-50 destination catalog is empty.",
        )

    anchor_lat = exif_lat if exif_lat is not None else browser_lat
    anchor_lon = exif_lon if exif_lon is not None else browser_lon
    has_exif = exif_lat is not None and exif_lon is not None

    clip_scores = _score_with_trained_clip_index(db, image_path, destinations)
    if clip_scores is not None:
        model_used = "ONNX CLIP ViT-B/32 (India Top-50)"
        query_sig = None
    else:
        model_used = "OpenCV-Visual-Fallback"
        query_sig = _compute_opencv_signature(image_path)

    candidates: list[RecognitionCandidate] = []

    for dest in destinations:
        if clip_scores is not None:
            visual_score = clip_scores.get(dest.id, 0.05)
        else:
            visual_score = 0.20
            if query_sig is not None and dest.image_url.startswith("/static/"):
                ref_path = BASE_DIR / dest.image_url.lstrip("/")
                if ref_path.exists():
                    ref_sig = _compute_opencv_signature(ref_path)
                    if ref_sig is not None:
                        visual_score = max(0.0, min(1.0, float(np.dot(query_sig, ref_sig))))

        hint_score = _keyword_hint_boost(dest, scene_hint)
        if hint_score > 0:
            visual_score = min(1.0, visual_score * 0.45 + hint_score * 0.55)

        distance_km: float | None = None
        geo_score = 0.0
        if anchor_lat is not None and anchor_lon is not None:
            distance_km = haversine_km(anchor_lat, anchor_lon, dest.latitude, dest.longitude)
            geo_score = round(math.exp(-distance_km / 40.0), 4)

        if has_exif:
            combined = 0.45 * visual_score + 0.55 * geo_score
        elif anchor_lat is not None:
            combined = 0.55 * visual_score + 0.45 * geo_score
        else:
            combined = visual_score

        candidates.append(
            RecognitionCandidate(
                destination=dest,
                visual_score=round(visual_score, 4),
                geo_score=round(geo_score, 4),
                combined_confidence=round(min(1.0, combined), 4),
                distance_km=distance_km,
            )
        )

    candidates.sort(key=lambda c: c.combined_confidence, reverse=True)
    top_candidates = candidates[:6]
    best = top_candidates[0] if top_candidates else None
    conf = best.combined_confidence if best else 0.0

    needs_clarification = conf < Config.CONFIDENCE_THRESHOLD
    if has_exif:
        notes = "Matched using EXIF GPS metadata and India Top-50 CLIP visual model."
    elif anchor_lat is not None:
        notes = "EXIF GPS not found; matched using India Top-50 CLIP model + current device GPS."
    elif scene_hint.strip():
        notes = "EXIF GPS not found; matched using India Top-50 CLIP model + scene hint."
    else:
        notes = "EXIF GPS not found; matched using India Top-50 CLIP visual model."

    return RecognitionResult(
        candidates=top_candidates,
        best_destination=best.destination if best else None,
        confidence_score=conf,
        model_used=model_used,
        needs_clarification=needs_clarification,
        notes=notes,
    )
