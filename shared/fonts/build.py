"""Makes the four font files of Life Pulse: Outfit with the Taka sign of Hind Siliguri.

Outfit has no Taka sign (U+09F3). A phone would take one from another font, with another thickness and height, so this
script puts one into Outfit itself. It only has to run again for a new version of Outfit:

    npm pack @expo-google-fonts/outfit@0.4.3 @expo-google-fonts/hind-siliguri@0.4.1   (and unpack both)
    python3 -m pip install fonttools brotli
    python3 shared/fonts/build.py <folder of outfit> <folder of hind-siliguri>
"""

import sys
from pathlib import Path

from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

TAKA = 0x09F3
WEIGHTS = {"Regular": 400, "Medium": 500, "SemiBold": 600, "Bold": 700}
# Makes the sign as high as the numbers of Outfit.
SCALE = 1.035
TARGET = Path(__file__).parent


def add_taka(font: TTFont, source: TTFont) -> None:
    name = "taka"
    glyphs = source.getGlyphSet()
    source_name = source.getBestCmap()[TAKA]
    size = SCALE * font["head"].unitsPerEm / source["head"].unitsPerEm

    pen = TTGlyphPen(None)
    glyphs[source_name].draw(TransformPen(pen, (size, 0, 0, size, 0, 0)))
    glyph = pen.glyph()
    font.setGlyphOrder([*font.getGlyphOrder(), name])
    font["glyf"][name] = glyph
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (round(glyphs[source_name].width * size), glyph.xMin)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[TAKA] = name


def main(outfit: Path, hind: Path) -> None:
    for style, weight in WEIGHTS.items():
        font = TTFont(outfit / f"{weight}{style}" / f"Outfit_{weight}{style}.ttf")
        add_taka(font, TTFont(hind / f"{weight}{style}" / f"HindSiliguri_{weight}{style}.ttf"))
        font.save(TARGET / f"Outfit-{style}.ttf")
        font.flavor = "woff2"
        font.save(TARGET / f"Outfit-{style}.woff2")


main(Path(sys.argv[1]), Path(sys.argv[2]))
