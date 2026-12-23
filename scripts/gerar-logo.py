"""Gera os arquivos de identidade visual da DoeAqui (SVG) — versão escolhida pelo Rodrigo:
selo quadrado arredondado azul-claro com coração + aperto de mão em traço azul royal,
nome "DoeAqui" em azul e assinatura "SOLIDARIEDADE QUE TRANSFORMA" em caixa-alta.

O desenho do coração com aperto de mão parte do ícone "heart-handshake" do Lucide
(licença ISC, uso livre com aviso de copyright — ver public/brand/LICENSE-icone.txt).

Uso (requer Python 3 e `pip install fonttools brotli`):
    python scripts/gerar-logo.py src/app/fonts/PlusJakartaSans-latin-var.woff2 public/brand
"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

EMERALD = "#2563EB"
EMERALD_BRIGHT = "#93C5FD"  # nome sobre fundo escuro
MINT = "#E8EFFE"  # fundo do selo
TEXT_MUTED = "#5B6472"
TEXT_ON_DARK = "#D5DDEA"
INK = "#0F2A5C"

HEART_HANDSHAKE = (
    "M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001"
    "A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3"
    " 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882"
    "a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762"
)


def tile(size=48, bg=MINT, stroke=EMERALD, ring=None):
    """Selo: quadrado arredondado com o ícone centralizado (ícone = 58% do lado)."""
    r = size * 0.23
    icon = size * 0.58
    off = (size - icon) / 2
    sc = icon / 24
    ring_attr = f' stroke="{ring}" stroke-width="{size / 48:.3f}"' if ring else ""
    return (
        f'<rect x="0" y="0" width="{size}" height="{size}" rx="{r:.2f}" fill="{bg}"{ring_attr}/>'
        f'<g transform="translate({off:.3f} {off + size * 0.01:.3f}) scale({sc:.4f})" fill="none" '
        f'stroke="{stroke}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'
        f'<path d="{HEART_HANDSHAKE}"/></g>'
    )


font = TTFont(FONT)
upm = font["head"].unitsPerEm


def instance(weight):
    inst = instantiateVariableFont(font, {"wght": weight}, inplace=False)
    return inst, inst.getGlyphSet(), inst.getBestCmap(), inst["hmtx"]


FONTS = {w: instance(w) for w in (700, 600)}


def text(txt, size, x0, baseline, weight=700, tracking=-0.01):
    inst, gs, cmap, hmtx = FONTS[weight]
    scale = size / upm
    x = x0
    out = []
    for ch in txt:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        out.append(pen.getCommands())
        x += hmtx[g][0] * scale + tracking * size
    width = x - x0 - tracking * size
    return "".join(f'<path d="{p}"/>' for p in out if p), width


def cap(size, weight=700):
    return FONTS[weight][0]["OS/2"].sCapHeight * size / upm


def write(name, w, h, body, title="DoeAqui"):
    (OUT / name).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" role="img" '
        f'aria-labelledby="t"><title id="t">{title}</title>{body}</svg>\n'
    )


# 1) selo isolado (favicon, avatar de redes sociais, app)
write("symbol.svg", 48, 48, tile())

# 2) horizontal com assinatura (como o modelo aprovado)
def horizontal(name_color, tag_color, ring=None, with_tag=True):
    T = 64
    gap = 16
    name_size = 34
    tag_size = 11.5
    x = T + gap
    if with_tag:
        name_base = 8 + cap(name_size)
        tag_base = name_base + 12 + cap(tag_size, 600)
        # centraliza o bloco de texto verticalmente no selo
        block_h = tag_base - 8 + 2
        dy = (T - block_h) / 2 - 8 + 2
        name_base += dy
        tag_base += dy
    else:
        name_base = T / 2 + cap(name_size) / 2
    name, nw = text("DoeAqui", name_size, x, name_base, 700, -0.012)
    body = f'<g>{tile(T, ring=ring)}</g><g fill="{name_color}">{name}</g>'
    width = x + nw
    if with_tag:
        tag, tw = text("SOLIDARIEDADE QUE TRANSFORMA", tag_size, x + 1, tag_base, 600, 0.06)
        body += f'<g fill="{tag_color}">{tag}</g>'
        width = max(width, x + 1 + tw)
    return width + 2, T, body


write("logo-horizontal.svg", *horizontal(EMERALD, TEXT_MUTED))
write("logo-horizontal-white.svg", *horizontal(EMERALD_BRIGHT, TEXT_ON_DARK))
write("logo-compact.svg", *horizontal(EMERALD, TEXT_MUTED, with_tag=False))

# 3) empilhado (centralizado) para materiais impressos e redes
def stacked():
    T = 96
    name_size = 40
    tag_size = 12
    _, nw = text("DoeAqui", name_size, 0, 0)
    _, tw = text("SOLIDARIEDADE QUE TRANSFORMA", tag_size, 0, 0, 600, 0.08)
    W = max(nw, tw, T) + 8
    body = f'<g transform="translate({(W - T) / 2:.2f} 0)">{tile(T)}</g>'
    nb = T + 18 + cap(name_size)
    name, _ = text("DoeAqui", name_size, (W - nw) / 2, nb)
    tb = nb + 14 + cap(tag_size, 600)
    tag, _ = text("SOLIDARIEDADE QUE TRANSFORMA", tag_size, (W - tw) / 2, tb, 600, 0.08)
    body += f'<g fill="{EMERALD}">{name}</g><g fill="{TEXT_MUTED}">{tag}</g>'
    return W, tb + 4, body


write("logo-stacked.svg", *stacked(), title="DoeAqui — Solidariedade que transforma")

print(sorted(p.name for p in OUT.iterdir()))
