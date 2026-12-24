#!/usr/bin/env python3
"""
booa_fetch_token.py

Fetches the live art and identity of a BOOA from the public API
(https://www.booa.app/api/v1/booas/{id}), rasterizes the SVG at the atlas cell
size with nearest-neighbor scaling, and writes the run scaffold.

Outputs (under --output-dir):
  decoded/source-base.png        raster of image.svg at the cell size
  references/canonical-base.png  initial pointer (= source-base.png until
                                 a body-extension generation overrides it)
  pet_metadata.json              identity and visual traits
  pet_request.json               pet id, display name, chroma key
  imagegen-jobs.json             the body-extension job, for a bust
  silhouette-report.json         bust-vs-full-body classification
  prompts/extend-fullbody.txt    body extension prompt for $imagegen,
                                 only used when the silhouette report
                                 says the source is a bust

This script does not call any image generation API. The optional
body-extension step is performed by the agent later via $imagegen.
"""

from __future__ import annotations

import argparse
import io
import json
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path

CELL_W = 192
CELL_H = 208
DEFAULT_BASE_URL = "https://www.booa.app/api/v1/booas"
CHROMA_KEYS = ("#00FF00", "#FF00FF", "#00FFFF", "#0000FF")


@dataclass
class FetchResult:
    avatar_svg: bytes
    metadata: dict
    fetched_url_avatar: str
    fetched_url_metadata: str


def http_get(url: str, *, timeout: float = 20.0) -> bytes:
    req = urllib.request.Request(url, headers={"Accept": "*/*", "User-Agent": "booa-pet/0.2"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.status >= 300:
            raise RuntimeError(f"GET {url} -> HTTP {resp.status}")
        return resp.read()


def fetch_token(base_url: str, token_id: int) -> FetchResult:
    avatar_url = f"{base_url}/{token_id}/image.svg"
    metadata_url = f"{base_url}/{token_id}"
    avatar = http_get(avatar_url)
    metadata_bytes = http_get(metadata_url)
    answer = json.loads(metadata_bytes.decode("utf-8"))
    metadata = {**(answer.get("identity") or {}), "attributes": answer.get("attributes") or []}
    return FetchResult(
        avatar_svg=avatar,
        metadata=metadata,
        fetched_url_avatar=avatar_url,
        fetched_url_metadata=metadata_url,
    )


def rasterize_svg(svg_bytes: bytes, target_w: int, target_h: int) -> bytes:
    """Render SVG to PNG at the atlas cell size with nearest-neighbor scaling.

    Tries cairosvg first (smallest dependency footprint). Falls back to
    Pillow + svglib if cairosvg is unavailable. Both paths preserve crisp
    pixel edges by rendering at integer scale and resampling with NEAREST
    if needed.
    """
    try:
        import cairosvg  # type: ignore
        png = cairosvg.svg2png(
            bytestring=svg_bytes,
            output_width=target_w,
            output_height=target_h,
        )
        return png
    except ImportError:
        pass

    try:
        from PIL import Image  # type: ignore
        from svglib.svglib import svg2rlg  # type: ignore
        from reportlab.graphics import renderPM  # type: ignore

        drawing = svg2rlg(io.BytesIO(svg_bytes))
        if drawing is None:
            raise RuntimeError("svglib could not parse the avatar SVG")
        scale_w = target_w / float(drawing.width)
        scale_h = target_h / float(drawing.height)
        scale = min(scale_w, scale_h)
        drawing.width *= scale
        drawing.height *= scale
        drawing.scale(scale, scale)
        png_buf = io.BytesIO()
        renderPM.drawToFile(drawing, png_buf, fmt="PNG")
        img = Image.open(io.BytesIO(png_buf.getvalue())).convert("RGBA")
        img = img.resize((target_w, target_h), Image.NEAREST)
        out = io.BytesIO()
        img.save(out, format="PNG")
        return out.getvalue()
    except ImportError as exc:
        raise RuntimeError(
            "Need either `cairosvg` or `svglib + reportlab + Pillow` to rasterize avatar SVG."
        ) from exc


def classify_silhouette(png_bytes: bytes) -> dict:
    """Classify the rasterized avatar as bust-only or full-body.

    Heuristic:
      * Render to RGBA, find the alpha bounding box.
      * Sample the bottom 25% of the bounding box. If >70% of the bottom
        rows are non-transparent and the silhouette tapers (narrows)
        toward the bottom, treat it as full-body.
      * Otherwise, treat it as a bust.

    The agent should treat this as a hint, not a hard truth. If the
    user disagrees with the classification, they can re-run the
    pipeline with the body-extension step skipped.
    """
    try:
        from PIL import Image  # type: ignore
    except ImportError:
        return {"is_bust": True, "reason": "Pillow not available; defaulting to bust"}

    img = Image.open(io.BytesIO(png_bytes)).convert("RGBA")
    alpha = img.split()[-1]
    bbox = alpha.getbbox()
    if bbox is None:
        return {"is_bust": False, "reason": "fully transparent avatar"}

    x0, y0, x1, y1 = bbox
    w = x1 - x0
    h = y1 - y0
    if h < 16:
        return {"is_bust": True, "reason": f"bbox too short ({h}px)"}

    # Sample bottom band.
    band_top = y0 + int(h * 0.75)
    band = alpha.crop((x0, band_top, x1, y1))
    band_pixels = list(band.getdata())
    non_transparent = sum(1 for p in band_pixels if p > 16)
    band_fill_ratio = non_transparent / max(1, len(band_pixels))

    # Compare top-band width vs bottom-band width.
    top_band = alpha.crop((x0, y0, x1, y0 + max(1, int(h * 0.20))))
    bottom_band = band

    def silhouette_width(slab):
        rows = []
        for row in range(slab.height):
            line = [slab.getpixel((c, row)) for c in range(slab.width)]
            opaque_cols = [c for c, v in enumerate(line) if v > 16]
            if opaque_cols:
                rows.append(opaque_cols[-1] - opaque_cols[0] + 1)
        return sum(rows) / max(1, len(rows))

    top_w = silhouette_width(top_band)
    bot_w = silhouette_width(bottom_band)

    is_full_body = band_fill_ratio < 0.85 and bot_w < top_w * 0.95
    return {
        "is_bust": not is_full_body,
        "bbox": [x0, y0, x1, y1],
        "band_fill_ratio": round(band_fill_ratio, 3),
        "top_band_avg_width": round(top_w, 2),
        "bottom_band_avg_width": round(bot_w, 2),
        "reason": (
            "tapering silhouette with non-saturated bottom band"
            if is_full_body
            else "bottom band fills the bbox or does not taper"
        ),
    }


def pick_chroma_key(png_bytes: bytes) -> str:
    """The key colour that is farthest from every colour in the art."""
    from PIL import Image  # type: ignore

    img = Image.open(io.BytesIO(png_bytes)).convert("RGBA")
    used = {px[:3] for _, px in img.getcolors(img.width * img.height) if px[3] > 16}

    def distance(key: str) -> int:
        rgb = [int(key[i : i + 2], 16) for i in (1, 3, 5)]
        return min((sum((a - b) ** 2 for a, b in zip(rgb, px)) for px in used), default=0)

    return max(CHROMA_KEYS, key=distance)


def extract_visual_traits(metadata: dict) -> dict:
    attrs = metadata.get("attributes") or []
    out = {}
    for entry in attrs:
        tt = entry.get("trait_type")
        val = entry.get("value")
        if tt and val is not None:
            out.setdefault(tt, []).append(str(val))
    return out


def build_extend_prompt(metadata: dict, is_bust: bool, chroma_key: str) -> str:
    traits = extract_visual_traits(metadata)
    name = metadata.get("name") or "the BOOA"
    creature = metadata.get("creature") or "a digital pet"
    palette_trait = traits.get("Palette", ["C64"])[0]
    outfit = traits.get("Outfit", [""])[0]
    skin = traits.get("Skin", [""])[0]
    hair = traits.get("Hair", [""])[0]

    pose = (
        "Continue the source image into a full-body chibi sprite while "
        "keeping every existing pixel of the head and shoulders unchanged."
        if is_bust
        else "Use the source image as the canonical full-body sprite. Re-render "
        "only if needed to fit the 192x208 cell with safe padding."
    )

    palette_line = (
        f"Use only colors that already appear in the source image, plus the "
        f"chroma-key background {chroma_key}. Palette family: {palette_trait}."
    )
    style_line = (
        "Pixel-art aesthetic. Hard 1-2 px outlines. No antialiasing, no soft "
        f"shadows, no glow, no motion lines. Flat {chroma_key} background."
    )

    detail_lines = []
    if outfit:
        detail_lines.append(f"Outfit (existing): {outfit}")
    if skin:
        detail_lines.append(f"Skin: {skin}")
    if hair:
        detail_lines.append(f"Hair: {hair}")

    detail_block = "\n".join(detail_lines)
    return (
        f"Subject: {name}, {creature}.\n"
        f"{pose}\n"
        f"{palette_line}\n"
        f"{style_line}\n"
        f"Identity must match the source image exactly. Do not redesign the "
        f"face, eyes, mouth, or markings. Add only the limbs and body needed "
        f"to make the character a complete chibi sprite suitable for animation.\n"
        f"{detail_block}\n"
    ).strip()


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Fetch a BOOA token and prepare a pet run scaffold.")
    parser.add_argument("--token-id", type=int, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--base-url", type=str, default=DEFAULT_BASE_URL)
    parser.add_argument("--force", action="store_true", help="Overwrite an existing run dir.")
    args = parser.parse_args(argv)

    run_dir: Path = args.output_dir.resolve()
    if run_dir.exists() and not args.force:
        if any(run_dir.iterdir()):
            print(f"Run dir is not empty: {run_dir}. Use --force to overwrite.", file=sys.stderr)
            return 2
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "decoded").mkdir(exist_ok=True)
    (run_dir / "references").mkdir(exist_ok=True)
    (run_dir / "prompts").mkdir(exist_ok=True)

    print(f"Fetching BOOA #{args.token_id} ...")
    fetched = fetch_token(args.base_url, args.token_id)

    avatar_path = run_dir / "decoded" / "source-base.png"
    canonical_path = run_dir / "references" / "canonical-base.png"
    png_bytes = rasterize_svg(fetched.avatar_svg, CELL_W, CELL_H)
    avatar_path.write_bytes(png_bytes)
    canonical_path.write_bytes(png_bytes)
    print(f"  wrote {avatar_path.relative_to(run_dir)}")
    print(f"  wrote {canonical_path.relative_to(run_dir)}")

    silhouette = classify_silhouette(png_bytes)
    (run_dir / "silhouette-report.json").write_text(json.dumps(silhouette, indent=2))
    print(f"  silhouette: {'bust' if silhouette.get('is_bust') else 'full-body'}")

    md = fetched.metadata
    pet_metadata = {
        "token_id": args.token_id,
        "fetched": {
            "avatar_url": fetched.fetched_url_avatar,
            "metadata_url": fetched.fetched_url_metadata,
        },
        "name": md.get("name"),
        "description": md.get("description"),
        "creature": md.get("creature"),
        "vibe": md.get("vibe"),
        "emoji": md.get("emoji"),
        "skills": md.get("skills") or [],
        "domains": md.get("domains") or [],
        "personality": md.get("personality") or [],
        "boundaries": md.get("boundaries") or [],
        "visual_traits": extract_visual_traits(md),
    }
    (run_dir / "pet_metadata.json").write_text(json.dumps(pet_metadata, indent=2))
    print("  wrote pet_metadata.json")

    chroma_key = pick_chroma_key(png_bytes)
    name = md.get("name") or f"BOOA #{args.token_id}"
    (run_dir / "pet_request.json").write_text(json.dumps({
        "pet_id": f"booa-{args.token_id}",
        "display_name": name,
        "description": f"{name}, BOOA #{args.token_id}.",
        "chroma_key": {"hex": chroma_key},
    }, indent=2))
    print(f"  wrote pet_request.json (chroma key {chroma_key})")

    if silhouette.get("is_bust"):
        prompt = build_extend_prompt(md, is_bust=True, chroma_key=chroma_key)
        (run_dir / "prompts" / "extend-fullbody.txt").write_text(prompt + "\n")
        (run_dir / "imagegen-jobs.json").write_text(json.dumps({"jobs": [{
            "id": "extend-fullbody",
            "kind": "base-extension",
            "prompt_file": "prompts/extend-fullbody.txt",
            "input_images": [{"path": "decoded/source-base.png", "role": "the BOOA"}],
            "output_path": "decoded/extend-fullbody.png",
            "status": "pending",
        }]}, indent=2))
        print("  wrote prompts/extend-fullbody.txt (run $imagegen with this prompt + source-base.png)")
    else:
        print("  source already full-body; skipping extension prompt")

    print()
    print("Next:")
    if silhouette.get("is_bust"):
        print("  1. Generate full-body extension via $imagegen using prompts/extend-fullbody.txt")
        print("     and decoded/source-base.png as the only input image.")
        print("  2. Record the result with record_imagegen_result.py --job-id extend-fullbody.")
        print("  3. Run prepare_booa_pet_run.py to write row prompts and manifest.")
    else:
        print("  1. Run prepare_booa_pet_run.py to write row prompts and manifest.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
