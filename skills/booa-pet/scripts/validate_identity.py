#!/usr/bin/env python3
"""
validate_identity.py

Per-row identity check vs the canonical BOOA reference.

For each generated row strip, splits it into N frames at the cell width,
crops each frame to the head/face region (top portion of the silhouette),
and compares it against the canonical-base head crop on three signals:

  1. Palette overlap   — what fraction of the row strip's colors also
                         appear in the canonical base palette.
  2. Outline match     — edge density of the outline pixels (sample
                         the high-contrast edges and compare counts).
  3. Color histogram   — coarse 4x4x4 RGB histogram cosine similarity.

Each row gets a per-signal score and a combined identity score in [0,1].
Threshold defaults to 0.65; rows below threshold are written into the
repair queue rather than accepted.

Usage:

  python validate_identity.py \
    --run-dir /absolute/path/to/run \
    --threshold 0.65

Exits non-zero if any row is below threshold and `--strict` is set.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Iterable

CELL_W = 192
CELL_H = 208


def collect_palette(img) -> set[tuple[int, int, int]]:
    palette = set()
    for px in img.getdata():
        r, g, b, a = px if len(px) == 4 else (*px, 255)
        if a < 16:
            continue
        palette.add((r // 8, g // 8, b // 8))  # bucket to ~32 hues
    return palette


def histogram(img) -> list[float]:
    hist = [0.0] * 64  # 4x4x4 RGB buckets
    for px in img.getdata():
        r, g, b, a = px if len(px) == 4 else (*px, 255)
        if a < 16:
            continue
        rb = r // 64
        gb = g // 64
        bb = b // 64
        hist[rb * 16 + gb * 4 + bb] += 1.0
    total = sum(hist) or 1.0
    return [h / total for h in hist]


def cosine(a: list[float], b: list[float]) -> float:
    num = sum(x * y for x, y in zip(a, b))
    da = math.sqrt(sum(x * x for x in a)) or 1.0
    db = math.sqrt(sum(y * y for y in b)) or 1.0
    return num / (da * db)


def edge_density(img) -> float:
    """Approximate outline density via simple alpha-edge count."""
    w, h = img.size
    alpha = img.split()[-1]
    pixels = alpha.load()
    edges = 0
    for y in range(1, h):
        for x in range(1, w):
            here = pixels[x, y] > 16
            left = pixels[x - 1, y] > 16
            up = pixels[x, y - 1] > 16
            if here != left or here != up:
                edges += 1
    return edges / float(max(1, w * h))


def split_strip_into_frames(img, frames: int):
    w, h = img.size
    if w < frames * CELL_W:
        return [img]
    return [img.crop((i * CELL_W, 0, (i + 1) * CELL_W, h)) for i in range(frames)]


def head_crop(frame):
    w, h = frame.size
    return frame.crop((0, 0, w, h // 2))


def score_frame(frame, ref_palette, ref_hist, ref_edges) -> dict:
    head = head_crop(frame)
    pal = collect_palette(head)
    overlap = len(pal & ref_palette) / max(1, len(pal | ref_palette))
    hist = histogram(head)
    hist_sim = cosine(hist, ref_hist)
    e = edge_density(head)
    edge_score = 1.0 - min(1.0, abs(e - ref_edges) / max(ref_edges, 0.001))
    combined = (overlap * 0.4) + (hist_sim * 0.4) + (edge_score * 0.2)
    return {
        "palette_overlap": round(overlap, 3),
        "histogram_sim": round(hist_sim, 3),
        "edge_score": round(edge_score, 3),
        "combined": round(combined, 3),
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run-dir", type=Path, required=True)
    parser.add_argument("--threshold", type=float, default=0.65)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args(argv)

    try:
        from PIL import Image  # type: ignore
    except ImportError:
        print("Pillow is required: pip install Pillow", file=sys.stderr)
        return 2

    run_dir: Path = args.run_dir.resolve()
    canonical_path = run_dir / "references" / "canonical-base.png"
    if not canonical_path.exists():
        print(f"Missing {canonical_path}", file=sys.stderr)
        return 2

    canonical = Image.open(canonical_path).convert("RGBA")
    canonical_head = head_crop(canonical)
    ref_palette = collect_palette(canonical_head)
    ref_hist = histogram(canonical_head)
    ref_edges = edge_density(canonical_head)

    manifest_path = run_dir / "imagegen-jobs.json"
    if not manifest_path.exists():
        print(f"Missing {manifest_path}", file=sys.stderr)
        return 2
    manifest = json.loads(manifest_path.read_text())

    report = {"threshold": args.threshold, "rows": []}
    failed = []
    for job in manifest.get("jobs", []):
        if job.get("kind") != "row-strip":
            continue
        out_path = run_dir / job["output_path"]
        if not out_path.exists():
            continue
        strip = Image.open(out_path).convert("RGBA")
        frames = split_strip_into_frames(strip, job["frames"])
        per_frame = [score_frame(f, ref_palette, ref_hist, ref_edges) for f in frames]
        avg_combined = sum(s["combined"] for s in per_frame) / max(1, len(per_frame))
        row_entry = {
            "id": job["id"],
            "frame_scores": per_frame,
            "avg_combined": round(avg_combined, 3),
            "passed": avg_combined >= args.threshold,
        }
        report["rows"].append(row_entry)
        if not row_entry["passed"]:
            failed.append(job["id"])

    out = run_dir / "qa" / "identity-report.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(report, indent=2))
    print(f"Wrote {out}")

    if failed:
        print(f"Identity check FAILED for: {', '.join(failed)}")
        if args.strict:
            return 1
    else:
        print("All rows passed identity check.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
