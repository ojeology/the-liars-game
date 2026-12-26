#!/usr/bin/env python3
"""Give this release's Godot pack a unique URL to avoid stale browser caches.

Run after the regular Godot Web export; the WASM engine remains unchanged.
"""
from pathlib import Path
import shutil

web = Path(__file__).resolve().parents[1] / "web"
html = web / "index.html"
source = web / "index.pck"
target = web / "stage4.pck"
content = html.read_text(encoding="utf-8")
needle = '"executable":"index",'
if content.count(needle) != 1 or content.count('"index.pck":') != 1:
    raise SystemExit("Unexpected Godot export configuration; refusing to patch.")
content = content.replace(needle, needle + '"mainPack":"stage4.pck",', 1)
content = content.replace('"index.pck":', '"stage4.pck":', 1)
shutil.copyfile(source, target)
html.write_text(content, encoding="utf-8")
print("Prepared stage4.pck with a version-specific browser URL.")
