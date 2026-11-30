"""'Seven ways to bowl': every game's pin and ball drawn to one scale.

Source file for app/components/lineup-svg.ts. Run from the repo root:
    python3 scripts/graphics/lineup.py            # writes the TS module
    python3 scripts/graphics/lineup.py --preview  # also writes review PNGs to $PREVIEW_DIR (default ./out)

Facts come from app/lib/games.ts and the governing-body specs listed there. Equipment geometry
(inches) is in bsg_kit.EQUIP. One scale per layout, asserted below.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bsg_kit import (EQUIP, chrome_shot, defs, deck_icon, fit, missing_glyphs, pin_and_ball, pin_height,
                     preview_page, rendered_text_sizes, stat_strip, text_width, two_lines)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONTS = os.path.join(ROOT, "public", "fonts")
BRAND = f"{FONTS}/DuxStripeSolid-Regular.woff"
READ7 = f"{FONTS}/Nunito-700.woff2"
READ4 = f"{FONTS}/Nunito-400.woff2"

# key, name, pins, balls label (None = no frames), nuance, record line, phone line
V = [
    ("tenpin", "TENPIN", "10", "2", "Up to a 16 lb ball", "Perfect game: 300", "Up to a 16 lb ball"),
    ("duckpin", "DUCKPIN", "10", "3", "Ball fits between pins", "Record game: 279", "Ball fits between pins"),
    ("rbduck", "RUBBER BAND DUCKPIN", "10", "2", "Banded, livelier pins", "300 has been bowled", "Banded, livelier pins"),
    ("candlepin", "CANDLEPIN", "10", "3", "Fallen pins stay live", "Record game: 245", "Fallen pins stay live"),
    ("fivepin", "FIVE-PIN", "5", "3", "Pins worth 2-3-5-3-2", "Perfect game: 450", "Pins worth 2-3-5-3-2"),
    ("ninepin", "NINE-PIN", "9", None, "Full and clearing", "120 throws a game", "Full and clearing throws"),
    ("texas9", "TEXAS NINE-PIN", "9", "2", "Leave the king for 12", "Pins set by hand", "Leave the king for 12"),
]
SOURCES = ("Drawn to scale from USBC, NDBC, ICBA, C5PBA and WNBA specs; pin outlines simplified. "
           "Texas nine-pin uses tenpin pins and balls; its red king pin is shown.")

# Scale sanity: candlepin vs duckpin height must match the published 15 3/4 in vs 9 1/2 in.
assert abs(pin_height("candlepin") / pin_height("duckpin") - 15.75 / 9.5) < 0.01
assert EQUIP["texas9"]["ball"] == EQUIP["tenpin"]["ball"]


def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;")


def stats_for(pins, balls):
    return [(pins, "PINS"), (balls, "BALLS") if balls else (None, "NO FRAMES")]


def wide():
    W, H, p = 1080, 640, "lw"
    s, floor = 11.5, 352                       # one scale for everything: 11.5 px per inch
    x0, x1 = 70, 1066
    cw = (x1 - x0) / len(V)
    o = [f'<svg class="bsg-wide" viewBox="0 0 {W} {H}" width="100%" role="img" aria-labelledby="{p}-t {p}-d">'
         f'<title id="{p}-t">Seven ways to bowl, drawn to scale</title>'
         f'<desc id="{p}-d">The pin and ball for tenpin, duckpin, rubber band duckpin, candlepin, five-pin, nine-pin '
         f'and Texas nine-pin, drawn at one scale, with pins per rack, balls per frame and the rule that sets each '
         f'game apart.</desc>', defs(p, floor, W)]
    o.append('<rect x="24" y="24" width="4" height="13" rx="1" fill="var(--orange)"/>')
    o.append('<text class="b eyebrow-t" x="36" y="35">EVERY GAME AT ONE SCALE</text>')
    o.append('<text class="b title-t" x="22" y="78">SEVEN WAYS TO BOWL</text>')
    o.append('<text class="r sub-t" x="24" y="104">Pins per rack, balls per frame, and the one rule that makes each game its own.</text>')
    chip = text_width(BRAND, "DRAWN TO SCALE", 11, .18) + 26
    o.append(f'<g transform="translate({W - 24 - chip:.1f} 22)"><rect width="{chip:.1f}" height="26" rx="13" '
             f'fill="var(--accent-soft)" stroke="var(--accent-line)"/><text class="b chip-t" x="{chip / 2:.1f}" y="17" '
             f'text-anchor="middle">DRAWN TO SCALE</text></g>')
    st_y, st_h = 124, floor - 124 + 30
    o.append(f'<rect x="16" y="{st_y}" width="{W - 32}" height="{st_h}" rx="14" fill="url(#{p}-stage)"/>')
    o.append(f'<rect x="16" y="{st_y}" width="{W - 32}" height="{st_h}" rx="14" fill="url(#{p}-spot)"/>')
    o.append(f'<line x1="30" x2="{W - 30}" y1="{st_y + .5}" y2="{st_y + .5}" stroke="#fff" style="stroke-opacity:var(--edge-a)"/>')
    o.append(f'<clipPath id="{p}-stageclip"><rect x="16" y="{st_y}" width="{W - 32}" height="{st_h}" rx="14"/></clipPath>')
    o.append(f'<g clip-path="url(#{p}-stageclip)"><rect class="sweep" x="16" y="{st_y}" width="220" height="{st_h}" '
             f'fill="url(#{p}-sweep)" opacity="0"/></g>')
    # ruler: inches up from the floor
    rx = 42
    o.append(f'<line x1="{rx}" x2="{rx}" y1="{floor}" y2="{floor - 16 * s}" stroke="var(--ghost)"/>')
    for k in range(0, 17):
        y = floor - k * s
        L = 9 if k % 4 == 0 else 4.5
        o.append(f'<line x1="{rx - L}" x2="{rx}" y1="{y:.1f}" y2="{y:.1f}" stroke="var(--ghost)"/>')
        if k % 4 == 0:
            o.append(f'<text class="r ruler-t" x="{rx - 12}" y="{y + 4:.1f}" text-anchor="end">{k}{chr(34) if k else ""}</text>')
    objs, refl = [], []
    for i, (key, *_rest) in enumerate(V):
        cx = x0 + cw * (i + 0.5)
        objs.append(f'<g class="rise" style="--i:{i}">{pin_and_ball(key, cx, floor, s, f"{i}", p)}</g>')
        refl.append(f'<g class="rise" style="--i:{i}">{pin_and_ball(key, cx, floor, s, f"r{i}", p)}</g>')
    o.append(f'<g mask="url(#{p}-rmask)" opacity=".16"><g transform="translate(0 {2 * floor}) scale(1 -1)">{"".join(refl)}</g></g>')
    o.append(f'<line x1="16" x2="{W - 16}" y1="{floor + .5}" y2="{floor + .5}" stroke="var(--line)" stroke-width="1.4"/>')
    o.extend(objs)
    for i, (key, name, pins, balls, nuance, record, _) in enumerate(V):
        cx = x0 + cw * (i + 0.5)
        o.append(deck_icon(key, cx, floor + 78, 0.78, f"--v-{key}", 2.7))
        nl = two_lines(name, BRAND, 15, cw - 12, .06)
        for j, t in enumerate(nl):
            y = floor + 134 - (len(nl) - 1 - j) * 18
            o.append(f'<text class="b name-t" x="{cx:.1f}" y="{y:.1f}" text-anchor="middle" style="font-size:15px">{esc(t)}</text>')
        o.append(stat_strip(key, stats_for(pins, balls), cx, floor + 159, 13.5, cw - 8, BRAND))
        sz = fit(nuance, READ7, 13.5, cw - 6, 13)
        o.append(f'<text class="r line1-t" x="{cx:.1f}" y="{floor + 184}" text-anchor="middle" style="font-size:{sz}px">{esc(nuance)}</text>')
        sz = fit(record, READ4, 13.5, cw - 6, 13)
        o.append(f'<text class="r line-t" x="{cx:.1f}" y="{floor + 204}" text-anchor="middle" style="font-size:{sz}px">{esc(record)}</text>')
    o.append(f'<text class="r src-t" x="24" y="{H - 14}">{esc(SOURCES)}</text>')
    o.append("</svg>")
    return "".join(o)


def narrow():
    W, p = 360, "ln"
    s, cols = 7.5, 2
    cw = (W - 24) / cols
    top, rowh = 112, 236
    rows = 4
    H = top + rows * rowh + 30
    o = [f'<svg class="bsg-narrow" viewBox="0 0 {W} {H}" width="100%" role="img" aria-labelledby="{p}-t">'
         f'<title id="{p}-t">Seven ways to bowl, drawn to scale</title>', defs(p)]
    o.append('<rect x="12" y="14" width="4" height="14" rx="1" fill="var(--orange)"/>')
    o.append('<text class="b eyebrow-t" x="23" y="27" style="font-size:11.5px">EVERY GAME AT ONE SCALE</text>')
    o.append('<text class="b title-t" x="12" y="62" style="font-size:27px">SEVEN WAYS TO BOWL</text>')
    o.append('<text class="r sub-t" x="13" y="88" style="font-size:14px">Every pin and ball drawn to one scale.</text>')
    for i in range(rows * cols):
        r, c = divmod(i, cols)
        cx = 12 + cw * (c + 0.5)
        y0 = top + r * rowh
        floor = y0 + 132
        if c == 0:
            o.append(f'<rect x="6" y="{y0}" width="{W - 12}" height="{floor - y0 + 12}" rx="12" fill="url(#{p}-stage)"/>')
            o.append(f'<line x1="6" x2="{W - 6}" y1="{floor + .5}" y2="{floor + .5}" stroke="var(--line)" stroke-width="1.2"/>')
        if i >= len(V):
            # the spare slot holds the scale key: a 6 in bar at the same scale
            bx = cx - 3 * s
            o.append(f'<line x1="{bx:.1f}" x2="{bx + 6 * s:.1f}" y1="{floor - 30}" y2="{floor - 30}" stroke="var(--dim)" stroke-width="2"/>')
            for k in range(7):
                o.append(f'<line x1="{bx + k * s:.1f}" x2="{bx + k * s:.1f}" y1="{floor - 30}" y2="{floor - (36 if k % 3 == 0 else 33)}" stroke="var(--dim)"/>')
            o.append(f'<text class="r ruler-t" x="{cx:.1f}" y="{floor - 44}" text-anchor="middle" style="font-size:12.5px">6 inches</text>')
            o.append(f'<text class="b name-t" x="{cx:.1f}" y="{floor + 46}" text-anchor="middle" style="font-size:14px">DRAWN TO SCALE</text>')
            o.append(f'<text class="r line-t" x="{cx:.1f}" y="{floor + 70}" text-anchor="middle" style="font-size:13px">Pin outlines simplified</text>')
            continue
        key, name, pins, balls, nuance, record, short = V[i]
        o.append(f'<g class="rise" style="--i:{i}">{pin_and_ball(key, cx, floor, s, f"{i}", p)}</g>')
        nl = two_lines(name, BRAND, 15, cw - 12, .06)
        for j, t in enumerate(nl):
            y = floor + 46 - (len(nl) - 1 - j) * 17
            o.append(f'<text class="b name-t" x="{cx:.1f}" y="{y:.1f}" text-anchor="middle" style="font-size:15px">{esc(t)}</text>')
        o.append(stat_strip(key, stats_for(pins, balls), cx, floor + 69, 14, cw - 8, BRAND))
        sz = fit(short, READ4, 13.5, cw - 6, 12)
        o.append(f'<text class="r line-t" x="{cx:.1f}" y="{floor + 90}" text-anchor="middle" style="font-size:{sz}px">{esc(short)}</text>')
    o.append(f'<text class="r src-t" x="12" y="{H - 10}" style="font-size:12px">Specs: USBC, NDBC, ICBA, C5PBA, WNBA.</text>')
    o.append("</svg>")
    return "".join(o)


CSS = """
.bsg .b{font-family:var(--brand);font-weight:400}
.bsg .r{font-family:var(--read)}
.bsg .eyebrow-t{font-size:11px;letter-spacing:.26em;fill:var(--dim)}
.bsg .title-t{font-size:40px;letter-spacing:.02em;fill:var(--ink)}
.bsg .sub-t{font-size:15px;fill:var(--dim)}
.bsg .chip-t{font-size:11px;letter-spacing:.18em;fill:var(--orange)}
.bsg .ruler-t{font-size:11px;fill:var(--dim)}
.bsg .name-t{letter-spacing:.06em;fill:var(--ink)}
.bsg .stat-t{letter-spacing:.05em;fill:var(--dim)}
.bsg .line1-t{font-weight:700;fill:var(--ink)}
.bsg .line-t{font-weight:400;fill:var(--dim)}
.bsg .src-t{font-size:11.5px;fill:var(--dim)}
.bsg .rise{animation:bsgRise .55s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*70ms)}
.bsg .sweep{animation:bsgSweep 1.4s .35s ease-out both}
@keyframes bsgRise{from{opacity:0;transform:translateY(16px)}}
@keyframes bsgSweep{0%{opacity:.9;transform:translateX(0)}100%{opacity:0;transform:translateX(860px)}}
@media (prefers-reduced-motion:reduce){.bsg .rise,.bsg .sweep{animation:none}}
.bsg-narrow{display:none}
@media (max-width:640px){.bsg-wide{display:none}.bsg-narrow{display:block}}
"""


def write_ts(wide_svg, narrow_svg):
    out = os.path.join(ROOT, "app", "components", "lineup-svg.ts")
    with open(out, "w") as f:
        f.write("// GENERATED by scripts/graphics/lineup.py. Edit the script, not this file.\n")
        f.write(f"export const LINEUP_WIDE = {wide_svg!r};\n".replace("\\'", "'"))
        f.write(f"export const LINEUP_NARROW = {narrow_svg!r};\n".replace("\\'", "'"))
    return out


if __name__ == "__main__":
    w, n = wide(), narrow()
    words = "".join(v[1] for v in V) + "EVERY GAME AT ONE SCALE SEVEN WAYS TO BOWL DRAWN TO SCALE PINS BALLS NO FRAMES 0123456789"
    print("missing glyphs (brand):", missing_glyphs(BRAND, words))
    print("missing glyphs (read):", missing_glyphs(READ7, "".join(v[4] + v[5] + v[6] for v in V) + SOURCES + "·\"6 inches"))
    print("rendered sizes at 1002px (in the exhibit card):", rendered_text_sizes(w, CSS, 1080, 1002))
    print("rendered sizes at 352px:", rendered_text_sizes(n, CSS, 360, 352))
    print("bytes:", len(w), len(n))
    print("wrote", write_ts(w, n))
    if "--preview" in sys.argv:
        out = os.environ.get("PREVIEW_DIR", "out")
        os.makedirs(out, exist_ok=True)
        for theme in ("light", "dark"):
            html = f"{out}/lineup-{theme}.html"
            open(html, "w").write(preview_page(w + n, theme, FONTS, CSS))
            chrome_shot(html, f"{out}/lineup-{theme}-desktop.png", 1140, 720, 1)
            chrome_shot(html, f"{out}/lineup-{theme}-phone.png", 390, 1220, 2)
        print("previews in", out)
