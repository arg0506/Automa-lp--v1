"""
Automa 16-second vertical (9:16, 1080x1920) launch reel.
Mirrors the POV corridor -> phone launch -> payment -> confirmation -> slogan/CTA cadence
in Automa's editorial paper (#F0F0EF), deep slate (#22292A), and stippled particle theme.

Usage:
  python3 video/render_launch_reel.py                 # renders video/automa-launch-reel.mp4
  python3 video/render_launch_reel.py --preview 6.0   # renders a single PNG frame for QA
"""

import math
import os
import random
import struct
import subprocess
import sys
import wave

import cairo
import gi

gi.require_version("Pango", "1.0")
gi.require_version("PangoCairo", "1.0")
from gi.repository import Pango, PangoCairo  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
PUBLIC = os.path.join(REPO, "public")
OUT_MP4 = os.path.join(HERE, "automa-launch-reel.mp4")
TMP_AUDIO = "/tmp/automa-reel-audio.wav"

W, H = 1080, 1920
FPS = 30
DURATION = 16.0
TOTAL_FRAMES = int(FPS * DURATION)

# Brand palette matching src/app/globals.css
PAPER = (0.941, 0.941, 0.937)        # #F0F0EF
PAPER_WARM = (0.922, 0.914, 0.902)   # #EBE9E6
WHITE = (0.988, 0.988, 0.984)        # #FCFCFB
INK = (0.114, 0.141, 0.145)          # #1D2425
INK_MUTED = (0.310, 0.341, 0.345)    # #4F5758
INK_SUBTLE = (0.502, 0.537, 0.541)   # #80898A
SLATE = (0.133, 0.161, 0.165)        # #22292A
SLATE_DARK = (0.090, 0.110, 0.114)   # #171C1D
SLATE_CARD = (0.161, 0.196, 0.200)   # #293233
SLATE_LINE = (1.0, 1.0, 1.0)

TEAL = (0.408, 0.659, 0.627)         # #68A8A0
INDIGO = (0.561, 0.643, 0.863)       # #8FA4DC
PLUM = (0.898, 0.718, 0.835)         # #E5B7D5
AMBER = (0.847, 0.690, 0.533)        # #D8B088
SAGE_DEEP = (0.204, 0.392, 0.365)    # #34645D
SKIN = (0.537, 0.318, 0.200)         # warm stylized hands
SKIN_HI = (0.640, 0.408, 0.275)
SKIN_SH = (0.400, 0.220, 0.133)

SERIF_FAMILY = "Newsreader 16pt 16pt"
SANS_FAMILY = "Inter"


# ---------------------------------------------------------------------------
# Easing helpers
# ---------------------------------------------------------------------------
def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def seg(t, t0, t1):
    return clamp((t - t0) / max(1e-6, t1 - t0))


def ease_out(t):
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in(t):
    t = clamp(t)
    return t ** 3


def ease_in_out(t):
    t = clamp(t)
    return 3 * t * t - 2 * t * t * t


def ease_back(t, s=1.45):
    t = clamp(t)
    if t <= 0:
        return 0.0
    if t >= 1:
        return 1.0
    t -= 1.0
    return t * t * ((s + 1) * t + s) + 1.0


def lerp(a, b, t):
    return a + (b - a) * t


def load_png(path):
    return cairo.ImageSurface.create_from_png(path)


# ---------------------------------------------------------------------------
# Cairo + Pango drawing helpers
# ---------------------------------------------------------------------------
def rrect(ctx, x, y, w, h, r):
    r = min(r, w / 2.0, h / 2.0)
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_surface_fit(ctx, surf, x, y, w, h, alpha=1.0):
    sw, sh = surf.get_width(), surf.get_height()
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w / sw, h / sh)
    ctx.set_source_surface(surf, 0, 0)
    ctx.paint_with_alpha(alpha)
    ctx.restore()


def draw_text(
    ctx,
    text,
    x,
    y,
    family=SANS_FAMILY,
    size=32,
    weight=Pango.Weight.NORMAL,
    italic=False,
    color=INK,
    alpha=1.0,
    align="left",
    valign="top",
    letter_spacing=0.0,
    max_width=None,
):
    layout = PangoCairo.create_layout(ctx)
    desc = Pango.FontDescription()
    desc.set_family(family)
    desc.set_absolute_size(size * Pango.SCALE)
    desc.set_weight(weight)
    desc.set_style(Pango.Style.ITALIC if italic else Pango.Style.NORMAL)
    layout.set_font_description(desc)

    if letter_spacing != 0.0:
        attrs = Pango.AttrList()
        attrs.insert(Pango.attr_letter_spacing_new(int(letter_spacing * Pango.SCALE)))
        layout.set_attributes(attrs)

    if max_width is not None:
        layout.set_width(int(max_width * Pango.SCALE))
        layout.set_wrap(Pango.WrapMode.WORD_CHAR)
        if align == "center":
            layout.set_alignment(Pango.Alignment.CENTER)
        elif align == "right":
            layout.set_alignment(Pango.Alignment.RIGHT)

    layout.set_text(text, -1)
    _, logical = layout.get_pixel_extents()
    tw, th = logical.width, logical.height

    dx = x
    dy = y
    if align == "center":
        dx = x - tw / 2.0
    elif align == "right":
        dx = x - tw
    if valign == "center":
        dy = y - th / 2.0
    elif valign == "bottom":
        dy = y - th

    ctx.save()
    ctx.translate(dx, dy)
    ctx.set_source_rgba(color[0], color[1], color[2], alpha)
    PangoCairo.show_layout(ctx, layout)
    ctx.restore()
    return tw, th


# ---------------------------------------------------------------------------
# Procedural scene data (deterministic for crisp temporal consistency)
# ---------------------------------------------------------------------------
rng = random.Random(42)

# Corridor stippled hedge particles in 3D space (side, z_norm, y_norm, depth_in, size, color, phase)
HEDGE_PARTICLES = []
PARTICLE_COLORS = [TEAL, TEAL, INDIGO, PLUM, PLUM, AMBER, SAGE_DEEP]
for i in range(1250):
    side = -1 if i % 2 == 0 else 1
    z_norm = rng.random()
    y_norm = rng.random() ** 0.72
    depth_in = rng.random() ** 0.65
    size = 0.009 + rng.random() * 0.019
    col = rng.choice(PARTICLE_COLORS)
    HEDGE_PARTICLES.append((side, z_norm, y_norm, depth_in, size, col, rng.random() * math.tau))

# Loose drifting particles/petals crossing the path
PETALS = []
for i in range(34):
    PETALS.append({
        "x0": rng.uniform(-0.85, 0.85),
        "y0": rng.uniform(0.05, 1.0),
        "z0": rng.random(),
        "speed_z": rng.uniform(0.18, 0.36),
        "sway": rng.uniform(0.08, 0.24),
        "phase": rng.uniform(0, math.tau),
        "rot": rng.uniform(0, math.tau),
        "r": rng.uniform(10, 26),
        "color": rng.choice([PLUM, TEAL, INDIGO, AMBER]),
    })

# Protocol / concept floating badges embedded along the hedges during the return walk
HEDGE_BADGES = [
    {"side": -1, "label": "NEAR", "z0": 0.14, "y": 0.38, "col": SLATE, "fg": TEAL, "kind": "near"},
    {"side": 1, "label": "API", "z0": 0.28, "y": 0.44, "col": WHITE, "fg": INK, "kind": "text"},
    {"side": -1, "label": "KEY", "z0": 0.46, "y": 0.35, "col": SLATE, "fg": PLUM, "kind": "text"},
    {"side": 1, "label": "PAY", "z0": 0.62, "y": 0.40, "col": SLATE, "fg": INDIGO, "kind": "text"},
    {"side": -1, "label": "USD", "z0": 0.78, "y": 0.42, "col": WHITE, "fg": SAGE_DEEP, "kind": "text"},
    {"side": 1, "label": "LOG", "z0": 0.92, "y": 0.34, "col": SLATE, "fg": AMBER, "kind": "text"},
]

# Splash screen wave dots
SPLASH_DOTS = []
for i in range(280):
    u = rng.random()
    spread = rng.random() ** 1.35
    if u < 0.30:
        c = TEAL
    elif u < 0.50:
        c = AMBER
    elif u < 0.76:
        c = PLUM
    else:
        c = INDIGO
    SPLASH_DOTS.append((u, spread, 1.3 + rng.random() * 2.5, 0.35 + rng.random() * 0.6, c, rng.random() * math.tau))


# ---------------------------------------------------------------------------
# Corridor background, mat, doorway, hedges, petals, sneakers
# ---------------------------------------------------------------------------
def draw_corridor(ctx, t, walk_dist, show_doorway=True, show_badges=False, near_surf=None):
    vx, vy = W * 0.5, H * 0.032  # high editorial perspective vanishing point

    # 1. Sky / warm paper horizon backdrop
    bg_grad = cairo.LinearGradient(0, 0, 0, H)
    bg_grad.add_color_stop_rgba(0.0, 0.87, 0.91, 0.90, 1.0)    # subtle sage sky hint
    bg_grad.add_color_stop_rgba(0.10, PAPER[0], PAPER[1], PAPER[2], 1.0)
    bg_grad.add_color_stop_rgba(1.0, PAPER_WARM[0], PAPER_WARM[1], PAPER_WARM[2], 1.0)
    ctx.set_source(bg_grad)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    # Soft chromatic horizon glow right behind the vanishing point
    glow = cairo.RadialGradient(vx, vy + 24, 10, vx, vy + 40, 420)
    glow.add_color_stop_rgba(0.0, PLUM[0], PLUM[1], PLUM[2], 0.28)
    glow.add_color_stop_rgba(0.42, TEAL[0], TEAL[1], TEAL[2], 0.16)
    glow.add_color_stop_rgba(1.0, PAPER[0], PAPER[1], PAPER[2], 0.0)
    ctx.set_source(glow)
    ctx.rectangle(0, 0, W, 560)
    ctx.fill()

    # 2. Perspective floor path (#F0F0EF paper walkway flanked by dark slate curbs)
    path_left_bot, path_right_bot = 82, W - 82
    path_left_top, path_right_top = vx - 30, vx + 30

    ctx.new_path()
    ctx.move_to(path_left_top, vy)
    ctx.line_to(path_right_top, vy)
    ctx.line_to(path_right_bot, H)
    ctx.line_to(path_left_bot, H)
    ctx.close_path()
    path_grad = cairo.LinearGradient(0, vy, 0, H)
    path_grad.add_color_stop_rgba(0.0, 0.955, 0.952, 0.946, 1.0)
    path_grad.add_color_stop_rgba(0.45, 0.941, 0.941, 0.937, 1.0)
    path_grad.add_color_stop_rgba(1.0, 0.905, 0.902, 0.896, 1.0)
    ctx.set_source(path_grad)
    ctx.fill()

    # Subtle perspective paving lines receding smoothly with walk_dist
    ctx.save()
    ctx.set_line_width(1.5)
    for k in range(10):
        z = ((k / 10.0) - (walk_dist * 0.35)) % 1.0
        pz = z ** 2.35
        y = vy + pz * (H - vy)
        xl = lerp(path_left_top, path_left_bot, pz)
        xr = lerp(path_right_top, path_right_bot, pz)
        ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.045 * pz)
        ctx.move_to(xl, y)
        ctx.line_to(xr, y)
        ctx.stroke()
    ctx.restore()

    # 3. Tall architectural dark-slate corridor walls/hedges receding to horizon
    for side in (-1, 1):
        outer_x = 0 if side == -1 else W
        inner_top = path_left_top if side == -1 else path_right_top
        inner_bot = path_left_bot if side == -1 else path_right_bot

        ctx.new_path()
        ctx.move_to(outer_x, 0)
        ctx.line_to(inner_top, vy)
        ctx.line_to(inner_bot, H)
        ctx.line_to(outer_x, H)
        ctx.close_path()

        wg = cairo.LinearGradient(outer_x, 0, inner_bot, 0)
        wg.add_color_stop_rgba(0.0, 0.11, 0.14, 0.145, 1.0)
        wg.add_color_stop_rgba(0.68, SLATE[0], SLATE[1], SLATE[2], 1.0)
        wg.add_color_stop_rgba(1.0, 0.19, 0.24, 0.245, 1.0)
        ctx.set_source(wg)
        ctx.fill()

        # Soft wall shadow cast onto the paper path edge
        sx_bot = inner_bot + (-side) * 78
        sx_top = inner_top + (-side) * 14
        ctx.new_path()
        ctx.move_to(inner_top, vy)
        ctx.line_to(sx_top, vy)
        ctx.line_to(sx_bot, H)
        ctx.line_to(inner_bot, H)
        ctx.close_path()
        sh = cairo.LinearGradient(inner_bot, 0, sx_bot, 0)
        sh.add_color_stop_rgba(0.0, SLATE[0], SLATE[1], SLATE[2], 0.12)
        sh.add_color_stop_rgba(1.0, SLATE[0], SLATE[1], SLATE[2], 0.0)
        ctx.set_source(sh)
        ctx.fill()

        # Crisp white/sage curb line along path border
        ctx.set_source_rgba(1, 1, 1, 0.16)
        ctx.set_line_width(2.0)
        ctx.move_to(inner_top, vy)
        ctx.line_to(inner_bot, H)
        ctx.stroke()

    # 4. Stippled particle foliage streaming along both corridor walls
    for side, z0, y_norm, depth_in, psize, col, phase in HEDGE_PARTICLES:
        z = (z0 - walk_dist * 0.42) % 1.0
        pz = z ** 2.25
        if pz < 0.015:
            continue

        # Base edge along the wall
        edge_bot = path_left_bot if side == -1 else path_right_bot
        edge_top = path_left_top if side == -1 else path_right_top
        wall_edge_x = lerp(edge_top, edge_bot, pz)
        outer_x = 0 if side == -1 else W

        # Extend dots from outer wall inward slightly overhanging the path edge
        span = abs(wall_edge_x - outer_x) + 28 * pz
        x_base = outer_x + (-side) * (span * (1.0 - depth_in * 0.92))
        x = x_base + math.sin(t * 1.4 + phase) * (8 * pz)

        # Vertical wall envelope grows taller as particles approach viewer
        y_floor = vy + pz * (H - vy)
        wall_h = lerp(24, H * 0.72, pz)
        y = y_floor - y_norm * wall_h + math.cos(t * 1.2 + phase) * (5 * pz)
        if y < -20 or y > H + 20:
            continue

        r = psize * lerp(60, 560, pz)
        alpha = clamp(pz * 1.45, 0.12, 0.92) * (0.68 + 0.32 * math.sin(t * 2.2 + phase))

        ctx.begin_path() if hasattr(ctx, "begin_path") else None
        ctx.new_path()
        ctx.arc(x, y, max(1.1, r), 0, math.tau)
        ctx.set_source_rgba(col[0], col[1], col[2], alpha)
        ctx.fill()

    # 5. Return-walk hedge badges (NEAR, API, KEY, PAY, USD, LOG)
    if show_badges:
        for b in HEDGE_BADGES:
            z = (b["z0"] - (t - 9.4) * 0.14) % 1.0
            pz = z ** 2.15
            if pz < 0.08 or pz > 0.95:
                continue
            side = b["side"]
            edge_x = lerp(path_left_top if side == -1 else path_right_top,
                          path_left_bot if side == -1 else path_right_bot, pz)
            bx = edge_x + side * lerp(18, 66, pz)
            by = vy + pz * (H * 0.85 - vy) - b["y"] * lerp(30, 260, pz)
            rad = lerp(12, 46, pz)
            alpha = clamp(min(pz * 4, (0.95 - pz) * 5), 0.0, 1.0)

            ctx.save()
            ctx.translate(bx, by)
            # Soft shadow
            ctx.new_path()
            ctx.arc(0, rad * 0.12, rad, 0, math.tau)
            ctx.set_source_rgba(0, 0, 0, 0.24 * alpha)
            ctx.fill()
            # Circle disc
            ctx.new_path()
            ctx.arc(0, 0, rad, 0, math.tau)
            ctx.set_source_rgba(b["col"][0], b["col"][1], b["col"][2], alpha)
            ctx.fill()
            ctx.set_line_width(max(1.2, rad * 0.06))
            ctx.set_source_rgba(1, 1, 1, 0.22 * alpha)
            ctx.stroke()

            if b["kind"] == "near" and near_surf is not None:
                ms = rad * 1.1
                draw_surface_fit(ctx, near_surf, -ms / 2, -ms / 2, ms, ms, alpha=alpha)
            else:
                draw_text(
                    ctx,
                    b["label"],
                    0,
                    1,
                    size=max(8, rad * 0.44),
                    weight=Pango.Weight.SEMIBOLD,
                    color=b["fg"],
                    alpha=alpha,
                    align="center",
                    valign="center",
                )
            ctx.restore()

    # 6. Opening doormat & architectural doorway frame (0:00 - 0:02.4)
    if show_doorway and t < 2.6:
        door_prog = ease_in(seg(t, 0.0, 2.35))
        # Mat moves down past the viewer
        mat_y = lerp(1110, H + 280, door_prog)
        mat_scale = lerp(1.0, 1.65, door_prog)
        mw, mh = 560 * mat_scale, 235 * mat_scale
        mx = W / 2 - mw / 2

        if mat_y < H + 120:
            # Shadow beneath mat
            rrect(ctx, mx + 6, mat_y + 10, mw, mh, 14 * mat_scale)
            ctx.set_source_rgba(0, 0, 0, 0.16)
            ctx.fill()
            # Main deep slate mat
            rrect(ctx, mx, mat_y, mw, mh, 12 * mat_scale)
            ctx.set_source_rgba(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0)
            ctx.fill()
            # Thin warm paper inner border
            pad = 18 * mat_scale
            rrect(ctx, mx + pad, mat_y + pad, mw - pad * 2, mh - pad * 2, 6 * mat_scale)
            ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 0.55)
            ctx.set_line_width(3 * mat_scale)
            ctx.stroke()
            # Two subtle leaf/oval shadow motifs like the reference
            for ox, oy, rot in [(0.16, 0.34, -0.35), (0.24, 0.42, 0.25)]:
                ctx.save()
                ctx.translate(mx + mw * ox, mat_y + mh * oy)
                ctx.rotate(rot)
                ctx.scale(1.0, 0.58)
                ctx.new_path()
                ctx.arc(0, 0, 34 * mat_scale, 0, math.tau)
                ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.28)
                ctx.fill()
                ctx.restore()

        # Architectural doorway pillars & floor threshold opening out of view
        frame_open = ease_in(seg(t, 0.0, 1.65))
        if frame_open < 0.99:
            pillar_w = lerp(118, -30, frame_open)
            alpha = 1.0 - ease_in(seg(t, 0.95, 1.65))
            if pillar_w > 0:
                ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], alpha)
                ctx.rectangle(0, 0, pillar_w, H)
                ctx.fill()
                ctx.rectangle(W - pillar_w, 0, pillar_w, H)
                ctx.fill()
                # Inner bevel highlight
                ctx.set_source_rgba(1, 1, 1, 0.14 * alpha)
                ctx.rectangle(pillar_w - 4, 0, 4, H)
                ctx.fill()
                ctx.rectangle(W - pillar_w, 0, 4, H)
                ctx.fill()
            # Threshold slate floor below bottom edge at 0:00
            thresh_y = lerp(1460, H + 120, ease_in(seg(t, 0.0, 1.1)))
            if thresh_y < H:
                ctx.set_source_rgba(0.16, 0.21, 0.215, alpha)
                ctx.rectangle(0, thresh_y, W, H - thresh_y)
                ctx.fill()
                ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 0.45 * alpha)
                ctx.rectangle(0, thresh_y, W, 6)
                ctx.fill()

        # Left NEAR badge nestled visibly beside the doorway entrance at 0:00
        if near_surf is not None and t < 1.8:
            na = 1.0 - ease_in(seg(t, 0.7, 1.7))
            ns = lerp(1.0, 1.4, seg(t, 0.0, 1.7))
            ny = lerp(740, 1020, seg(t, 0.0, 1.7))
            nx = lerp(170, 88, seg(t, 0.0, 1.7))
            rad = 56 * ns
            ctx.save()
            ctx.new_path()
            ctx.arc(nx, ny, rad + 4, 0, math.tau)
            ctx.set_source_rgba(0, 0, 0, 0.24 * na)
            ctx.fill()
            ctx.new_path()
            ctx.arc(nx, ny, rad, 0, math.tau)
            ctx.set_source_rgba(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], na)
            ctx.fill()
            ctx.set_line_width(3)
            ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.78 * na)
            ctx.stroke()
            draw_surface_fit(ctx, near_surf, nx - rad * 0.54, ny - rad * 0.54, rad * 1.08, rad * 1.08, alpha=na)
            ctx.restore()

    # 7. Loose drifting stippled particles/petals crossing the path with soft shadows
    for p in PETALS:
        z = (p["z0"] + t * p["speed_z"]) % 1.0
        pz = z ** 1.9
        px = W * 0.5 + (p["x0"] + math.sin(t * 1.6 + p["phase"]) * p["sway"]) * lerp(60, 520, pz)
        py = vy + pz * (H - vy) * 1.08
        rad = p["r"] * lerp(0.28, 1.35, pz)
        alpha = clamp(min(pz * 3.5, (1.0 - z) * 4.5), 0.0, 0.88)

        # Ground shadow slightly down-left
        ctx.save()
        ctx.translate(px - rad * 0.45, py + rad * 1.15)
        ctx.rotate(p["rot"] + t * 0.7)
        ctx.scale(1.0, 0.45)
        ctx.new_path()
        ctx.arc(0, 0, rad * 0.9, 0, math.tau)
        ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 0.14 * alpha)
        ctx.fill()
        ctx.restore()

        # Floating petal/spark
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(p["rot"] + t * 1.1)
        ctx.scale(1.15, 0.58)
        ctx.new_path()
        ctx.arc(0, 0, rad, 0, math.tau)
        col = p["color"]
        ctx.set_source_rgba(col[0], col[1], col[2], alpha)
        ctx.fill()
        ctx.restore()


def draw_sneaker(ctx, cx, cy, scale=1.0, angle=0.0):
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    ctx.scale(scale, scale)

    # Soft contact shadow
    ctx.save()
    ctx.scale(0.65, 1.05)
    ctx.new_path()
    ctx.arc(0, 14, 72, 0, math.tau)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 0.22)
    ctx.fill()
    ctx.restore()

    # Pant leg cuff coming from bottom
    rrect(ctx, -60, 42, 120, 290, 24)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.fill()
    # Subtle fabric seam highlight
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.22)
    ctx.set_line_width(4)
    ctx.move_to(-30, 56)
    ctx.line_to(-22, 310)
    ctx.stroke()

    # Clean off-white sneaker body
    ctx.new_path()
    ctx.move_to(-52, 60)
    ctx.curve_to(-56, -15, -42, -96, 0, -104)
    ctx.curve_to(42, -96, 56, -15, 52, 60)
    ctx.close_path()
    ctx.set_source_rgba(WHITE[0], WHITE[1], WHITE[2], 1.0)
    ctx.fill()
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.16)
    ctx.set_line_width(3)
    ctx.stroke()

    # Subtle toe-cap stitching & minimal laces
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.14)
    ctx.set_line_width(2.5)
    ctx.new_path()
    ctx.arc(0, -52, 34, math.pi * 1.12, math.pi * 1.88)
    ctx.stroke()
    for ly in (-22, -4, 14):
        ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.25)
        ctx.set_line_width(4.5)
        ctx.move_to(-24, ly)
        ctx.line_to(24, ly)
        ctx.stroke()

    ctx.restore()


def draw_walking_feet(ctx, t, intensity=1.0):
    freq = 1.95
    left_phase = math.sin(t * math.pi * freq)
    right_phase = math.sin(t * math.pi * freq + math.pi)

    ly = H - 85 - max(0, left_phase) * 145 * intensity
    ry = H - 85 - max(0, right_phase) * 145 * intensity
    l_scale = 0.92 + max(0, left_phase) * 0.1
    r_scale = 0.92 + max(0, right_phase) * 0.1

    draw_sneaker(ctx, W * 0.37, ly, scale=l_scale, angle=-0.05)
    draw_sneaker(ctx, W * 0.63, ry, scale=r_scale, angle=0.05)


# ---------------------------------------------------------------------------
# Phone UI + Stylized Hands
# ---------------------------------------------------------------------------
def draw_hands_back(ctx, px, py, pw, ph):
    # Subtle warm thumbs/palms anchoring behind the phone frame
    for side in (-1, 1):
        ctx.save()
        hx = px + (0 if side == -1 else pw)
        hy = py + ph * 0.68
        ctx.translate(hx, hy)
        ctx.scale(side, 1)

        # Palm/wrist descending smoothly all the way past the bottom viewport edge
        ctx.new_path()
        ctx.move_to(-14, -100)
        ctx.curve_to(-155, -50, -195, 110, -155, 420)
        ctx.line_to(-85, 1380)
        ctx.line_to(115, 1380)
        ctx.line_to(52, 220)
        ctx.close_path()
        ctx.set_source_rgba(SKIN[0], SKIN[1], SKIN[2], 1.0)
        ctx.fill()

        # Subtle highlight & shadow fold
        ctx.set_source_rgba(SKIN_SH[0], SKIN_SH[1], SKIN_SH[2], 0.32)
        ctx.set_line_width(14)
        ctx.move_to(-110, -10)
        ctx.curve_to(-128, 130, -90, 260, -48, 380)
        ctx.stroke()
        ctx.restore()


def draw_thumbs_front(ctx, px, py, pw, ph, tap_amount=0.0):
    # Left thumb resting along outer bezel without covering screen content
    ctx.save()
    ctx.translate(px - 22, py + ph * 0.63)
    ctx.rotate(-0.28)
    rrect(ctx, -110, -34, 138, 66, 33)
    ctx.set_source_rgba(SKIN[0], SKIN[1], SKIN[2], 1.0)
    ctx.fill()
    rrect(ctx, -12, -20, 26, 40, 13)
    ctx.set_source_rgba(SKIN_HI[0], SKIN_HI[1], SKIN_HI[2], 0.58)
    ctx.fill()
    ctx.restore()

    # Right thumb rests outside bezel and leans smoothly inward on tap
    ctx.save()
    ctx.translate(px + pw + 22 - tap_amount * 42, py + ph * 0.65 - tap_amount * 20)
    ctx.rotate(0.28 - tap_amount * 0.14)
    rrect(ctx, -28, -34, 138, 66, 33)
    ctx.set_source_rgba(SKIN[0], SKIN[1], SKIN[2], 1.0)
    ctx.fill()
    rrect(ctx, -16, -20, 26, 40, 13)
    ctx.set_source_rgba(SKIN_HI[0], SKIN_HI[1], SKIN_HI[2], 0.58)
    ctx.fill()
    ctx.restore()


def draw_status_bar(ctx, x, y, w, light_text=True):
    col = WHITE if light_text else INK
    draw_text(ctx, "9:41", x + 36, y + 20, size=20, weight=Pango.Weight.SEMIBOLD, color=col)
    # Signal bars
    for i in range(4):
        bh = 6 + i * 3
        rrect(ctx, x + w - 108 + i * 7, y + 36 - bh, 4.5, bh, 1.5)
        ctx.set_source_rgba(col[0], col[1], col[2], 0.92)
        ctx.fill()
    # Battery icon
    rrect(ctx, x + w - 66, y + 22, 28, 14, 3.5)
    ctx.set_source_rgba(col[0], col[1], col[2], 0.72)
    ctx.set_line_width(1.6)
    ctx.stroke()
    rrect(ctx, x + w - 63, y + 25, 20, 8, 2)
    ctx.set_source_rgba(col[0], col[1], col[2], 0.95)
    ctx.fill()


def draw_screen_splash(ctx, x, y, w, h, t, light_mark):
    # Deep slate editorial canvas
    rrect(ctx, x, y, w, h, 42)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.fill()

    # Animated stippled particle wave along the lower third
    base_y = y + h * 0.74
    for u, spread, rad, alpha, col, phase in SPLASH_DOTS:
        px = x + u * w
        ridge = math.sin(u * math.pi * 2.2 + t * 1.4) * 20 + math.cos(u * math.pi * 3.8 - t) * 10
        py = base_y + ridge + spread * (h * 0.24) - 24
        if py < y or py > y + h:
            continue
        ctx.new_path()
        ctx.arc(px, py, rad, 0, math.tau)
        ctx.set_source_rgba(col[0], col[1], col[2], alpha * (0.75 + 0.25 * math.sin(t * 2.5 + phase)))
        ctx.fill()

    # Centered Automa mark + Newsreader wordmark
    pop = ease_back(seg(t, 3.2, 3.95), s=1.2)
    cx, cy = x + w / 2, y + h * 0.41
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(0.84 + 0.16 * pop, 0.84 + 0.16 * pop)
    draw_surface_fit(ctx, light_mark, -52, -74, 104, 104, alpha=pop)
    draw_text(ctx, "Automa", 0, 56, family=SERIF_FAMILY, size=56, color=PAPER, alpha=pop, align="center", valign="center")
    draw_text(ctx, "AGENT PAYMENT LAYER", 0, 104, size=14, weight=Pango.Weight.MEDIUM, color=TEAL, alpha=0.88 * pop, align="center", valign="center", letter_spacing=2.2)
    ctx.restore()

    draw_status_bar(ctx, x, y + 10, w, light_text=True)


def draw_screen_send(ctx, x, y, w, h, t, near_surf):
    # Clean warm editorial paper app screen
    rrect(ctx, x, y, w, h, 42)
    ctx.set_source_rgba(WHITE[0], WHITE[1], WHITE[2], 1.0)
    ctx.fill()

    # Deep slate top app bar
    ctx.save()
    rrect(ctx, x, y, w, 134, 42)
    ctx.clip()
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.rectangle(x, y, w, 134)
    ctx.fill()
    ctx.restore()
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.rectangle(x, y + 92, w, 42)
    ctx.fill()

    draw_status_bar(ctx, x, y + 10, w, light_text=True)
    draw_text(ctx, "←", x + 32, y + 88, size=28, color=PAPER, valign="center")
    draw_text(ctx, "Agent Payment Request", x + w / 2, y + 90, size=22, weight=Pango.Weight.SEMIBOLD, color=PAPER, align="center", valign="center")

    # Wallet selection card
    cx, cy, cw = x + 28, y + 158, w - 56
    rrect(ctx, cx, cy, cw, 146, 20)
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.fill()
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.08)
    ctx.set_line_width(1.5)
    ctx.stroke()

    # NEAR icon chip
    ctx.new_path()
    ctx.arc(cx + 42, cy + 44, 24, 0, math.tau)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.fill()
    draw_surface_fit(ctx, near_surf, cx + 27, cy + 29, 30, 30)
    draw_text(ctx, "Agent Wallet", cx + 80, cy + 44, size=22, weight=Pango.Weight.SEMIBOLD, color=INK, valign="center")
    draw_text(ctx, "⌄", cx + cw - 34, cy + 40, size=22, color=INK_MUTED, valign="center")

    # Divider inside card
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.08)
    ctx.set_line_width(1.2)
    ctx.move_to(cx + 22, cy + 84)
    ctx.line_to(cx + cw - 22, cy + 84)
    ctx.stroke()

    draw_text(ctx, "RECIPIENT · ALLOWLISTED", cx + 22, cy + 98, size=12, weight=Pango.Weight.SEMIBOLD, color=INK_SUBTLE, letter_spacing=1.1)
    draw_text(ctx, "openrouter.automa.near", cx + 22, cy + 122, size=17, weight=Pango.Weight.MEDIUM, color=INK)

    # Policy check row + active badge
    py = cy + 174
    draw_text(ctx, "Policy Check", cx + 4, py + 12, size=19, weight=Pango.Weight.MEDIUM, color=INK_MUTED, valign="center")
    rrect(ctx, cx + 132, py - 2, 82, 28, 14)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.22)
    ctx.fill()
    draw_text(ctx, "ACTIVE", cx + 173, py + 12, size=12, weight=Pango.Weight.BOLD, color=SAGE_DEEP, align="center", valign="center", letter_spacing=0.8)

    # Typed amount animation (12.50)
    full_amt = "12.50"
    n_chars = int(clamp((t - 4.75) / 0.95) * (len(full_amt) + 0.99))
    shown_amt = full_amt[:n_chars] if n_chars > 0 else "0"

    ay = py + 76
    tw, _ = draw_text(ctx, shown_amt, cx + 4, ay, family=SERIF_FAMILY, size=76, color=INK, valign="center")
    # Blinking plum cursor
    if math.sin(t * 9.0) > -0.1:
        ctx.set_source_rgba(PLUM[0], PLUM[1], PLUM[2], 0.95)
        ctx.rectangle(cx + 10 + tw, ay - 30, 4, 60)
        ctx.fill()

    # Max pill
    rrect(ctx, cx + cw - 78, ay - 20, 74, 40, 20)
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.fill()
    draw_text(ctx, "Max", cx + cw - 41, ay, size=17, weight=Pango.Weight.MEDIUM, color=INK, align="center", valign="center")

    # Hairline + Conversion / Fee
    dy = ay + 58
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.1)
    ctx.set_line_width(1.2)
    ctx.move_to(cx, dy)
    ctx.line_to(cx + cw, dy)
    ctx.stroke()

    draw_text(ctx, "≈ $12.50 USD", cx + 4, dy + 22, size=17, color=INK_MUTED)
    draw_text(ctx, "Fee: < $0.001 NEAR", cx + cw - 4, dy + 22, size=17, color=SAGE_DEEP, align="right")

    # Remaining budget
    draw_text(ctx, "Remaining Weekly Budget: 37.50 USDC", x + w / 2, dy + 72, size=16.5, weight=Pango.Weight.MEDIUM, color=INK_MUTED, align="center")

    # Primary CTA button with tap press at t=6.45..6.85
    btn_press = math.sin(seg(t, 6.38, 6.72) * math.pi)
    by = dy + 106
    ctx.save()
    ctx.translate(x + w / 2, by + 34)
    sc = 1.0 - 0.045 * btn_press
    ctx.scale(sc, sc)
    rrect(ctx, -cw / 2, -34, cw, 68, 16)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.fill()
    if btn_press > 0.1:
        rrect(ctx, -cw / 2, -34, cw, 68, 16)
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.25 * btn_press)
        ctx.fill()
    draw_text(ctx, "Authorize & Send", 0, 1, size=22, weight=Pango.Weight.SEMIBOLD, color=PAPER, align="center", valign="center")
    ctx.restore()

    # Clean minimal numeric keypad
    ky = by + 98
    keys = [
        ("1", ""), ("2", "ABC"), ("3", "DEF"),
        ("4", "GHI"), ("5", "JKL"), ("6", "MNO"),
        ("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ"),
        (".", ""), ("0", ""), ("⌫", ""),
    ]
    cell_w = cw / 3
    cell_h = 74
    active_key = None
    if 4.75 <= t < 5.75:
        seq = ["1", "2", ".", "5", "0"]
        idx = min(len(seq) - 1, int((t - 4.75) / 0.2))
        active_key = seq[idx]

    for i, (num, sub) in enumerate(keys):
        r_i, c_i = divmod(i, 3)
        kx = cx + c_i * cell_w + 5
        kyy = ky + r_i * (cell_h + 8)
        kw, kh = cell_w - 10, cell_h
        is_hit = num == active_key
        rrect(ctx, kx, kyy, kw, kh, 12)
        if is_hit:
            ctx.set_source_rgba(PLUM[0], PLUM[1], PLUM[2], 0.34)
        else:
            ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 0.72)
        ctx.fill()
        draw_text(ctx, num, kx + kw / 2, kyy + (kh / 2 - 6 if sub else kh / 2), size=28, weight=Pango.Weight.MEDIUM, color=INK, align="center", valign="center")
        if sub:
            draw_text(ctx, sub, kx + kw / 2, kyy + kh / 2 + 18, size=10, weight=Pango.Weight.MEDIUM, color=INK_SUBTLE, align="center", valign="center", letter_spacing=1.2)


def draw_screen_sent(ctx, x, y, w, h, t, light_mark):
    # Deep slate confirmation canvas with rising particles
    rrect(ctx, x, y, w, h, 42)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 1.0)
    ctx.fill()

    # Soft plum + teal aura behind the card
    glow = cairo.RadialGradient(x + w * 0.7, y + h * 0.28, 12, x + w * 0.7, y + h * 0.28, 280)
    glow.add_color_stop_rgba(0.0, PLUM[0], PLUM[1], PLUM[2], 0.28)
    glow.add_color_stop_rgba(0.55, TEAL[0], TEAL[1], TEAL[2], 0.12)
    glow.add_color_stop_rgba(1.0, SLATE[0], SLATE[1], SLATE[2], 0.0)
    ctx.set_source(glow)
    rrect(ctx, x, y, w, h, 42)
    ctx.fill()

    draw_status_bar(ctx, x, y + 10, w, light_text=True)

    enter = ease_out(seg(t, 6.95, 7.5))
    draw_text(ctx, "Sent", x + 36, y + 108, family=SERIF_FAMILY, size=66, italic=True, color=PAPER, alpha=enter, valign="center")
    # Plum accent dot beside headline
    ctx.new_path()
    ctx.arc(x + 178, y + 124, 6.5, 0, math.tau)
    ctx.set_source_rgba(PLUM[0], PLUM[1], PLUM[2], enter)
    ctx.fill()

    # Summary warm paper card
    cx, cy, cw, ch = x + 30, y + 186, w - 60, 232
    card_pop = ease_back(seg(t, 7.05, 7.6), s=1.2)
    ctx.save()
    ctx.translate(cx + cw / 2, cy + ch / 2)
    ctx.scale(0.92 + 0.08 * card_pop, 0.92 + 0.08 * card_pop)
    rrect(ctx, -cw / 2, -ch / 2, cw, ch, 24)
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.fill()

    draw_text(ctx, "12.50 USDC", -cw / 2 + 28, -ch / 2 + 46, family=SERIF_FAMILY, size=48, color=INK)
    draw_text(ctx, "Settled to openrouter.automa.near", -cw / 2 + 28, -ch / 2 + 106, size=18, color=INK_MUTED)

    rrect(ctx, -cw / 2 + 28, -ch / 2 + 148, 238, 34, 17)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.22)
    ctx.fill()
    draw_text(ctx, "Network: NEAR Protocol", -cw / 2 + 147, -ch / 2 + 165, size=14.5, weight=Pango.Weight.SEMIBOLD, color=SAGE_DEEP, align="center", valign="center")

    draw_text(ctx, "Sub-second finality · Verifiable", -cw / 2 + 28, -ch / 2 + 202, size=13.5, color=INK_SUBTLE)
    ctx.restore()

    # Joyful bouncing Automa Policy-Approved medallion overlapping top-right corner cleanly
    mascot_t = seg(t, 7.1, 7.75)
    bounce = math.sin(t * 7.5) * 6 * ease_out(mascot_t)
    mx, my = cx + cw - 24, cy - 6 + bounce - (1.0 - ease_back(mascot_t, s=1.8)) * 42
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(-0.12 + math.sin(t * 5.0) * 0.06)
    # Bursting celebration stipple sparks
    for k in range(8):
        ang = k * (math.tau / 8) + t * 0.8
        dist = 56 + 14 * math.sin(t * 6 + k)
        ctx.new_path()
        ctx.arc(math.cos(ang) * dist, math.sin(ang) * dist, 4.5, 0, math.tau)
        c = [PLUM, TEAL, AMBER, INDIGO][k % 4]
        ctx.set_source_rgba(c[0], c[1], c[2], 0.9 * mascot_t)
        ctx.fill()
    ctx.new_path()
    ctx.arc(0, 0, 48, 0, math.tau)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 1.0)
    ctx.fill()
    ctx.set_line_width(4)
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 0.95)
    ctx.stroke()
    draw_surface_fit(ctx, light_mark, -26, -26, 52, 52, alpha=1.0)
    ctx.restore()

    # Animated status timeline checkmarks
    ty = cy + ch + 52
    checks = [
        ("Policy checks passed (limits & allowlist)", 7.15),
        ("Authorized via scoped agent key", 7.35),
    ]
    for idx, (label, start_t) in enumerate(checks):
        cp = ease_back(seg(t, start_t, start_t + 0.35), s=1.35)
        iy = ty + idx * 54
        ctx.new_path()
        ctx.arc(cx + 18, iy, 16 * max(0.01, cp), 0, math.tau)
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], cp)
        ctx.fill()
        draw_text(ctx, "✓", cx + 18, iy, size=18, weight=Pango.Weight.BOLD, color=SLATE_DARK, alpha=cp, align="center", valign="center")
        draw_text(ctx, label, cx + 48, iy, size=18, weight=Pango.Weight.MEDIUM, color=PAPER, alpha=cp, valign="center")

    # Pill notice banner
    ny = ty + 114
    np = ease_out(seg(t, 7.45, 7.8))
    rrect(ctx, cx, ny, cw, 46, 23)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.2 * np)
    ctx.fill()
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.55 * np)
    ctx.set_line_width(1.2)
    ctx.stroke()
    draw_text(ctx, "Finalized on NEAR in < 1 second", x + w / 2, ny + 23, size=16.5, weight=Pango.Weight.SEMIBOLD, color=TEAL, alpha=np, align="center", valign="center")

    # Info card
    iby = ny + 68
    rrect(ctx, cx, iby, cw, 118, 18)
    ctx.set_source_rgba(1, 1, 1, 0.05)
    ctx.fill()
    ctx.set_source_rgba(1, 1, 1, 0.14)
    ctx.set_line_width(1.2)
    ctx.stroke()
    draw_text(
        ctx,
        "Owner can pause this agent or revoke spending permissions at any moment. Every action is recorded in the audit trail.",
        cx + 22,
        iby + 20,
        size=15.5,
        color=(0.78, 0.82, 0.83),
        max_width=cw - 44,
    )

    # Bottom white CTA button
    by = y + h - 98
    rrect(ctx, cx, by, cw, 64, 16)
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.fill()
    draw_text(ctx, "View Audit Trail  ↗", x + w / 2, by + 32, size=20, weight=Pango.Weight.SEMIBOLD, color=INK, align="center", valign="center")


def draw_phone_sequence(ctx, t, light_mark, near_surf):
    # Enter from bottom at 2.6..3.35, zoom in at 4.5..5.2, hold til 8.75, exit 8.75..9.65
    enter = ease_out(seg(t, 2.55, 3.35))
    exit_p = ease_in(seg(t, 8.75, 9.6))
    zoom = ease_in_out(seg(t, 4.45, 5.25)) * (1.0 - ease_in_out(seg(t, 8.3, 8.9)))

    base_pw, base_ph = 490, 990
    scale = 1.0 + zoom * 0.56
    tilt = math.sin(seg(t, 6.2, 8.2) * math.pi) * (-0.065)

    cx = W / 2
    cy = lerp(H + 560, H * 0.54, enter) + exit_p * (H * 0.78) - zoom * 60

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(tilt)
    ctx.scale(scale, scale)

    px, py = -base_pw / 2, -base_ph / 2

    # Hands behind device
    draw_hands_back(ctx, px, py, base_pw, base_ph)

    # Device drop shadow
    rrect(ctx, px + 10, py + 24, base_pw, base_ph, 58)
    ctx.set_source_rgba(0, 0, 0, 0.34)
    ctx.fill()

    # Outer titanium matte frame
    rrect(ctx, px - 12, py - 12, base_pw + 24, base_ph + 24, 58)
    frame_grad = cairo.LinearGradient(px, py, px + base_pw, py + base_ph)
    frame_grad.add_color_stop_rgba(0.0, 0.24, 0.27, 0.28, 1.0)
    frame_grad.add_color_stop_rgba(0.5, 0.08, 0.095, 0.1, 1.0)
    frame_grad.add_color_stop_rgba(1.0, 0.20, 0.23, 0.24, 1.0)
    ctx.set_source(frame_grad)
    ctx.fill()

    # Inner screen clip
    ctx.save()
    rrect(ctx, px, py, base_pw, base_ph, 42)
    ctx.clip()

    if t < 3.15:
        # Dark sleeping glass before splash lights up
        ctx.set_source_rgba(0.05, 0.06, 0.065, 1.0)
        ctx.rectangle(px, py, base_pw, base_ph)
        ctx.fill()
    elif t < 4.45:
        draw_screen_splash(ctx, px, py, base_pw, base_ph, t, light_mark)
    elif t < 6.9:
        draw_screen_send(ctx, px, py, base_pw, base_ph, t, near_surf)
    else:
        draw_screen_sent(ctx, px, py, base_pw, base_ph, t, light_mark)

    ctx.restore()

    # Dynamic Island pill
    rrect(ctx, -64, py + 12, 128, 30, 15)
    ctx.set_source_rgba(0.03, 0.035, 0.04, 1.0)
    ctx.fill()

    # Front thumbs gripping bezels (subtle tap motion on authorize button)
    tap = math.sin(seg(t, 6.32, 6.72) * math.pi)
    draw_thumbs_front(ctx, px, py, base_pw, base_ph, tap_amount=tap)

    ctx.restore()


# ---------------------------------------------------------------------------
# Outro Slogan Pills, Brand Wordmark & CTA Stack (10.5 - 16.0s)
# ---------------------------------------------------------------------------
def draw_pill(ctx, text, cx, cy, bg, fg, size=58, pad_x=52, pad_y=20, scale=1.0, alpha=1.0, border=None):
    if alpha <= 0.01 or scale <= 0.01:
        return
    layout = PangoCairo.create_layout(ctx)
    desc = Pango.FontDescription()
    desc.set_family(SANS_FAMILY)
    desc.set_absolute_size(size * Pango.SCALE)
    desc.set_weight(Pango.Weight.SEMIBOLD)
    layout.set_font_description(desc)
    layout.set_text(text, -1)
    _, log = layout.get_pixel_extents()
    pw = log.width + pad_x * 2
    ph = log.height + pad_y * 2

    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(scale, scale)

    # Soft shadow
    rrect(ctx, -pw / 2, -ph / 2 + 8, pw, ph, ph / 2)
    ctx.set_source_rgba(SLATE[0], SLATE[1], SLATE[2], 0.16 * alpha)
    ctx.fill()

    rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2)
    ctx.set_source_rgba(bg[0], bg[1], bg[2], alpha)
    ctx.fill()
    if border is not None:
        ctx.set_source_rgba(border[0], border[1], border[2], 0.22 * alpha)
        ctx.set_line_width(2.5)
        ctx.stroke()

    draw_text(ctx, text, 0, -1, size=size, weight=Pango.Weight.SEMIBOLD, color=fg, alpha=alpha, align="center", valign="center", letter_spacing=-1.2)
    ctx.restore()


def draw_outro_overlay(ctx, t, dark_mark):
    if t < 10.45:
        return

    # Subtle paper calm behind the centered slogan stack for crisp contrast
    calm = ease_out(seg(t, 10.5, 11.4))
    halo = cairo.RadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, 560)
    halo.add_color_stop_rgba(0.0, PAPER[0], PAPER[1], PAPER[2], 0.62 * calm)
    halo.add_color_stop_rgba(1.0, PAPER[0], PAPER[1], PAPER[2], 0.0)
    ctx.set_source(halo)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    # 3 stacked editorial slogan pills echoing Mular's bouncy cadence
    p1 = ease_back(seg(t, 10.65, 11.2), s=1.5)
    p2 = ease_back(seg(t, 10.95, 11.5), s=1.5)
    p3 = ease_back(seg(t, 11.25, 11.8), s=1.5)

    draw_pill(ctx, "Give agents", W / 2, 690, PLUM, INK, size=62, pad_x=54, pad_y=22, scale=p1, alpha=clamp(p1 * 1.4))
    draw_pill(ctx, "the power", W / 2, 810, SLATE, PAPER, size=62, pad_x=54, pad_y=22, scale=p2, alpha=clamp(p2 * 1.4))
    draw_pill(ctx, "to transact", W / 2, 930, SLATE, PAPER, size=62, pad_x=54, pad_y=22, scale=p3, alpha=clamp(p3 * 1.4))

    # Small badge underneath: NEW · POLICY-CONTROLLED ON NEAR
    bp = ease_back(seg(t, 11.65, 12.15), s=1.35)
    if bp > 0.01:
        bw, bh = 420, 46
        ctx.save()
        ctx.translate(W / 2, 1038)
        ctx.scale(bp, bp)
        rrect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2)
        ctx.set_source_rgba(WHITE[0], WHITE[1], WHITE[2], 0.96)
        ctx.fill()
        ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.12)
        ctx.set_line_width(1.6)
        ctx.stroke()
        draw_text(ctx, "NEW", -bw / 2 + 30, 1, size=15, weight=Pango.Weight.BOLD, color=SAGE_DEEP, valign="center", letter_spacing=1.2)
        draw_text(ctx, "POLICY-CONTROLLED ON NEAR", -bw / 2 + 92, 1, size=15, weight=Pango.Weight.SEMIBOLD, color=INK, valign="center", letter_spacing=1.15)
        ctx.restore()

    # Official Automa mark + Newsreader wordmark
    lp = ease_out(seg(t, 12.25, 12.85))
    if lp > 0.01:
        ly = 1175 + (1.0 - lp) * 24
        ctx.save()
        ctx.translate(W / 2, ly)
        draw_surface_fit(ctx, dark_mark, -182, -40, 76, 76, alpha=lp)
        draw_text(ctx, "Automa", 34, 0, family=SERIF_FAMILY, size=76, color=INK, alpha=lp, align="center", valign="center", letter_spacing=-1.6)
        ctx.restore()

    # Primary Explore Automa pill (12.9 - 14.3), transitions into stacked automa.xyz + Read the Docs
    if t < 14.25:
        cp = ease_back(seg(t, 12.85, 13.4), s=1.4)
        cf = 1.0 - ease_in(seg(t, 13.9, 14.25))
        draw_pill(ctx, "Explore Automa", W / 2, 1385, SLATE, PAPER, size=34, pad_x=58, pad_y=22, scale=cp * (0.94 + 0.06 * cf), alpha=clamp(cp * cf * 1.4))
        # Colored concept dots underneath
        for i, col in enumerate([TEAL, INDIGO, PLUM, AMBER]):
            ctx.new_path()
            ctx.arc(W / 2 - 42 + i * 28, 1465, 6.5, 0, math.tau)
            ctx.set_source_rgba(col[0], col[1], col[2], clamp(cp * cf))
            ctx.fill()
    else:
        b1 = ease_back(seg(t, 14.25, 14.75), s=1.35)
        b2 = ease_back(seg(t, 14.48, 14.98), s=1.35)
        draw_pill(ctx, "automa.xyz", W / 2, 1360, SLATE, PAPER, size=32, pad_x=78, pad_y=20, scale=b1, alpha=clamp(b1 * 1.4))
        draw_pill(ctx, "Read the Docs  ↗", W / 2, 1466, WHITE, INK, size=29, pad_x=58, pad_y=19, scale=b2, alpha=clamp(b2 * 1.4), border=INK)


# ---------------------------------------------------------------------------
# Frame renderer
# ---------------------------------------------------------------------------
def render_frame(ctx, t, dark_mark, light_mark, near_surf):
    walk_dist = t * 0.72
    show_door = t < 2.6
    show_badges = t >= 9.35

    draw_corridor(ctx, t, walk_dist, show_doorway=show_door, show_badges=show_badges, near_surf=near_surf)

    # Show walking feet outside the extreme phone zoom
    if t < 4.55 or t > 8.9:
        draw_walking_feet(ctx, t)

    if 2.45 <= t <= 9.65:
        draw_phone_sequence(ctx, t, light_mark, near_surf)

    draw_outro_overlay(ctx, t, dark_mark)


# ---------------------------------------------------------------------------
# Synthesized upbeat funky groove + UI SFX (zero external deps, copyright-free)
# ---------------------------------------------------------------------------
def generate_audio(path):
    sr = 44100
    n_samples = int(sr * DURATION)
    bpm = 112.0
    beat_s = 60.0 / bpm

    # Rhodes-style major 7th chord progression (warm, upbeat, editorial)
    chords = [
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [261.63, 329.63, 392.00, 493.88],  # Cmaj7
        [196.00, 246.94, 293.66, 392.00],  # G6
    ]
    bass_notes = [110.0, 87.31, 130.81, 98.0]

    # Exact UI cue timestamps
    key_taps = [4.75, 4.95, 5.15, 5.35, 5.55]
    confirm_t = 6.95
    pill_pops = [10.65, 10.95, 11.25, 11.65, 12.85, 14.25]

    rng_a = random.Random(7)
    samples = bytearray(n_samples * 2)

    for i in range(n_samples):
        t = i / sr
        bar_f = t / (beat_s * 4.0)
        bar = int(bar_f) % len(chords)
        beat_in_bar = (t / beat_s) % 4.0
        beat_pos = (t / beat_s) % 1.0
        sixteenth = (t / (beat_s / 4.0)) % 1.0

        val = 0.0

        # Warm electric piano chords pulsing on upbeat
        chord_env = math.exp(-((beat_in_bar % 1.0) * 3.8)) * (0.65 + 0.35 * (int(beat_in_bar) % 2 == 0))
        if t < 15.6:
            for f in chords[bar]:
                val += 0.042 * chord_env * (math.sin(math.tau * f * t) + 0.25 * math.sin(math.tau * f * 2 * t))

        # Punchy funky bassline
        bass_f = bass_notes[bar] * (1.0 if beat_in_bar < 2.5 else 1.122)
        bass_env = math.exp(-((beat_in_bar % 0.5) * 9.0))
        val += 0.14 * bass_env * math.sin(math.tau * bass_f * t)

        # Tight kick on beats 0, 1, 2, 3
        if beat_pos < 0.22:
            kf = 140.0 * math.exp(-beat_pos * 26.0) + 46.0
            val += 0.26 * math.exp(-beat_pos * 18.0) * math.sin(math.tau * kf * beat_pos)

        # Crisp off-beat hi-hat
        if 0.45 <= beat_pos <= 0.58:
            hp = beat_pos - 0.45
            val += 0.045 * math.exp(-hp * 60.0) * (rng_a.random() * 2 - 1)
        elif sixteenth < 0.14:
            val += 0.015 * math.exp(-sixteenth * 55.0) * (rng_a.random() * 2 - 1)

        # Soft clap on beats 1 and 3
        if (1.0 <= beat_in_bar < 1.15) or (3.0 <= beat_in_bar < 3.15):
            cp = (beat_in_bar % 1.0)
            val += 0.08 * math.exp(-cp * 36.0) * (rng_a.random() * 2 - 1)

        # UI key tap clicks
        for kt in key_taps:
            dt = t - kt
            if 0 <= dt < 0.055:
                val += 0.11 * math.exp(-dt * 95.0) * math.sin(math.tau * 980.0 * dt)

        # Authorize tap thump
        dt = t - 6.45
        if 0 <= dt < 0.12:
            val += 0.16 * math.exp(-dt * 38.0) * math.sin(math.tau * (420 - dt * 1500) * dt)

        # Sent confirmation crystalline chord chime
        dt = t - confirm_t
        if 0 <= dt < 0.85:
            env = math.exp(-dt * 4.5)
            val += 0.09 * env * (
                math.sin(math.tau * 523.25 * dt)
                + math.sin(math.tau * 659.25 * dt)
                + math.sin(math.tau * 783.99 * dt)
                + 0.7 * math.sin(math.tau * 1046.5 * dt)
            )

        # Pop SFX for outro pills
        for pt in pill_pops:
            dt = t - pt
            if 0 <= dt < 0.09:
                val += 0.09 * math.exp(-dt * 52.0) * math.sin(math.tau * (320 + dt * 3600) * dt)

        # Gentle fade in & out
        if t < 0.25:
            val *= t / 0.25
        elif t > DURATION - 0.85:
            val *= max(0.0, (DURATION - t) / 0.85)

        s = int(max(-1.0, min(1.0, val)) * 32767)
        struct.pack_into("<h", samples, i * 2, s)

    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(samples)


def main():
    dark_mark = load_png(os.path.join(PUBLIC, "automa-mark-dark.png"))
    light_mark = load_png(os.path.join(PUBLIC, "automa-mark-light.png"))
    near_surf = load_png(os.path.join(PUBLIC, "near-dark.png"))

    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surface)
    ctx.set_antialias(cairo.ANTIALIAS_DEFAULT)

    if len(sys.argv) >= 3 and sys.argv[1] == "--preview":
        t = float(sys.argv[2])
        render_frame(ctx, t, dark_mark, light_mark, near_surf)
        out_png = sys.argv[3] if len(sys.argv) >= 4 else f"/tmp/automa-reel-{t:.1f}.png"
        surface.write_to_png(out_png)
        print("Wrote preview:", out_png)
        return

    print("Generating soundtrack...")
    generate_audio(TMP_AUDIO)

    print(f"Rendering {TOTAL_FRAMES} frames ({W}x{H} @ {FPS}fps) -> {OUT_MP4}")
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", TMP_AUDIO,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        OUT_MP4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    for f_idx in range(TOTAL_FRAMES):
        t = f_idx / FPS
        render_frame(ctx, t, dark_mark, light_mark, near_surf)
        proc.stdin.write(surface.get_data())
        if (f_idx + 1) % 60 == 0:
            print(f"  {f_idx + 1}/{TOTAL_FRAMES} frames ({t:.1f}s)")

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed with exit code {rc}")
    print("Done:", OUT_MP4, f"({os.path.getsize(OUT_MP4) / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
