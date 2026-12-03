from __future__ import annotations

import argparse
from pathlib import Path

from dotenv import load_dotenv

from fitnesstrek_etl.image_uploader import (
    SUPPORTED_IMAGE_SUFFIXES,
    SupabaseRecipeImageUploader,
    resize_recipe_image,
)


def run_image_upload(
    *,
    images_dir: Path,
    source: str,
    dry_run: bool,
    out_dir: Path | None,
) -> int:
    if not images_dir.exists():
        raise FileNotFoundError(f"Images directory does not exist: {images_dir}")

    image_files = sorted(
        p for p in images_dir.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_IMAGE_SUFFIXES
    )

    if dry_run:
        for file_path in image_files:
            pair = resize_recipe_image(file_path, source=source, source_id=file_path.stem)
            if out_dir is not None:
                thumb_out = out_dir / pair.thumb_path
                full_out = out_dir / pair.full_path
                thumb_out.parent.mkdir(parents=True, exist_ok=True)
                full_out.parent.mkdir(parents=True, exist_ok=True)
                thumb_out.write_bytes(pair.thumb_bytes)
                full_out.write_bytes(pair.full_bytes)
            print(
                f"[dry-run] {file_path.name} -> {pair.thumb_path} ({len(pair.thumb_bytes)} B), "
                f"{pair.full_path} ({len(pair.full_bytes)} B)"
            )
        return len(image_files)

    uploaded = 0
    with SupabaseRecipeImageUploader() as uploader:
        for file_path in image_files:
            pair = uploader.process_and_upload(file_path, source=source, source_id=file_path.stem)
            print(f"Uploaded {pair.thumb_path} and {pair.full_path} -> recipes({pair.source_id})")
            uploaded += 1
    return uploaded


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")

    parser = argparse.ArgumentParser(
        description="Resize recipe photos to 200px thumb & 800px full and upload to Supabase Storage"
    )
    parser.add_argument("--images-dir", type=Path, required=True)
    parser.add_argument("--source", type=str, default="foodcom")
    parser.add_argument("--out-dir", type=Path, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    run_image_upload(
        images_dir=args.images_dir,
        source=args.source,
        dry_run=args.dry_run,
        out_dir=args.out_dir,
    )


if __name__ == "__main__":
    main()
