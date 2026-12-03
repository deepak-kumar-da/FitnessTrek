from __future__ import annotations

import io
import os
from dataclasses import dataclass
from pathlib import Path

import httpx
from PIL import Image, ImageOps

RECIPE_IMAGE_BUCKET = "recipe-images"
THUMB_MAX_PX = 200
FULL_MAX_PX = 800
SUPPORTED_IMAGE_SUFFIXES = (".jpg", ".jpeg", ".png", ".webp")


class ImageUploadError(RuntimeError):
    """Raised when uploading resized recipe images or updating DB paths fails."""


@dataclass(frozen=True, slots=True)
class ResizedImagePair:
    source: str
    source_id: str
    thumb_path: str
    full_path: str
    thumb_bytes: bytes
    full_bytes: bytes


def _to_rgb_jpeg_bytes(image: Image.Image, max_px: int, quality: int = 85) -> bytes:
    transposed = ImageOps.exif_transpose(image)
    if transposed.mode in ("RGBA", "LA", "P"):
        rgba = transposed.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.split()[3])
        rgb = background
    else:
        rgb = transposed.convert("RGB")

    resized = rgb.copy()
    resized.thumbnail((max_px, max_px), Image.Resampling.LANCZOS)

    buffer = io.BytesIO()
    resized.save(buffer, format="JPEG", quality=quality, optimize=True)
    return buffer.getvalue()


def resize_recipe_image(
    image_path: Path,
    *,
    source: str,
    source_id: str,
) -> ResizedImagePair:
    """Resizes a recipe photo into 200 px thumb and 800 px full JPEGs."""
    if not image_path.exists():
        raise FileNotFoundError(f"Recipe image not found: {image_path}")

    safe_source = source.strip().lower().replace("/", "_")
    safe_id = source_id.strip().replace("/", "_")
    thumb_path = f"{safe_source}/{safe_id}/thumb.jpg"
    full_path = f"{safe_source}/{safe_id}/full.jpg"

    with Image.open(image_path) as img:
        thumb_bytes = _to_rgb_jpeg_bytes(img, THUMB_MAX_PX)
        full_bytes = _to_rgb_jpeg_bytes(img, FULL_MAX_PX)

    return ResizedImagePair(
        source=safe_source,
        source_id=source_id.strip(),
        thumb_path=thumb_path,
        full_path=full_path,
        thumb_bytes=thumb_bytes,
        full_bytes=full_bytes,
    )


class SupabaseRecipeImageUploader:
    """Uploads resized recipe thumbnails & full photos and updates recipes DB paths."""

    def __init__(
        self,
        *,
        supabase_url: str | None = None,
        service_role_key: str | None = None,
        bucket: str = RECIPE_IMAGE_BUCKET,
        timeout_seconds: float = 30.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        url = (supabase_url or os.environ.get("SUPABASE_URL") or "").strip().rstrip("/")
        key = (service_role_key or os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if not url or not key:
            raise ImageUploadError(
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment."
            )

        self.base_url = url
        self.service_key = key
        self.bucket = bucket
        self.client = httpx.Client(
            base_url=self.base_url,
            headers={
                "apikey": self.service_key,
                "Authorization": f"Bearer {self.service_key}",
            },
            timeout=timeout_seconds,
            transport=transport,
        )

    def close(self) -> None:
        self.client.close()

    def __enter__(self) -> SupabaseRecipeImageUploader:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def upload_object(self, storage_path: str, payload: bytes) -> None:
        response = self.client.post(
            f"/storage/v1/object/{self.bucket}/{storage_path}",
            content=payload,
            headers={
                "Content-Type": "image/jpeg",
                "x-upsert": "true",
            },
        )
        if response.status_code >= 400:
            raise ImageUploadError(
                f"Storage upload failed ({response.status_code}) for {storage_path}: {response.text[:300]}"
            )

    def update_recipe_image_paths(
        self,
        *,
        source: str,
        source_id: str,
        thumb_path: str,
        full_path: str,
    ) -> None:
        response = self.client.patch(
            "/rest/v1/recipes",
            params={
                "source": f"eq.{source}",
                "source_id": f"eq.{source_id}",
            },
            json={
                "thumb_path": thumb_path,
                "full_path": full_path,
            },
            headers={
                "Content-Type": "application/json",
                "Prefer": "return=minimal",
            },
        )
        if response.status_code >= 400:
            raise ImageUploadError(
                f"DB path update failed ({response.status_code}) for {source}:{source_id}: {response.text[:300]}"
            )

    def process_and_upload(self, image_path: Path, *, source: str, source_id: str) -> ResizedImagePair:
        pair = resize_recipe_image(image_path, source=source, source_id=source_id)
        self.upload_object(pair.thumb_path, pair.thumb_bytes)
        self.upload_object(pair.full_path, pair.full_bytes)
        self.update_recipe_image_paths(
            source=pair.source,
            source_id=pair.source_id,
            thumb_path=pair.thumb_path,
            full_path=pair.full_path,
        )
        return pair
