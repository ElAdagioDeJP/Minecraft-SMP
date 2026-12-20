"""Convierte las imagenes visibles de la invitacion a WebP optimizado.

- Fotos (banner, modos, pranks): WebP con perdida (quality=80, method=6).
- Logo: WebP quality=90.
- Pixel art (texturas, grietas): WebP sin perdida.
- Se conservan og-image.jpg (compatibilidad con vistas previas sociales) y los SVG.

Uso: python scripts/convert_to_webp.py
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def to_webp(src: Path, dst: Path, *, lossless: bool = False, quality: int = 80) -> tuple[int, int]:
    before = src.stat().st_size if src.exists() else 0
    im = Image.open(src)
    im.load()
    if lossless:
        im.save(dst, format="WEBP", lossless=True, quality=100, method=6)
    else:
        if im.mode in ("P", "LA"):
            im = im.convert("RGBA")
        im.save(dst, format="WEBP", quality=quality, method=6)
    return before, dst.stat().st_size


def main() -> None:
    converted: list[tuple[str, int, int]] = []

    # Fotos principales -> WebP y se retira el original pesado.
    for rel, q in [
        ("images/banner.jpg", 80),
        ("images/banner-1200.jpg", 80),
        ("images/logo-shield-128.png", 90),
    ]:
        src = PUBLIC / rel
        if not src.exists():
            continue
        dst = src.with_suffix(".webp")
        if rel == "images/logo-shield-128.png":
            dst = src.with_name("logo-shield.webp")
        b, a = to_webp(src, dst, quality=q)
        converted.append((rel, b, a))
        src.unlink()

    # Modos y pranks ya eran webp: se recomprimen para aligerar la carga.
    for rel in sorted((PUBLIC / "images" / "modes").glob("*.webp")) + sorted((PUBLIC / "images" / "pranks").glob("*.webp")):
        b, a = to_webp(rel, rel, quality=80)
        converted.append((str(rel.relative_to(PUBLIC)), b, a))

    # Texturas pixel-art -> WebP sin perdida, retirando los PNG.
    pixel_rel = ["textures/dirt-block.png", *[f"textures/cracks/destroy_stage_{i}.png" for i in range(10)]]
    for rel in pixel_rel:
        src = PUBLIC / rel
        if not src.exists():
            continue
        dst = src.with_suffix(".webp")
        b, a = to_webp(src, dst, lossless=True)
        converted.append((rel, b, a))
        src.unlink()

    # Limpieza de PNG viejos de los divisores si quedaron de corridas previas.
    for folder in ("images/safari", "images/grove"):
        for old in (PUBLIC / folder).glob("*.png"):
            old.unlink()

    total_before = sum(b for _, b, _ in converted)
    total_after = sum(a for _, _, a in converted)
    for rel, b, a in converted:
        print(f"{rel}: {b} -> {a} bytes")
    print(f"TOTAL: {total_before} -> {total_after} bytes ({100 * (1 - total_after / total_before):.1f}% menos)")


if __name__ == "__main__":
    main()
