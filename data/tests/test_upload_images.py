from __future__ import annotations

import io
import json
import sys
from pathlib import Path

import httpx
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fitnesstrek_etl.image_uploader import (  # noqa: E402
    FULL_MAX_PX,
    THUMB_MAX_PX,
    SupabaseRecipeImageUploader,
    resize_recipe_image,
)
from upload_recipe_images import run_image_upload  # noqa: E402


def test_resize_recipe_image_produces_200_and_800_max_dimensions(tmp_path: Path) -> None:
    source_file = tmp_path / "12345.png"
    img = Image.new("RGBA", (1600, 1200), (20, 180, 110, 255))
    img.save(source_file, format="PNG")

    pair = resize_recipe_image(source_file, source="foodcom", source_id="12345")
    assert pair.thumb_path == "foodcom/12345/thumb.jpg"
    assert pair.full_path == "foodcom/12345/full.jpg"

    with Image.open(io.BytesIO(pair.thumb_bytes)) as thumb_img:
        assert max(thumb_img.size) == THUMB_MAX_PX
        assert thumb_img.size == (200, 150)

    with Image.open(io.BytesIO(pair.full_bytes)) as full_img:
        assert max(full_img.size) == FULL_MAX_PX
        assert full_img.size == (800, 600)


def test_uploader_stores_images_and_updates_db_with_paths_only(tmp_path: Path) -> None:
    img_dir = tmp_path / "photos"
    img_dir.mkdir()
    Image.new("RGB", (1000, 1000), (220, 120, 40)).save(img_dir / "9876.jpg", format="JPEG")

    calls: list[tuple[str, str, dict[str, str], object]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "PATCH":
            payload = json.loads(request.content.decode("utf-8"))
            calls.append((request.method, request.url.path, dict(request.url.params), payload))
            return httpx.Response(status_code=204)
        calls.append((request.method, request.url.path, dict(request.url.params), len(request.content)))
        return httpx.Response(status_code=200, json={"Key": request.url.path})

    with SupabaseRecipeImageUploader(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-key",
        transport=httpx.MockTransport(handler),
    ) as uploader:
        pair = uploader.process_and_upload(img_dir / "9876.jpg", source="foodcom", source_id="9876")

    assert pair.thumb_path == "foodcom/9876/thumb.jpg"
    assert pair.full_path == "foodcom/9876/full.jpg"

    assert len(calls) == 3
    assert calls[0][0] == "POST"
    assert calls[0][1] == "/storage/v1/object/recipe-images/foodcom/9876/thumb.jpg"
    assert calls[1][0] == "POST"
    assert calls[1][1] == "/storage/v1/object/recipe-images/foodcom/9876/full.jpg"
    assert calls[2][0] == "PATCH"
    assert calls[2][1] == "/rest/v1/recipes"
    assert calls[2][2] == {"source": "eq.foodcom", "source_id": "eq.9876"}
    assert calls[2][3] == {
        "thumb_path": "foodcom/9876/thumb.jpg",
        "full_path": "foodcom/9876/full.jpg",
    }


def test_dry_run_writes_resized_outputs(tmp_path: Path) -> None:
    img_dir = tmp_path / "raw"
    out_dir = tmp_path / "out"
    img_dir.mkdir()
    Image.new("RGB", (900, 900), (100, 100, 200)).save(img_dir / "rec-1.jpg", format="JPEG")

    count = run_image_upload(images_dir=img_dir, source="custom", dry_run=True, out_dir=out_dir)
    assert count == 1
    assert (out_dir / "custom" / "rec-1" / "thumb.jpg").exists()
    assert (out_dir / "custom" / "rec-1" / "full.jpg").exists()
