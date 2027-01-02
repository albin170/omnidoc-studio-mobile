import os
import re
import sys
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from PySide6.QtCore import QByteArray, QRectF, Qt
from PySide6.QtGui import QColor, QGuiApplication, QImage, QPainter, QPainterPath, QRadialGradient
from PySide6.QtSvg import QSvgRenderer

ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "public" / "brand" / "auron-emblem.svg"
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"
PUBLIC_DIR = ROOT / "public"
IOS_ICON_PATH = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"

BG_OBSIDIAN = QColor("#080D18")
BG_GLOW = QColor("#131F38")


def load_svg_variants() -> tuple[QSvgRenderer, QSvgRenderer]:
    raw_svg = SVG_PATH.read_text(encoding="utf-8")
    # Foreground-only variant: strip outer rounded badge rect + border so emblem floats cleanly on #080D18
    fg_svg = re.sub(
        r'<rect\s+width="128"\s+height="128"\s+rx="28"\s+fill="#0B1222"\s*/>\s*'
        r'<rect\s+x="1\.5"\s+y="1\.5"\s+width="125"\s+height="125"\s+rx="26\.5"[^>]*/>',
        "",
        raw_svg,
        count=1,
    )
    # Match inner arch cutout to #080D18 so emblem blends seamlessly on adaptive background
    fg_svg = fg_svg.replace('fill="#0B1222"', 'fill="#080D18"')
    full_renderer = QSvgRenderer(QByteArray(raw_svg.encode("utf-8")))
    fg_renderer = QSvgRenderer(QByteArray(fg_svg.encode("utf-8")))
    if not full_renderer.isValid() or not fg_renderer.isValid():
        raise RuntimeError(f"Failed to parse {SVG_PATH}")
    return full_renderer, fg_renderer


def render_bg_icon(
    renderer: QSvgRenderer,
    size: int,
    scale: float,
    shape: str,
    opaque: bool = True,
) -> QImage:
    fmt = QImage.Format.Format_RGB32 if opaque else QImage.Format.Format_ARGB32_Premultiplied
    img = QImage(size, size, fmt)
    img.fill(BG_OBSIDIAN if opaque else Qt.GlobalColor.transparent)

    painter = QPainter(img)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)

    if shape == "round":
        clip = QPainterPath()
        clip.addEllipse(QRectF(0, 0, size, size))
        painter.setClipPath(clip)
    elif shape == "rounded":
        clip = QPainterPath()
        r = size * 0.22
        clip.addRoundedRect(QRectF(0, 0, size, size), r, r)
        painter.setClipPath(clip)

    # Background obsidian fill with subtle midnight radial glow
    painter.fillRect(QRectF(0, 0, size, size), BG_OBSIDIAN)
    grad = QRadialGradient(size * 0.5, size * 0.36, size * 0.68)
    grad.setColorAt(0.0, BG_GLOW)
    grad.setColorAt(1.0, BG_OBSIDIAN)
    painter.fillRect(QRectF(0, 0, size, size), grad)

    emblem_size = size * scale
    offset = (size - emblem_size) / 2.0
    renderer.render(painter, QRectF(offset, offset, emblem_size, emblem_size))
    painter.end()
    return img


def render_foreground(renderer: QSvgRenderer, size: int, scale: float = 0.62) -> QImage:
    img = QImage(size, size, QImage.Format.Format_ARGB32_Premultiplied)
    img.fill(Qt.GlobalColor.transparent)
    painter = QPainter(img)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)
    emblem_size = size * scale
    offset = (size - emblem_size) / 2.0
    renderer.render(painter, QRectF(offset, offset, emblem_size, emblem_size))
    painter.end()
    return img


def render_splash(renderer: QSvgRenderer, width: int, height: int) -> QImage:
    img = QImage(width, height, QImage.Format.Format_RGB32)
    img.fill(BG_OBSIDIAN)
    painter = QPainter(img)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)

    grad = QRadialGradient(width * 0.5, height * 0.5, max(width, height) * 0.45)
    grad.setColorAt(0.0, BG_GLOW)
    grad.setColorAt(1.0, BG_OBSIDIAN)
    painter.fillRect(QRectF(0, 0, width, height), grad)

    emblem_size = min(width, height) * 0.32
    x = (width - emblem_size) / 2.0
    y = (height - emblem_size) / 2.0
    renderer.render(painter, QRectF(x, y, emblem_size, emblem_size))
    painter.end()
    return img


def save_png(img: QImage, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not img.save(str(path), "PNG"):
        raise RuntimeError(f"Failed to write {path}")


def main() -> int:
    _app = QGuiApplication(sys.argv[:1])
    _full_renderer, fg_renderer = load_svg_variants()

    densities = [
        ("mipmap-mdpi", 48, 108),
        ("mipmap-hdpi", 72, 162),
        ("mipmap-xhdpi", 96, 216),
        ("mipmap-xxhdpi", 144, 324),
        ("mipmap-xxxhdpi", 192, 432),
    ]
    for folder, icon_px, fg_px in densities:
        d = RES_DIR / folder
        save_png(render_bg_icon(fg_renderer, icon_px, 0.78, "rounded", opaque=False), d / "ic_launcher.png")
        save_png(render_bg_icon(fg_renderer, icon_px, 0.78, "round", opaque=False), d / "ic_launcher_round.png")
        save_png(render_foreground(fg_renderer, fg_px, 0.62), d / "ic_launcher_foreground.png")

    splash_targets = [
        ("drawable", 480, 800),
        ("drawable-port-mdpi", 320, 480),
        ("drawable-port-hdpi", 480, 800),
        ("drawable-port-xhdpi", 720, 1280),
        ("drawable-port-xxhdpi", 960, 1600),
        ("drawable-port-xxxhdpi", 1280, 1920),
        ("drawable-land-mdpi", 480, 320),
        ("drawable-land-hdpi", 800, 480),
        ("drawable-land-xhdpi", 1280, 720),
        ("drawable-land-xxhdpi", 1600, 960),
        ("drawable-land-xxxhdpi", 1920, 1280),
    ]
    for folder, w, h in splash_targets:
        save_png(render_splash(fg_renderer, w, h), RES_DIR / folder / "splash.png")

    # Keep public/favicon.svg identical to canonical AURON emblem
    (PUBLIC_DIR / "favicon.svg").write_text(SVG_PATH.read_text(encoding="utf-8"), encoding="utf-8")

    # PWA icons (opaque solid midnight #080D18 for crisp maskable & iOS home-screen badges)
    save_png(render_bg_icon(fg_renderer, 192, 0.78, "square", opaque=True), PUBLIC_DIR / "pwa-192.png")
    save_png(render_bg_icon(fg_renderer, 512, 0.78, "square", opaque=True), PUBLIC_DIR / "pwa-512.png")
    save_png(render_bg_icon(fg_renderer, 180, 0.78, "square", opaque=True), PUBLIC_DIR / "apple-touch-icon.png")

    # iOS App Store / Home Screen 1024x1024 opaque icon
    save_png(render_bg_icon(fg_renderer, 1024, 0.78, "square", opaque=True), IOS_ICON_PATH)

    print("Generated AURON Android, iOS, and PWA icons + splash screens from public/brand/auron-emblem.svg.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
