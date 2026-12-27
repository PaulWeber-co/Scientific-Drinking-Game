#!/usr/bin/env python3
"""Ergänzt die geprüften neueren Meme-Vorlagen und räumt Entfernte weg.

    python3 scripts/memes/import_recent.py
    python3 scripts/memes/import_recent.py --cache /tmp/pegel-recent-memes

Die Quellen stehen in recent.json, jede mit SHA-256-Prüfsumme: Liefert eine
Adresse später ein anderes Bild, bricht der Import ab, statt es zu übernehmen.
Benötigt Pillow (wie import_memegen.py) und für Vorlagen aus Videos ffmpeg.
Der Cache enthält die Originaldateien; die App erhält lokale WebPs mit
höchstens 720 px langer Kante. Nach einer vollständigen Neuerzeugung mit
import_memegen.py erneut ausführen.

Zusätzliche Angaben je Vorlage:
  frame  Standbild: Bildnummer (GIF) oder Sekunde (MP4)
  crop   Ausschnitt [links, oben, rechts, unten] als Anteil des Bildes
  bar    true = weißer Balken über dem Bild, der Text steht darauf. So sehen
         heutige Memes aus; das Bild selbst bleibt frei.
  sp     1 = nur mit Spicy-Schalter
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import subprocess
import tempfile
import urllib.request
from pathlib import Path

from PIL import Image

from import_memegen import MAX_EDGE, OUT_IMG, OUT_JSON, QUALITY, REMOVED, pick_frame

MANIFEST = Path(__file__).with_name("recent.json")

# Balken über dem Bild: Höhe als Anteil der Bildbreite – Platz für drei Zeilen.
# Hochformat zeigt die App schmaler, dort braucht dieselbe Schrift mehr Höhe.
BAR = 0.2
BAR_TALL = 0.3


def still(original: Path, frame: float | None) -> Image.Image:
    """Das Bild einer Quelle, bei Animationen das festgelegte Standbild."""
    if original.suffix == ".mp4":
        png = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", str(frame or 0), "-i", str(original),
             "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
            check=True, capture_output=True,
        ).stdout
        return Image.open(io.BytesIO(png)).convert("RGB")
    with Image.open(original) as raw:
        if frame is not None:
            raw.seek(int(frame))
            return raw.convert("RGB")
        img = pick_frame(raw)
        if img.mode in ("RGBA", "LA", "P"):
            # Durchsichtiges würde sonst schwarz.
            img = img.convert("RGBA")
            white = Image.new("RGBA", img.size, "white")
            white.alpha_composite(img)
            img = white
        return img.convert("RGB")


def prepare(original: Path, source: dict) -> tuple[Image.Image, list[dict]]:
    """Zuschneiden, Balken aufsetzen, verkleinern."""
    img = still(original, source.get("frame"))
    if "crop" in source:
        l, t, r, b = source["crop"]
        img = img.crop((round(l * img.width), round(t * img.height), round(r * img.width), round(b * img.height)))
    boxes = source.get("boxes", [])
    if source.get("bar"):
        bar = round(img.width * (BAR if img.width >= img.height else BAR_TALL))
        framed = Image.new("RGB", (img.width, img.height + bar), "white")
        framed.paste(img, (0, bar))
        img = framed
        share = bar / img.height
        boxes = [{"x": 0.03, "y": round(share * 0.06, 4), "w": 0.94, "h": round(share * 0.88, 4),
                  "c": "black", "f": "thin", "s": "none"}]
    scale = min(1.0, MAX_EDGE / max(img.size))
    if scale < 1.0:
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.LANCZOS)
    return img, boxes


def import_recent(cache: Path) -> None:
    manifest = json.loads(MANIFEST.read_text())
    catalog = json.loads(OUT_JSON.read_text())
    by_id = {entry["id"]: entry for entry in catalog if entry["id"] not in REMOVED}
    cache.mkdir(parents=True, exist_ok=True)
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    prepared: list[tuple[dict, Image.Image]] = []

    # Erst alle Quellen prüfen; ein fehlender Download ändert den Katalog nicht.
    for source in manifest["templates"]:
        tid = source["id"]
        if tid in REMOVED:
            continue
        if not tid or any(ch not in "abcdefghijklmnopqrstuvwxyz0123456789-" for ch in tid):
            raise ValueError(f"Ungültige Vorlagen-ID: {tid}")
        url = source["image"]
        original = cache / f"{tid}{Path(url).suffix}"
        if not original.exists():
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(request, timeout=30) as response:
                original.write_bytes(response.read())
        digest = hashlib.sha256(original.read_bytes()).hexdigest()
        if digest != source["sha256"]:
            raise ValueError(f"Prüfsumme stimmt nicht: {tid}")
        img, boxes = prepare(original, source)
        entry = {
            "id": tid,
            "name": source["name"],
            "w": img.width,
            "h": img.height,
            "boxes": boxes,
            "src": source["source"],
        }
        if source.get("sp"):
            entry["sp"] = 1
        if tid in by_id and by_id[tid] != entry:
            raise ValueError(f"ID ist schon anders belegt; nicht überschrieben: {tid}")
        if tid not in by_id and (OUT_IMG / f"{tid}.webp").exists():
            raise ValueError(f"Bilddatei existiert schon ohne Katalogeintrag: {tid}")
        prepared.append((entry, img))

    for entry, img in prepared:
        target = OUT_IMG / f"{entry['id']}.webp"
        if not target.exists():
            img.save(target, "WEBP", quality=QUALITY, method=6)
        else:
            with Image.open(target) as existing:
                if existing.size != (entry["w"], entry["h"]):
                    raise ValueError(f"Vorhandenes Bild hat falsche Maße: {entry['id']}")
        by_id[entry["id"]] = entry
    for tid in REMOVED:
        (OUT_IMG / f"{tid}.webp").unlink(missing_ok=True)
    entries = sorted(by_id.values(), key=lambda e: e["id"])
    OUT_JSON.write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(prepared)} geprüfte Ergänzungen; {len(entries)} Vorlagen insgesamt")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Ordner für die Originaldateien")
    args = parser.parse_args()
    if args.cache:
        import_recent(args.cache)
    else:
        with tempfile.TemporaryDirectory(prefix="pegel-memes-") as cache:
            import_recent(Path(cache))


if __name__ == "__main__":
    main()
