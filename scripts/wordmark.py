"""Draw the Timeply wordmarks from Inter and Noto Sans SC (SIL OFL 1.1).
Run python3 scripts/wordmark.py DIR with @fontsource-variable/inter and
@fontsource/noto-sans-sc v6.0.1 WOFF2 files in DIR. Needs fonttools + brotli.
Only the outlines used in the signature are exported, not the fonts.
"""
from pathlib import Path
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.roundingPen import RoundingPen

directory=Path(sys.argv[1])
target=Path("site/brand")
ink, paper = "#111215","#ffffff"
latin=instantiateVariableFont(TTFont(directory/"inter-latin-wght-normal.woff2"),{"wght":675})
zh_font=TTFont(directory/"noto-sans-sc-chinese-simplified-700-normal.woff2")

def letters(font, text, size, left, baseline, track):
    glyphs=font.getGlyphSet()
    cmap=font.getBestCmap()
    x=left
    scale=size/font["head"].unitsPerEm
    paths=[]
    for c in text:
        glyph=glyphs[cmap[ord(c)]]
        pen=SVGPathPen(glyphs)
        place=TransformPen(RoundingPen(pen,roundFunc=lambda v:round(v,2)),(scale,0,0,-scale,x,baseline))
        glyph.draw(place)
        paths.append(pen.getCommands())
        x+=glyph.width*scale+track
    return f'<path d="{"".join(paths)}"/>', x-track

def save(name,label,content,width=64,color=ink):
    (target/(name+".svg")).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{label}" viewBox="0 0 {width} 64" fill="{color}"><title>{label}</title>{content}</svg>\n')

# Three offset leaves. The silhouette and the counter form the letter T.
def mark():
    return ('<g transform="translate(1 0)">'
        '<path d="M1 14 16 5Q17.5 4 20 4H60Q62 4 60 6L46 15Q44.5 16 42 16H2Q-1 16 1 14Z"/>'
        '<path d="M11 22Q11 20 13 20H25Q27 20 27 22V59Q27 61 25 60L13 53Q11 52 11 50Z"/>'
        '<path d="M31 22Q31 20 33 20H42Q45 20 49 17L51 16V42Q51 44 49 46L33 58Q31 60 31 57Z"/>'
        '</g>')
for suffix,color in [("",ink),("-ink",ink),("-reverse",paper)]:
    save("symbol"+suffix,"Timeply",mark(),color=color)
Path("site/mark.svg").write_text((target/"symbol.svg").read_text())
zh,end=letters(zh_font,"忆序",43,77,47,.45)
en,stop=letters(latin,"Timeply",49,76,48.3,-2.1)
both,finish=letters(latin,"Timeply",47.3,end+13,47.2,-2.1)
save("zh","忆序",mark()+zh,round(end)+2)
save("en","Timeply",mark()+en,round(stop)+3)
for name,color in [("timeply",ink),("ink",ink),("reverse",paper)]:
    save(name,"忆序 Timeply",mark()+zh+both,round(finish)+3,color)
print("mark lengths",round(end)+2,round(stop)+3,round(finish)+3)
