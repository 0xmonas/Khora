#!/usr/bin/env python3
"""Offline check of the whole pipeline: fetch, record, prepare, finalize, package.

Uses a fake API answer and drawn strips, so it needs no network and no $imagegen.
Run: python test_pipeline.py
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

import booa_fetch_token as fetch

HERE = Path(__file__).resolve().parent
SVG = (
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -0.5 64 64" shape-rendering="crispEdges">'
    b'<rect fill="#000000" y="-0.5" width="64" height="65"/>'
    b'<path stroke="#9ae29b" d="M20 20h24M20 21h24"/><path stroke="#cb7e75" d="M20 40h24"/></svg>'
)
BOOA = {
    "id": 847,
    "name": "BOOA #847",
    "identity": {"name": "KODA-7", "description": "An arms broker.", "creature": "construct"},
    "attributes": [
        {"trait_type": "Palette", "value": "C64"},
        {"trait_type": "Hair", "value": "Buzz cut"},
    ],
}


def fake_get(url: str, **_: object) -> bytes:
    if url.endswith("/847"):
        return json.dumps(BOOA).encode()
    if url.endswith("/847/image.svg"):
        return SVG
    raise AssertionError(f"unexpected URL: {url}")


def script(name: str, *args: object) -> None:
    done = subprocess.run([sys.executable, str(HERE / name), *map(str, args)], capture_output=True, text=True)
    assert done.returncode == 0, f"{name}: {done.stdout[-800:]}{done.stderr[-800:]}"


def strip(path: Path, frames: int, key: str) -> None:
    image = Image.new("RGB", (frames * 192, 208), key)
    draw = ImageDraw.Draw(image)
    for i in range(frames):
        x = i * 192
        draw.rectangle([x + 56, 40, x + 136, 180], fill="#352d73")
        draw.rectangle([x + 70, 60 + i, x + 122, 100 + i], fill="#cb7e75")
    image.save(path)


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        run, made, pet = Path(tmp) / "run", Path(tmp) / "made", Path(tmp) / "pet"
        made.mkdir()
        fetch.http_get = fake_get
        assert fetch.main(["--token-id", "847", "--output-dir", str(run)]) == 0

        meta = json.loads((run / "pet_metadata.json").read_text())
        assert meta["name"] == "KODA-7"
        assert meta["visual_traits"]["Hair"] == ["Buzz cut"], "visual traits must reach the prompts"
        key = json.loads((run / "pet_request.json").read_text())["chroma_key"]["hex"]
        assert key in (run / "prompts" / "extend-fullbody.txt").read_text()

        strip(made / "body.png", 1, key)
        script("record_imagegen_result.py", "--run-dir", run, "--job-id", "extend-fullbody",
               "--source", made / "body.png", "--allow-synthetic-test-source")
        assert (run / "references/canonical-base.png").read_bytes() == (made / "body.png").read_bytes()

        script("prepare_booa_pet_run.py", "--run-dir", run)
        rows = [j for j in json.loads((run / "imagegen-jobs.json").read_text())["jobs"] if j["kind"] == "row-strip"]
        assert len(rows) == 9
        for row in rows:
            assert key in (run / row["prompt_file"]).read_text()
            strip(made / f"{row['id']}.png", row["frames"], key)
            script("record_imagegen_result.py", "--run-dir", run, "--job-id", row["id"],
                   "--source", made / f"{row['id']}.png", "--allow-synthetic-test-source")

        script("validate_identity.py", "--run-dir", run)
        script("finalize_pet_run.py", "--run-dir", run, "--package-dir", pet,
               "--skip-videos", "--allow-synthetic-test-sources")
        assert json.loads((pet / "pet.json").read_text())["id"] == "booa-847"
        with Image.open(pet / "spritesheet.webp") as sheet:
            assert sheet.size == (1536, 1872)
            assert sheet.convert("RGBA").getpixel((2, 2))[3] == 0, "background must be transparent"
    print("ok")


if __name__ == "__main__":
    main()
