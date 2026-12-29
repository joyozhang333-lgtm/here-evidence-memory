"""Outline the MeetAnew signature from Google Fonts' Noto Serif SC 600.
   python3 scripts/wordmark.py path/to/noto-600.ttf
   Requires fonttools. The font is not bundled. Use the text subset 知今MeetAnew.
"""
from pathlib import Path
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.roundingPen import RoundingPen

font = TTFont(sys.argv[1])
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
em = font["head"].unitsPerEm
target = Path("site/brand")
ink, paper, bronze = "#2c2a27", "#faf8f5", "#8b7355"

def mark(color):
    return (f'<g fill="{color}"><path d="M62 32a30 30 0 1 1-30-30v8a22 22 0 1 0 22 22z'
            'M48 32a16 16 0 1 1-16-16v8a8 8 0 1 0 8 8Z"/>'
            '<circle cx="46.5" cy="17.5" r="8.5"/></g>')

def letters(text, size, left, baseline, tracking):
    x = left
    paths = []
    scale = size / em
    for letter in text:
        glyph = glyphs[cmap[ord(letter)]]
        pen = SVGPathPen(glyphs)
        place = TransformPen(RoundingPen(pen, roundFunc=lambda v: round(v, 2)), (scale, 0, 0, -scale, x, baseline))
        glyph.draw(place)
        paths.append(pen.getCommands())
        x += glyph.width * scale + tracking
    return f'<path d="{"".join(paths)}"/>', x - tracking

def save(name, label, content, width=64, color=ink):
    (target / (name + ".svg")).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{label}" viewBox="0 0 {width} 64" '
        f'fill="{color}"><title>{label}</title>{content}</svg>\n')

for suffix, color in [("", bronze), ("-ink", ink), ("-reverse", paper)]:
    save("symbol"+suffix, "知今 MeetAnew", mark(color))
Path("site/mark.svg").write_text((target / "symbol.svg").read_text())
zh, end = letters("知今", 46, 78, 48.25, .1)
en, end_en = letters("MeetAnew", 49, 78, 49, -1.55)
both, end_both = letters("MeetAnew", 48.7, end + 12, 48.9, -1.55)
save("zh", "知今", mark(bronze)+zh, round(end)+2)
save("en", "MeetAnew", mark(bronze)+en, round(end_en)+2)
for name, symbol, color in [("meetanew", bronze, ink), ("ink", ink, ink), ("reverse", paper, paper)]:
    save(name, "知今 MeetAnew", mark(symbol)+zh+both, round(end_both)+2, color)
