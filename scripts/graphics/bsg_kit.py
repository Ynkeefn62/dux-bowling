"""bsg_kit.py - broadcast-grade sports graphics toolkit (Dux Bowling edition).

Geometry, true-scale bowling equipment, theme tokens, text fitting and rendering helpers
for building explainer graphics as SVG (inline in the Next.js site or exported).
Units: inches for equipment; the caller picks px-per-inch (one scale per graphic).
"""
import math, os, subprocess, json

# ---------------------------------------------------------------- theme tokens
# Copied from duxbowling.com app/globals.css (light default, dark via prefers-color-scheme).
DUX = {
    "light": dict(bg="#f7f6f2", panel="#ffffff", panel2="#f1eee6", line="#e2ddd0", ink="#151a2e",
                  dim="#585f78", ghost="#8a8fa5", orange="#bf5619", orange_soft="#e8834a",
                  hot="#a4451a", accent_line="#e0b191", accent_soft="#fdf1e8", ok="#2f7a45"),
    "dark": dict(bg="#141a30", panel="#1c2440", panel2="#0f1526", line="#2a3355", ink="#f2ede4",
                 dim="#8b93b8", ghost="#5a6285", orange="#e8834a", orange_soft="#e8834a",
                 hot="#ff8a50", accent_line="#6b3a1e", accent_soft="#1f1729", ok="#7ed17e"),
}
# One accent per variation (light, dark). All >= 4.5:1 on --panel in both themes.
VARIATION_ACCENT = {
    "tenpin": ("#2b59c3", "#7da2ff"), "duckpin": ("#bf5619", "#e8834a"),
    "rbduck": ("#0e7c7b", "#4fd1c5"), "candlepin": ("#7044c4", "#b794f4"),
    "fivepin": ("#c0392b", "#ff7b72"), "ninepin": ("#2e7d32", "#74d38a"),
    "texas9": ("#a3306f", "#f28cc6"),
}


def css_tokens():
    """CSS block: the component's own variables, derived from the site tokens, both themes."""
    lt = ";".join(f"--v-{k}:{v[0]}" for k, v in VARIATION_ACCENT.items())
    dk = ";".join(f"--v-{k}:{v[1]}" for k, v in VARIATION_ACCENT.items())
    return (f".bsg{{{lt};--pin-hi:#ffffff;--pin-lo:#dcd6c8;--pin-stroke:#8a8fa5;--band:#23283a;"
            f"--shadow-a:.16;--edge-a:.5}}\n"
            f"@media (prefers-color-scheme: dark){{.bsg{{{dk};--pin-hi:#fbf8f2;--pin-lo:#bfb7a8;"
            f"--pin-stroke:#0f1526;--band:#0b0f1d;--shadow-a:.45;--edge-a:.07}}}}\n"
            f".bsg[data-theme=light]{{{lt};--pin-hi:#ffffff;--pin-lo:#dcd6c8;--pin-stroke:#8a8fa5;--band:#23283a;--shadow-a:.16;--edge-a:.5}}\n"
            f".bsg[data-theme=dark]{{{dk};--pin-hi:#fbf8f2;--pin-lo:#bfb7a8;--pin-stroke:#0f1526;--band:#0b0f1d;--shadow-a:.45;--edge-a:.07}}\n")


def contrast(a, b):
    """WCAG 2 contrast ratio between two hex colors."""
    def lum(h):
        h = h.lstrip("#"); r, g, b_ = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b_)
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


# ---------------------------------------------------------------- path helpers
def f2(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def catmull(points):
    """Open polyline -> smooth cubic Bezier 'C' segments (Catmull-Rom, tension 0.5).
    Returns path data WITHOUT the initial M."""
    pts = [points[0]] + list(points) + [points[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append("C" + " ".join(f2(v) for v in (*c1, *c2, *p2)))
    return "".join(out)


# ---------------------------------------------------------------- equipment (inches)
# Pin profiles: (height above base, diameter). Key stations match governing-body specs;
# stations between them are a smooth, simplified silhouette (say so on the graphic).
def _cap(h_top, r):
    """Round head: points on a circle of radius r whose top is h_top."""
    c = h_top - r
    return [(c + r * math.sin(math.radians(a)), 2 * r * math.cos(math.radians(a))) for a in (0, 35, 65, 85, 90)]

TENPIN = [(0, 2.031), (0.75, 2.828), (2.25, 3.906), (3.375, 4.510), (4.5, 4.766), (5.875, 4.563),
          (7.25, 3.703), (8.625, 2.472), (9.375, 1.965), (10.0, 1.797), (10.875, 1.870),
          (11.75, 2.094), (12.625, 2.406)] + _cap(15.0, 1.273)        # USBC: 15 in, 4.766 belly @4.5, neck 1.797 @10, top R 1.273


def _remap(profile, h_map, d_scale, base_d=None):
    out = [(h_map(h), d * d_scale) for h, d in profile]
    if base_d is not None:
        out[0] = (0, base_d)
        out[1] = (out[1][0], (out[1][1] + base_d) / 2 + 0.15)
    return out

# Duckpin (NDBC/NDYA: 9.5 in tall, belly 4 1/8, base 1 3/8): tenpin shape rescaled to those numbers.
DUCKPIN = _remap(TENPIN, lambda h: h * 9.5 / 15, 4.125 / 4.766, base_d=1.375)
# Five-pin (C5PBA profile table; height 12.5 in incl. 2011 base): measured stations + round head.
FIVEPIN = [(0, 1.625), (1, 2.844), (2, 4.000), (3, 4.188), (4, 4.063), (5, 3.625), (6, 2.969),
           (7, 2.188), (8.5, 1.500), (10, 1.781)] + _cap(12.5, 1.031)
# Candlepin (15 3/4 in, 2 15/16 max at mid-height, 1 3/4 ends, no top or bottom).
CANDLEPIN = [(h, 1.75 + (2.937 - 1.75) * (1 - ((h - 7.875) / 7.875) ** 2)) for h in
             [0, 1.5, 3.5, 5.5, 7.875, 10.25, 12.25, 14.25, 15.75]]
# Nine-pin NF (WNBA: ~400 mm tall, 110 mm max at 90 mm): tenpin shape remapped.
NINEPIN = _remap(TENPIN, lambda h: (h / 4.5 * 3.54) if h <= 4.5 else 3.54 + (h - 4.5) / 10.5 * (15.75 - 3.54),
                 4.33 / 4.766)

EQUIP = {  # pin profile, flat top?, band (center h, height, OD) or None, ball diameter, finger holes
    "tenpin":    dict(profile=TENPIN, flat_top=False, band=None, ball=8.5, holes=True, stripes=True),
    "duckpin":   dict(profile=DUCKPIN, flat_top=False, band=None, ball=5.0, holes=False, stripes=False),
    "rbduck":    dict(profile=DUCKPIN, flat_top=False, band=(2.85, 0.9, 5.0), ball=5.0, holes=False, stripes=False),
    "candlepin": dict(profile=CANDLEPIN, flat_top=True, band=None, ball=4.5, holes=False, stripes=False),
    "fivepin":   dict(profile=FIVEPIN, flat_top=False, band=(3.0, 1.0, 5.0), ball=5.0, holes=False, stripes=False),
    "ninepin":   dict(profile=NINEPIN, flat_top=False, band=None, ball=6.30, holes=False, stripes=False),
    # Texas nine-pin: tenpin-size pins and tenpin balls; the drawn pin is the red king.
    "texas9":    dict(profile=TENPIN, flat_top=False, band=None, ball=8.5, holes=True, stripes=False, king=True),
}


def pin_height(key):
    return EQUIP[key]["profile"][-1][0]


def pin_width(key):
    e = EQUIP[key]; w = max(d for _, d in e["profile"])
    return max(w, e["band"][2]) if e["band"] else w


def pin_d(profile, cx, floor, s, flat_top=False):
    """SVG path for a pin standing on `floor` (y grows down), s = px per inch."""
    left = [(cx - d / 2 * s, floor - h * s) for h, d in profile]
    right = [(cx + d / 2 * s, floor - h * s) for h, d in reversed(profile)]
    if flat_top:
        return (f"M{f2(left[0][0])} {f2(left[0][1])}" + catmull(left) +
                f"L{f2(right[0][0])} {f2(right[0][1])}" + catmull(right) + "Z")
    side = left + right[1:]                  # through the apex, so the head comes out round
    return f"M{f2(side[0][0])} {f2(side[0][1])}" + catmull(side) + "Z"


def pin_svg(key, cx, floor, s, uid, pid="bsg"):
    e = EQUIP[key]
    d = pin_d(e["profile"], cx, floor, s, e["flat_top"])
    shade = "kingShade" if e.get("king") else "pinShade"
    out = [f'<clipPath id="{pid}-clip-{uid}"><path d="{d}"/></clipPath>',
           f'<path d="{d}" fill="url(#{pid}-{shade})" stroke="var(--pin-stroke)" stroke-width="1.1"/>']
    if e["stripes"]:            # the two red neck stripes every tenpin bowler knows
        for h in (9.05, 9.75):
            out.append(f'<rect clip-path="url(#{pid}-clip-{uid})" x="{f2(cx - 3 * s)}" y="{f2(floor - (h + 0.42) * s)}" '
                       f'width="{f2(6 * s)}" height="{f2(0.42 * s)}" fill="#c8102e"/>')
    if e["band"]:
        hc, bh, od = e["band"]
        out.append(f'<rect x="{f2(cx - od / 2 * s)}" y="{f2(floor - (hc + bh / 2) * s)}" width="{f2(od * s)}" '
                   f'height="{f2(bh * s)}" rx="{f2(bh * s * 0.45)}" fill="var(--band)"/>')
    return "".join(out)


def ball_svg(cx, floor, diameter, s, accent, holes=False, pid="bsg"):
    r = diameter / 2 * s; cy = floor - r
    out = [f'<circle cx="{f2(cx)}" cy="{f2(cy)}" r="{f2(r)}" fill="var({accent})"/>',
           f'<circle cx="{f2(cx)}" cy="{f2(cy)}" r="{f2(r)}" fill="url(#{pid}-ballSheen)"/>']
    if holes:   # thumb + two finger holes on the visible face
        for dx, dy, rr in ((-0.18, -0.12, 0.07), (0.14, -0.30, 0.06), (0.30, -0.12, 0.06)):
            out.append(f'<ellipse cx="{f2(cx + dx * r * 2)}" cy="{f2(cy + dy * r * 2)}" rx="{f2(rr * r * 2)}" '
                       f'ry="{f2(rr * r * 2 * 0.8)}" fill="#0b0f1d" opacity=".55"/>')
    return "".join(out)


def contact_shadow(cx, floor, width, pid="bsg"):
    return (f'<ellipse cx="{f2(cx)}" cy="{f2(floor + 1)}" rx="{f2(width * 0.62)}" ry="{f2(max(3, width * 0.09))}" '
            f'fill="url(#{pid}-contact)"/>')


def defs(pid, floor=None, width=None):
    """Shared paint for one SVG. Every id carries the SVG's own prefix (React: useId()). Pass floor/width to
    get a reflection mask ({pid}-rmask) for mirrored objects under the floor line."""
    p = pid
    refl = ""
    if floor is not None:
        refl = (f'<linearGradient id="{p}-rf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/>'
                f'<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
                f'<mask id="{p}-rmask" maskUnits="userSpaceOnUse" x="0" y="{floor}" width="{width}" height="40">'
                f'<rect x="0" y="{floor}" width="{width}" height="40" fill="url(#{p}-rf)"/></mask>')
    return (f'<defs><linearGradient id="{p}-pinShade" x1="0" x2="1" y1="0" y2="0">'
            f'<stop offset="0" style="stop-color:var(--pin-lo)"/><stop offset=".34" style="stop-color:var(--pin-hi)"/>'
            f'<stop offset=".58" style="stop-color:var(--pin-hi)"/><stop offset="1" style="stop-color:var(--pin-lo)"/></linearGradient>'
            f'<linearGradient id="{p}-kingShade" x1="0" x2="1" y1="0" y2="0">'
            f'<stop offset="0" stop-color="#8f0b22"/><stop offset=".34" stop-color="#d42a43"/>'
            f'<stop offset=".58" stop-color="#d42a43"/><stop offset="1" stop-color="#8f0b22"/></linearGradient>'
            f'<radialGradient id="{p}-ballSheen" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".6"/>'
            f'<stop offset=".38" stop-color="#fff" stop-opacity=".06"/><stop offset=".8" stop-color="#000" stop-opacity=".12"/>'
            f'<stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>'
            f'<radialGradient id="{p}-contact"><stop offset="0" stop-color="#000" style="stop-opacity:var(--shadow-a)"/>'
            f'<stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
            f'<linearGradient id="{p}-stage" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--panel)"/>'
            f'<stop offset="1" style="stop-color:var(--panel-2)"/></linearGradient>'
            f'<radialGradient id="{p}-spot" cx=".5" cy="0" r=".9"><stop offset="0" style="stop-color:var(--accent-soft)"/>'
            f'<stop offset="1" style="stop-color:var(--accent-soft)" stop-opacity="0"/></radialGradient>'
            f'<radialGradient id="{p}-glow"><stop offset="0" style="stop-color:var(--orange)" stop-opacity=".22"/>'
            f'<stop offset="1" style="stop-color:var(--orange)" stop-opacity="0"/></radialGradient>'
            f'<linearGradient id="{p}-sweep" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
            f'<stop offset=".5" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>'
            f'</linearGradient>{refl}</defs>')


def perspective(points, eye_h=60.0, eye_back=180.0, f=900.0, cx=540.0, horizon=120.0):
    """Broadcast 'behind the bowler' camera. points: (x across lane, y down-lane from the foul line, height),
    inches. Returns screen (px). Camera eye_h in above the approach, eye_back in behind the foul line."""
    out = []
    for x, y, h in points:
        z = y + eye_back
        out.append((cx + f * x / z, horizon + f * (eye_h - h) / z))
    return out


def pin_and_ball(key, cx, floor, s, uid, pid="bsg"):
    """The equipment pair at true scale: pin behind, ball in front and to the right, centered on cx."""
    e = EQUIP[key]; pw, bd = pin_width(key) * s, e["ball"] * s
    total = pw + bd - 0.38 * min(pw, bd)
    pin_cx, ball_cx = cx - total / 2 + pw / 2, cx + total / 2 - bd / 2
    return (contact_shadow(pin_cx, floor, pw, pid) + contact_shadow(ball_cx, floor, bd, pid) +
            pin_svg(key, pin_cx, floor, s, uid, pid) + ball_svg(ball_cx, floor, e["ball"], s, f"--v-{key}", e["holes"], pid))


def stat_strip(key, items, cx, y, size, maxw, brand_font, anchor="middle"):
    """Broadcast stat line, e.g. [("10", "PINS"), ("3", "BALLS")] -> '10 PINS · 3 BALLS'.
    Numbers in the variation color, words in the brand face, separator in the reading face
    (Dux Stripe Solid has no middle dot). A (None, "NO FRAMES") item prints just the words."""
    parts = []
    for i, (num, word) in enumerate(items):
        if i:
            parts.append((" · ", "sep"))
        if num is not None:
            parts.append((num, "num"))
        parts.append(((" " if num is not None else "") + word, "word"))
    plain = "".join(t for t, _ in parts)
    size = fit(plain, brand_font, size, maxw, size - 2.5, .05)
    esc = lambda t: t.replace("&", "&amp;").replace("<", "&lt;")
    spans = "".join(f'<tspan fill="var(--v-{key})">{esc(t)}</tspan>' if kind == "num" else
                    f'<tspan class="r" style="font-weight:700">{esc(t)}</tspan>' if kind == "sep" else esc(t)
                    for t, kind in parts)
    return (f'<text class="b stat-t" x="{cx:.1f}" y="{y:.1f}" text-anchor="{anchor}" '
            f'style="font-size:{size}px">{spans}</text>')


# ---------------------------------------------------------------- pin decks (inches, head pin at origin,
# x across the lane, y toward the pit). Draw with y flipped so the head pin is nearest the viewer.
def deck(key):
    if key in ("tenpin", "duckpin", "rbduck", "candlepin"):
        s, p = 12.0, 12.0 * math.sqrt(3) / 2          # 12 in spacing, 10.392 in row pitch
        return [(c * s - r * s / 2, r * p) for r in range(4) for c in range(r + 1)]   # pins 1..10
    if key == "fivepin":                                 # C5PBA 18 in set: V on a triangle's front edges
        return [(-18, 31.177), (-9, 15.588), (0, 0), (9, 15.588), (18, 31.177)]   # 2-3-5-3-2 left to right
    if key in ("ninepin", "texas9"):                     # WNBA (Texas spacing unpublished: shape only): square on its diagonal, 1000 mm pin 1 to 9
        mm = [(0, 0), (-250, 250), (250, 250), (-500, 500), (0, 500), (500, 500), (-250, 750), (250, 750), (0, 1000)]
        return [(x / 25.4, y / 25.4) for x, y in mm]     # pin 5 (center) is the king
    raise KeyError(key)


def deck_icon(key, cx, cy_front, px_per_in, accent, dot=2.6):
    pts = deck(key); out = []
    for i, (x, y) in enumerate(pts):
        X, Y = cx + x * px_per_in, cy_front - y * px_per_in
        king = key in ("ninepin", "texas9") and i == 4
        out.append(f'<circle cx="{f2(X)}" cy="{f2(Y)}" r="{f2(dot * (1.35 if king else 1))}" fill="var({accent})"/>')
    return "".join(out)


# ---------------------------------------------------------------- text fitting
_FONTS = {}


def text_width(font_path, text, size, tracking_em=0.0):
    """Advance width in px of `text` set in the font at `size` px (+ letter-spacing in em)."""
    from fontTools.ttLib import TTFont
    if font_path not in _FONTS:
        t = TTFont(font_path); _FONTS[font_path] = (t.getBestCmap(), t["hmtx"], t["head"].unitsPerEm)
    cmap, hmtx, upm = _FONTS[font_path]
    w = 0
    for ch in text:
        g = cmap.get(ord(ch)) or cmap.get(ord("?"))
        w += hmtx[g][0] / upm * size + tracking_em * size
    return w


def missing_glyphs(font_path, text):
    from fontTools.ttLib import TTFont
    cmap = TTFont(font_path).getBestCmap()
    return sorted({c for c in text if ord(c) not in cmap and c not in " \n"})


# ---------------------------------------------------------------- rendering (headless Chrome = real browser)
def chrome_shot(html_path, png_path, width, height, scale=2):
    chrome = next((c for c in ("google-chrome", "chromium", "chromium-browser") if subprocess.run(
        ["which", c], capture_output=True).returncode == 0), None)
    if not chrome:
        raise SystemExit("no Chrome/Chromium: fall back to cairosvg for static SVG checks")
    subprocess.run([chrome, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                    "--allow-file-access-from-files", f"--force-device-scale-factor={scale}",
                    f"--window-size={width},{height}", "--virtual-time-budget=4000",
                    f"--screenshot={os.path.abspath(png_path)}", "file://" + os.path.abspath(html_path)],
                   check=True, capture_output=True)
    return png_path


def fit(text, font_path, size, maxw, min_size, tracking_em=0.0):
    """Largest size <= `size` (0.25 px steps, not below min_size) at which text fits maxw. Warns if it never fits."""
    while text_width(font_path, text, size, tracking_em) > maxw and size > min_size:
        size -= 0.25
    if text_width(font_path, text, size, tracking_em) > maxw:
        print(f"  !! does not fit at {min_size}px in {maxw:.0f}px: {text!r}")
    return size


def two_lines(text, font_path, size, maxw, tracking_em=0.0):
    """One line if it fits, else the most balanced two-line split. Bottom-align multi-line labels in a row."""
    if text_width(font_path, text, size, tracking_em) <= maxw or " " not in text:
        return [text]
    w = text.split()
    splits = [(" ".join(w[:i]), " ".join(w[i:])) for i in range(1, len(w))]
    return list(min(splits, key=lambda ab: max(text_width(font_path, t, size, tracking_em) for t in ab)))


# Stills: jump every animation to time --t (default: long after the end). Never trust screenshot timing.
FREEZE = (".bsg *{animation-play-state:paused!important}"
          ".bsg .rise{animation-delay:calc(var(--i,0)*70ms - var(--t,60s))!important}"
          ".bsg .sweep{animation-delay:calc(.35s - var(--t,60s))!important}")


def preview_page(body_html, theme, fonts_dir, extra_css="", t=None):
    """Standalone review page: site fonts + tokens for `theme`, the .exhibit card, FREEZE at time t."""
    tk = DUX[theme]
    var = ";".join(f"--{k.replace('_', '-').replace('panel2', 'panel-2')}:{v}" for k, v in tk.items())
    tvar = f"--t:{t}s" if t is not None else ""
    return f"""<!doctype html><html data-theme="{theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
@font-face{{font-family:'Dux Stripe Solid';src:url('file://{fonts_dir}/DuxStripeSolid-Regular.woff') format('woff')}}
@font-face{{font-family:'Nunito';font-weight:400;src:url('file://{fonts_dir}/Nunito-400.woff2') format('woff2')}}
@font-face{{font-family:'Nunito';font-weight:700;src:url('file://{fonts_dir}/Nunito-700.woff2') format('woff2')}}
:root{{{var};--brand:'Dux Stripe Solid',sans-serif;--read:'Nunito',sans-serif;--radius:16px}}
*{{box-sizing:border-box;margin:0}} body{{background:var(--bg);color:var(--ink);font-family:var(--read);padding:24px 20px}}
.wrap{{max-width:1080px;margin:0 auto}}
.exhibit{{border:1px solid var(--line);border-radius:var(--radius);background:var(--panel);padding:18px}}
{css_tokens()}{extra_css}{FREEZE}
</style></head><body><div class="wrap"><div class="exhibit bsg" data-theme="{theme}" style="{tvar}">{body_html}</div></div></body></html>"""


def motion_strip(pngs, crop, out_png):
    """Stack cropped frames (PIL box) top to bottom to eyeball a build animation."""
    from PIL import Image
    ims = [Image.open(p).crop(crop) for p in pngs]
    w, h = ims[0].size
    strip = Image.new("RGB", (w, len(ims) * (h + 6)), "white")
    for i, im in enumerate(ims):
        strip.paste(im, (0, i * (h + 6)))
    strip.save(out_png)
    return out_png


def rendered_text_sizes(svg_markup, css, viewbox_w, rendered_w):
    """Per text class: (min, max) on-screen px = font units x rendered width / viewBox width.
    Sizes come from inline style="font-size:..px" or from `.bsg .<class>{font-size:..px}` rules in css."""
    import re
    rules = dict(re.findall(r"\.bsg \.([a-z0-9-]+)\{[^}]*?font-size:([\d.]+)px", css))
    out = {}
    for tag in re.findall(r"<text [^>]*>", svg_markup):
        cls = re.search(r'class="([^"]+)"', tag)
        classes = cls.group(1).split() if cls else ["(none)"]
        inline = re.search(r"font-size:([\d.]+)px", tag)
        size = float(inline.group(1)) if inline else next((float(rules[c]) for c in classes if c in rules), None)
        if size:
            out.setdefault(classes[-1], []).append(round(size * rendered_w / viewbox_w, 1))
    return {c: (min(v), max(v)) for c, v in sorted(out.items())}
