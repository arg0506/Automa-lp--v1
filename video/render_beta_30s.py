"""
Automa 30-second (0:30) 16:9 (1920x1080 @ 24fps) Beta Launch Film — v2 (Startup-Ready).
Uses the custom-synthesized 120 BPM electronic-cinematic soundtrack (`soundtrack_v2.wav`),
zero corner clutter, masked baseline reveals, a live glassmorphic API policy card,
official Automa logo, and all 10 real official blockchain logos.

Usage:
  python3 video/render_beta_30s.py               # builds video/automa-beta-launch-30s.mp4
  python3 video/render_beta_30s.py --preview 15  # renders a single QA PNG frame
"""

import math
import os
import random
import subprocess
import sys
import cairo
import gi

gi.require_version("Pango", "1.0")
gi.require_version("PangoCairo", "1.0")
from gi.repository import Pango, PangoCairo  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SCRATCH = "/home/Argha/.gemini/antigravity-cli/brain/43865961-90e9-4156-a754-08e13eaa636b/scratch/beta-30s"
FRAMES_A = os.path.join(SCRATCH, "frames_a")
FRAMES_B = os.path.join(SCRATCH, "frames_b")
FRAMES_C = os.path.join(SCRATCH, "frames_c")
LOGOS_AUTOMA = os.path.join(SCRATCH, "logos")
LOGOS_CHAINS = os.path.join(HERE, "assets", "chains_rgba")
SOUNDTRACK = os.path.join(SCRATCH, "soundtrack_v2.wav")
OUT_MP4 = os.path.join(HERE, "automa-beta-launch-30s.mp4")

W, H = 1920, 1080
FPS = 24
DURATION = 30.0
TOTAL_FRAMES = int(FPS * DURATION)  # 720 frames

# Exact 120 BPM beat-synced timeline (matches synth_soundtrack.py)
ACT1 = (0.00, 5.60)   # Urban cyclist tracking shot
ACT2 = (5.60, 8.40)   # Footsteps build
ACT3 = (8.40, 13.80)  # Automa reveal on 8.40s impact hit
ACT4 = (13.80, 21.40) # 120 BPM drop: live API card -> 10 real chain logos
ACT5 = (21.40, 26.20) # Alabaster constellation breakdown
ACT6 = (26.20, 30.00) # Finale Cmaj9 chord boom

# Palette
OBS_BG = (0.062, 0.078, 0.082)
OBS_MID = (0.105, 0.132, 0.136)
PAPER = (0.952, 0.952, 0.946)
INK = (0.095, 0.118, 0.122)
INK_MUTED = (0.36, 0.40, 0.41)
WHITE = (0.97, 0.97, 0.965)
MUTED_LIGHT = (0.76, 0.79, 0.80)
TEAL = (0.408, 0.680, 0.640)
INDIGO = (0.561, 0.643, 0.863)
PLUM = (0.898, 0.718, 0.835)

SERIF = "FreeSerif"
SANS = "Adwaita Sans"

CHAINS = [
    ("near", "NEAR"),
    ("ethereum", "ETHEREUM"),
    ("base", "BASE"),
    ("arbitrum", "ARBITRUM"),
    ("optimism", "OPTIMISM"),
    ("polygon", "POLYGON"),
    ("solana", "SOLANA"),
    ("bitcoin", "BITCOIN"),
    ("sui", "SUI"),
    ("usdc", "USDC"),
]


def clamp(x, lo=0.0, hi=1.0):
    return lo if x < lo else hi if x > hi else x


def ease_out_cubic(t):
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_out_expo(t):
    t = clamp(t)
    return 1.0 if t >= 1.0 else 1.0 - 2.0 ** (-9.0 * t)


def ease_in_out(t):
    t = clamp(t)
    return t * t * (3.0 - 2.0 * t)


def progress(t, start, end):
    return clamp((t - start) / max(1e-6, end - start))


def list_frames(folder):
    if not os.path.isdir(folder):
        return []
    return sorted(
        os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".png")
    )


def load_png(path):
    return cairo.ImageSurface.create_from_png(path)


class Assets:
    def __init__(self):
        self.a_paths = list_frames(FRAMES_A)
        self.b_paths = list_frames(FRAMES_B)
        self.c_paths = list_frames(FRAMES_C)
        self.automa_light = load_png(os.path.join(LOGOS_AUTOMA, "automa-light.png"))
        self.automa_dark = load_png(os.path.join(LOGOS_AUTOMA, "automa-dark.png"))
        self.chains = {
            key: load_png(os.path.join(LOGOS_CHAINS, f"{key}.png"))
            for key, _ in CHAINS
        }

        rng = random.Random(99)
        self.particles = [
            (
                rng.uniform(0, W),
                rng.uniform(0, H),
                rng.uniform(0.9, 2.2),
                rng.uniform(0.08, 0.28),
                rng.uniform(-10, 10),
                rng.uniform(-16, -4),
                rng.choice([WHITE, TEAL, INDIGO, PLUM]),
                rng.uniform(0, math.tau),
            )
            for _ in range(84)
        ]

        # Subtle crisp 35mm film grain tile
        self.grain_surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, 320, 180)
        gctx = cairo.Context(self.grain_surf)
        rng2 = random.Random(13)
        for gy in range(0, 180, 2):
            for gx in range(0, 320, 2):
                v = rng2.uniform(0.0, 1.0)
                if v > 0.74:
                    gctx.set_source_rgba(1, 1, 1, (v - 0.74) * 0.12)
                    gctx.rectangle(gx, gy, 2, 2)
                    gctx.fill()
                elif v < 0.24:
                    gctx.set_source_rgba(0, 0, 0, (0.24 - v) * 0.14)
                    gctx.rectangle(gx, gy, 2, 2)
                    gctx.fill()


def rounded_rect(ctx, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_text(
    ctx,
    text,
    x,
    y,
    font_family=SANS,
    size=42,
    weight="Regular",
    color=WHITE,
    alpha=1.0,
    align="center",
    tracking=0,
    italic=False,
):
    if alpha <= 0.005:
        return 0, 0
    layout = PangoCairo.create_layout(ctx)
    desc = Pango.FontDescription()
    desc.set_family(font_family)
    desc.set_size(int(size * Pango.SCALE))
    weight_map = {
        "Light": Pango.Weight.LIGHT,
        "Regular": Pango.Weight.NORMAL,
        "Medium": Pango.Weight.MEDIUM,
        "SemiBold": Pango.Weight.SEMIBOLD,
        "Bold": Pango.Weight.BOLD,
    }
    desc.set_weight(weight_map.get(weight, Pango.Weight.NORMAL))
    if italic:
        desc.set_style(Pango.Style.ITALIC)
    layout.set_font_description(desc)
    if tracking != 0:
        attrs = Pango.AttrList()
        attrs.insert(Pango.attr_letter_spacing_new(int(tracking * Pango.SCALE)))
        layout.set_attributes(attrs)
    layout.set_text(text, -1)
    if align == "center":
        layout.set_alignment(Pango.Alignment.CENTER)
    elif align == "right":
        layout.set_alignment(Pango.Alignment.RIGHT)
    else:
        layout.set_alignment(Pango.Alignment.LEFT)

    _, log_rect = layout.get_pixel_extents()
    tw, th = log_rect.width, log_rect.height
    dx = x - tw / 2 if align == "center" else (x - tw if align == "right" else x)
    dy = y - th / 2

    ctx.save()
    ctx.move_to(dx, dy)
    ctx.set_source_rgba(color[0], color[1], color[2], clamp(alpha))
    PangoCairo.show_layout(ctx, layout)
    ctx.restore()
    return tw, th


def draw_masked_line(ctx, text, x, y, slide_p, alpha=1.0, **kwargs):
    """Slides text cleanly up from an invisible baseline mask (Linear/Apple reveal)."""
    if alpha <= 0.005 or slide_p <= 0.005:
        return
    size = kwargs.get("size", 42)
    box_h = size * 1.48
    e = ease_out_expo(slide_p)
    ctx.save()
    ctx.rectangle(0, y - box_h * 0.56, W, box_h * 1.12)
    ctx.clip()
    draw_text(ctx, text, x, y + (1.0 - e) * (size * 0.95), alpha=alpha * clamp(slide_p * 1.4), **kwargs)
    ctx.restore()


def draw_surface_centered(ctx, surf, cx, cy, size, alpha=1.0, circular_clip=False):
    if alpha <= 0.005:
        return
    sw, sh = surf.get_width(), surf.get_height()
    scale = size / max(sw, sh)
    ctx.save()
    if circular_clip:
        ctx.arc(cx, cy, size / 2.0, 0, math.tau)
        ctx.clip()
    ctx.translate(cx - (sw * scale) / 2.0, cy - (sh * scale) / 2.0)
    ctx.scale(scale, scale)
    ctx.set_source_surface(surf, 0, 0)
    ctx.paint_with_alpha(clamp(alpha))
    ctx.restore()


def draw_video_frame(ctx, paths, local_t, clip_dur, scrim_alpha=0.34, zoom=1.055, assets=None, max_frac=0.9999):
    if not paths:
        ctx.set_source_rgb(*OBS_BG)
        ctx.paint()
        return
    u = clamp(local_t / max(1e-6, clip_dur), 0.0, 1.0) * max_frac
    idx = min(len(paths) - 1, int(u * len(paths)))
    surf = load_png(paths[idx])

    cur_zoom = 1.0 + (zoom - 1.0) * ease_in_out(local_t / max(1e-6, clip_dur))
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(cur_zoom, cur_zoom)
    ctx.translate(-W / 2, -H / 2)
    ctx.set_source_surface(surf, 0, 0)
    ctx.paint()
    ctx.restore()

    vig = cairo.RadialGradient(W / 2, H * 0.48, H * 0.24, W / 2, H / 2, W * 0.68)
    vig.add_color_stop_rgba(0.0, 0.03, 0.035, 0.04, scrim_alpha * 0.48)
    vig.add_color_stop_rgba(1.0, 0.015, 0.02, 0.025, min(0.84, scrim_alpha + 0.34))
    ctx.set_source(vig)
    ctx.paint()

    if assets is not None:
        ox = int((local_t * 97) % 160)
        oy = int((local_t * 61) % 90)
        ctx.save()
        pat = cairo.SurfacePattern(assets.grain_surf)
        pat.set_extend(cairo.EXTEND_REPEAT)
        mat = cairo.Matrix()
        mat.scale(1 / 6.0, 1 / 6.0)
        mat.translate(ox, oy)
        pat.set_matrix(mat)
        ctx.set_source(pat)
        ctx.paint_with_alpha(0.28)
        ctx.restore()


def draw_obsidian_bg(ctx, t, assets):
    bg = cairo.LinearGradient(0, 0, W, H)
    bg.add_color_stop_rgb(0.0, OBS_BG[0], OBS_BG[1], OBS_BG[2])
    bg.add_color_stop_rgb(0.55, OBS_MID[0], OBS_MID[1], OBS_MID[2])
    bg.add_color_stop_rgb(1.0, 0.042, 0.055, 0.060)
    ctx.set_source(bg)
    ctx.paint()

    dx = math.sin(t * 0.45) * 95
    dy = math.cos(t * 0.34) * 48
    for cx, cy, rad, col, al in [
        (W * 0.34 + dx, H * 0.44 + dy, 580, TEAL, 0.14),
        (W * 0.66 - dx * 0.7, H * 0.56 - dy, 640, INDIGO, 0.12),
        (W * 0.50 + dx * 0.3, H * 0.70, 520, PLUM, 0.09),
    ]:
        g = cairo.RadialGradient(cx, cy, 0, cx, cy, rad)
        g.add_color_stop_rgba(0, col[0], col[1], col[2], al)
        g.add_color_stop_rgba(1, col[0], col[1], col[2], 0.0)
        ctx.set_source(g)
        ctx.paint()

    for px, py, r, a, vx, vy, col, phase in assets.particles:
        x = (px + vx * t) % W
        y = (py + vy * t) % H
        twinkle = 0.60 + 0.40 * math.sin(t * 2.4 + phase)
        ctx.set_source_rgba(col[0], col[1], col[2], a * twinkle)
        ctx.arc(x, y, r, 0, math.tau)
        ctx.fill()


def draw_hairline_progress(ctx, t, dark=True):
    """Single ultra-clean edge progress hairline — zero corner clutter."""
    fg = WHITE if dark else INK
    bar_y = H - 3
    ctx.set_source_rgba(fg[0], fg[1], fg[2], 0.10)
    ctx.rectangle(0, bar_y, W, 3)
    ctx.fill()

    fill_w = W * clamp(t / DURATION)
    grad = cairo.LinearGradient(0, 0, W, 0)
    grad.add_color_stop_rgba(0, TEAL[0], TEAL[1], TEAL[2], 0.95)
    grad.add_color_stop_rgba(0.55, INDIGO[0], INDIGO[1], INDIGO[2], 0.95)
    grad.add_color_stop_rgba(1, PLUM[0], PLUM[1], PLUM[2], 0.95)
    ctx.set_source(grad)
    ctx.rectangle(0, bar_y, fill_w, 3)
    ctx.fill()


def draw_pill(ctx, cx, cy, text, alpha=1.0, style="glass_dark", pulse_t=0.0):
    if alpha <= 0.01:
        return
    est_w = max(210, len(text) * 14.5 + 88)
    pw, ph = est_w, 48
    x = cx - pw / 2
    y = cy - ph / 2

    ctx.save()
    rounded_rect(ctx, x, y, pw, ph, ph / 2)
    if style == "white":
        ctx.set_source_rgba(0.97, 0.97, 0.96, alpha)
        ctx.fill()
        draw_text(ctx, text, cx, cy, font_family=SANS, size=15, weight="SemiBold", color=INK, alpha=alpha, tracking=1.5)
    else:
        ctx.set_source_rgba(1, 1, 1, 0.08 * alpha)
        ctx.fill_preserve()
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.45 * alpha)
        ctx.set_line_width(1.2)
        ctx.stroke()

        dot_x = x + 30
        dot_r = 4.2 + 1.0 * math.sin(pulse_t * 4.8)
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.28 * alpha)
        ctx.arc(dot_x, cy, dot_r + 5.0, 0, math.tau)
        ctx.fill()
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], alpha)
        ctx.arc(dot_x, cy, dot_r, 0, math.tau)
        ctx.fill()

        draw_text(ctx, text, cx + 12, cy, font_family=SANS, size=14, weight="SemiBold", color=WHITE, alpha=alpha * 0.96, tracking=3)
    ctx.restore()


def draw_chain_medallion(ctx, surf, label, cx, cy, size, alpha=1.0, dark=True, show_label=True):
    if alpha <= 0.005:
        return
    r = size / 2.0
    ctx.save()
    ctx.set_source_rgba(0, 0, 0, (0.36 if dark else 0.09) * alpha)
    ctx.arc(cx, cy + 7, r + 1.5, 0, math.tau)
    ctx.fill()

    ctx.arc(cx, cy, r, 0, math.tau)
    if dark:
        ctx.set_source_rgba(0.08, 0.10, 0.11, 0.84 * alpha)
    else:
        ctx.set_source_rgba(1, 1, 1, 0.98 * alpha)
    ctx.fill_preserve()
    ctx.set_line_width(1.4)
    ctx.set_source_rgba(1 if dark else 0.11, 1 if dark else 0.14, 1 if dark else 0.14, (0.20 if dark else 0.11) * alpha)
    ctx.stroke()

    draw_surface_centered(ctx, surf, cx, cy, size * 0.58, alpha=alpha, circular_clip=True)
    ctx.restore()

    if show_label:
        draw_text(
            ctx,
            label,
            cx,
            cy + r + 24,
            font_family=SANS,
            size=12.5,
            weight="SemiBold",
            color=WHITE if dark else INK,
            alpha=alpha * 0.90,
            tracking=2.2,
        )


def draw_live_policy_card(ctx, cx, cy, lt, assets):
    """Floating startup-ready dark glass product card showing real multi-chain policy check."""
    cw, ch = 780, 326
    x = cx - cw / 2
    y = cy - ch / 2
    in_p = ease_out_expo(progress(lt, 0.25, 0.95))
    out_p = 1.0 - ease_in_out(progress(lt, 3.15, 3.60))
    a = in_p * out_p
    if a <= 0.01:
        return

    y_off = (1.0 - in_p) * 32
    ctx.save()
    ctx.translate(0, y_off)

    # Outer ambient shadow
    rounded_rect(ctx, x - 2, y + 12, cw + 4, ch + 4, 28)
    ctx.set_source_rgba(0, 0, 0, 0.42 * a)
    ctx.fill()

    # Frosted dark glass body
    rounded_rect(ctx, x, y, cw, ch, 26)
    ctx.set_source_rgba(0.075, 0.095, 0.10, 0.88 * a)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 1, 0.16 * a)
    ctx.set_line_width(1.3)
    ctx.stroke()

    # Header bar
    draw_text(
        ctx,
        "POST  /api/v1/payments/requests",
        x + 36,
        y + 42,
        font_family="DejaVu Sans Mono",
        size=13.5,
        weight="Regular",
        color=MUTED_LIGHT,
        alpha=a * 0.85,
        align="left",
    )
    # Status pill top right
    rounded_rect(ctx, x + cw - 146, y + 26, 110, 32, 16)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.18 * a)
    ctx.fill()
    draw_text(
        ctx,
        "CONFIRMED",
        x + cw - 91,
        y + 42,
        font_family=SANS,
        size=10.5,
        weight="SemiBold",
        color=TEAL,
        alpha=a,
        tracking=1.8,
    )

    # Divider
    ctx.set_source_rgba(1, 1, 1, 0.09 * a)
    ctx.set_line_width(1.0)
    ctx.move_to(x + 36, y + 76)
    ctx.line_to(x + cw - 36, y + 76)
    ctx.stroke()

    # Main amount row with real USDC & Base logos (generous spacing)
    draw_surface_centered(ctx, assets.chains["usdc"], x + 66, y + 136, 48, alpha=a, circular_clip=True)
    draw_text(
        ctx,
        "12.50 USDC",
        x + 106,
        y + 136,
        font_family=SERIF,
        size=42,
        weight="Regular",
        color=WHITE,
        alpha=a,
        align="left",
    )

    # Arrow + Base destination
    draw_text(
        ctx,
        "→",
        x + 462,
        y + 136,
        font_family=SANS,
        size=26,
        weight="Light",
        color=MUTED_LIGHT,
        alpha=a * 0.72,
    )
    draw_surface_centered(ctx, assets.chains["base"], x + 520, y + 136, 40, alpha=a, circular_clip=True)
    draw_text(
        ctx,
        "Base Mainnet",
        x + 554,
        y + 136,
        font_family=SANS,
        size=22,
        weight="Medium",
        color=WHITE,
        alpha=a * 0.94,
        align="left",
    )

    # Animated 3-step fail-closed checkmarks
    checks = [
        ("Pinned contract verified  (eip155:8453)", 0.75),
        ("Fail-closed USD budget passed  ($12.50 / $100.00)", 1.25),
        ("Signed & finalized on-chain  ·  < 2s", 1.75),
    ]
    for i, (label, dt) in enumerate(checks):
        cp = ease_out_cubic(progress(lt, dt, dt + 0.40))
        row_y = y + 206 + i * 32
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], a * cp)
        ctx.arc(x + 46, row_y, 7.5, 0, math.tau)
        ctx.fill()
        # Crisp check stroke
        ctx.set_source_rgba(0.06, 0.08, 0.08, a * cp)
        ctx.set_line_width(1.8)
        ctx.move_to(x + 42.5, row_y + 0.2)
        ctx.line_to(x + 45.2, row_y + 3.0)
        ctx.line_to(x + 49.8, row_y - 2.6)
        ctx.stroke()

        draw_text(
            ctx,
            label,
            x + 68,
            row_y,
            font_family=SANS,
            size=15.5,
            weight="Regular",
            color=MUTED_LIGHT,
            alpha=a * cp * 0.95,
            align="left",
        )

    ctx.restore()


# ---------- Scenes ----------

def act1_rush(ctx, t, assets):
    s, e = ACT1
    lt = t - s
    dur = e - s
    draw_video_frame(ctx, assets.a_paths, lt, dur, scrim_alpha=0.38, zoom=1.06, assets=assets)

    if lt < 0.45:
        ctx.set_source_rgba(0.03, 0.04, 0.045, 1.0 - ease_out_cubic(lt / 0.45))
        ctx.paint()

    p1 = progress(lt, 0.35, 1.15)
    out1 = 1.0 - ease_in_out(progress(lt, 2.35, 2.85))
    draw_masked_line(
        ctx,
        "The internet moves fast.",
        W / 2,
        H / 2,
        p1,
        alpha=out1,
        font_family=SERIF,
        size=92,
        weight="Regular",
        color=WHITE,
        tracking=-1.5,
    )

    p2 = progress(lt, 2.85, 3.60)
    out2 = 1.0 - ease_in_out(progress(lt, 5.05, 5.55))
    draw_masked_line(
        ctx,
        "Agents move faster.",
        W / 2,
        H / 2,
        p2,
        alpha=out2,
        font_family=SERIF,
        size=96,
        weight="Regular",
        color=WHITE,
        italic=True,
        tracking=-1.5,
    )

    draw_hairline_progress(ctx, t, dark=True)


def act2_steps(ctx, t, assets):
    s, e = ACT2
    lt = t - s
    dur = e - s
    # Keep first half of cyclist/street bright & cinematic so zero dark leg blocks text
    draw_video_frame(ctx, assets.b_paths, lt, dur, scrim_alpha=0.18, zoom=1.05, assets=assets, max_frac=0.55)

    p = progress(lt, 0.20, 0.90)
    out = 1.0 - ease_in_out(progress(lt, 2.35, 2.75))
    draw_masked_line(
        ctx,
        "Give AI agents money.",
        W / 2,
        H / 2 - 30,
        p,
        alpha=out,
        font_family=SERIF,
        size=84,
        weight="Regular",
        color=WHITE,
        tracking=-1,
    )
    draw_masked_line(
        ctx,
        "Without handing over the keys.",
        W / 2,
        H / 2 + 52,
        progress(lt, 0.55, 1.25),
        alpha=out * 0.92,
        font_family=SANS,
        size=28,
        weight="Light",
        color=MUTED_LIGHT,
    )

    draw_hairline_progress(ctx, t, dark=True)


def act3_reveal(ctx, t, assets):
    s, e = ACT3
    lt = t - s
    draw_obsidian_bg(ctx, t, assets)

    # Subtle pulsing orbital ring expanding cleanly on the 8.40s beat
    ring_p = ease_out_expo(progress(lt, 0.0, 1.5))
    ring_r = 105 + ring_p * 128
    ctx.save()
    ctx.set_source_rgba(1, 1, 1, 0.08 * (1.0 - 0.25 * ring_p))
    ctx.set_line_width(1.2)
    ctx.arc(W / 2, H / 2 - 70, ring_r, 0, math.tau)
    ctx.stroke()
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.34 * ring_p)
    ctx.set_line_width(1.8)
    ctx.arc(W / 2, H / 2 - 70, ring_r, -math.pi * 0.8 + lt * 0.7, -math.pi * 0.2 + lt * 0.7)
    ctx.stroke()
    ctx.restore()

    out = 1.0 - ease_in_out(progress(lt, 4.90, 5.35))
    logo_in = ease_out_expo(progress(lt, 0.05, 0.95))
    draw_surface_centered(ctx, assets.automa_light, W / 2, H / 2 - 72 + (1.0 - logo_in) * 16, 126, alpha=logo_in * out)

    draw_masked_line(
        ctx,
        "Automa",
        W / 2,
        H / 2 + 44,
        progress(lt, 0.45, 1.20),
        alpha=out,
        font_family=SERIF,
        size=86,
        weight="Regular",
        color=WHITE,
        tracking=-1,
    )

    draw_pill(
        ctx,
        W / 2,
        H / 2 + 132,
        "BETA IS NOW LIVE",
        alpha=ease_out_cubic(progress(lt, 1.15, 1.85)) * out,
        style="glass_dark",
        pulse_t=lt,
    )

    draw_masked_line(
        ctx,
        "Programmable payments for autonomous AI agents.",
        W / 2,
        H / 2 + 206,
        progress(lt, 1.65, 2.35),
        alpha=out * 0.88,
        font_family=SANS,
        size=22,
        weight="Light",
        color=MUTED_LIGHT,
    )

    draw_hairline_progress(ctx, t, dark=True)


def act4_multichain_footage(ctx, t, assets):
    s, e = ACT4
    lt = t - s
    dur = e - s
    draw_video_frame(ctx, assets.c_paths, lt, dur, scrim_alpha=0.52, zoom=1.07, assets=assets)

    # Beat 1 (0.0 -> 3.6s): Live glassmorphic API policy check card
    draw_live_policy_card(ctx, W / 2, H / 2, lt, assets)

    # Beat 2 (3.6 -> 7.6s): Clean floating 10-chain real logo showcase
    sub_in = ease_out_cubic(progress(lt, 3.55, 4.10))
    sub_out = 1.0 - ease_in_out(progress(lt, 7.15, 7.55))
    sub_a = sub_in * sub_out

    draw_text(
        ctx,
        "Every major chain. One policy layer.",
        W / 2,
        H * 0.255,
        font_family=SERIF,
        size=58,
        weight="Regular",
        color=WHITE,
        alpha=sub_a,
        tracking=-1,
    )

    cols = 5
    spacing_x = 246
    spacing_y = 204
    start_x = W / 2 - ((cols - 1) * spacing_x) / 2
    row_y0 = H * 0.465

    for idx, (key, label) in enumerate(CHAINS):
        row = idx // cols
        col = idx % cols
        delay = 3.60 + idx * 0.10
        item_in = ease_out_expo(progress(lt, delay, delay + 0.55))
        cx = start_x + col * spacing_x
        bob = math.sin(lt * 2.4 + idx * 0.65) * 4.5
        cy = row_y0 + row * spacing_y + (1.0 - item_in) * 28 + bob
        draw_chain_medallion(ctx, assets.chains[key], label, cx, cy, 108, alpha=item_in * sub_out, dark=True)

    draw_hairline_progress(ctx, t, dark=True)


def act5_constellation(ctx, t, assets):
    s, e = ACT5
    lt = t - s

    bg = cairo.LinearGradient(0, 0, W, H)
    bg.add_color_stop_rgb(0.0, 0.975, 0.975, 0.970)
    bg.add_color_stop_rgb(1.0, PAPER[0] - 0.015, PAPER[1] - 0.015, PAPER[2] - 0.015)
    ctx.set_source(bg)
    ctx.paint()

    draw_masked_line(
        ctx,
        "One layer. 15 networks.",
        W / 2,
        158,
        progress(lt, 0.10, 0.85),
        alpha=1.0,
        font_family=SERIF,
        size=74,
        weight="Regular",
        color=INK,
        tracking=-1.2,
    )

    cx, cy = W / 2, H * 0.545
    rx, ry = 590, 212
    grid_p = ease_out_cubic(progress(lt, 0.05, 0.85))

    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1.0, ry / rx)
    ctx.set_source_rgba(0.10, 0.13, 0.13, 0.08 * grid_p)
    ctx.set_line_width(1.2)
    ctx.arc(0, 0, rx, 0, math.tau)
    ctx.stroke()
    ctx.restore()

    positions = []
    n = len(CHAINS)
    for idx, (key, label) in enumerate(CHAINS):
        ang = -math.pi / 2 + (idx / n) * math.tau + lt * 0.045
        px = cx + math.cos(ang) * rx
        py = cy + math.sin(ang) * ry
        positions.append((idx, key, label, px, py))

        bp = ease_out_cubic(progress(lt, 0.20 + idx * 0.045, 0.85 + idx * 0.045))
        ctx.set_source_rgba(0.10, 0.13, 0.13, 0.13 * bp)
        ctx.set_line_width(1.2)
        ctx.move_to(cx, cy)
        ctx.line_to(cx + (px - cx) * bp, cy + (py - cy) * bp)
        ctx.stroke()

        pulse = (lt * 0.72 + idx * 0.13) % 1.0
        ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], 0.90 * bp)
        ctx.arc(cx + (px - cx) * pulse, cy + (py - cy) * pulse, 3.2, 0, math.tau)
        ctx.fill()

    hub_in = ease_out_expo(progress(lt, 0.10, 0.75))
    ctx.save()
    ctx.set_source_rgba(0.10, 0.13, 0.13, 0.08 * hub_in)
    ctx.arc(cx, cy + 6, 86, 0, math.tau)
    ctx.fill()
    ctx.set_source_rgba(1, 1, 1, hub_in)
    ctx.arc(cx, cy, 82, 0, math.tau)
    ctx.fill_preserve()
    ctx.set_source_rgba(0.10, 0.13, 0.13, 0.14 * hub_in)
    ctx.set_line_width(1.5)
    ctx.stroke()
    ctx.restore()
    draw_surface_centered(ctx, assets.automa_dark, cx, cy, 74, alpha=hub_in)

    for idx, key, label, px, py in positions:
        m_in = ease_out_expo(progress(lt, 0.30 + idx * 0.05, 0.90 + idx * 0.05))
        draw_chain_medallion(ctx, assets.chains[key], label, px, py + (1.0 - m_in) * 16, 84, alpha=m_in, dark=False)

    cap_in = ease_out_cubic(progress(lt, 1.0, 1.6))
    draw_text(
        ctx,
        "FAIL-CLOSED BUDGETS   ·   METEOR WALLET   ·   NEAR CHAIN SIGNATURES",
        W / 2,
        H - 96,
        font_family=SANS,
        size=13,
        weight="SemiBold",
        color=INK_MUTED,
        alpha=cap_in * 0.85,
        tracking=3,
    )

    draw_hairline_progress(ctx, t, dark=False)


def act6_finale(ctx, t, assets):
    s, e = ACT6
    lt = t - s
    dur = e - s
    draw_obsidian_bg(ctx, t, assets)

    fade_out = 1.0 - ease_in_out(progress(lt, dur - 0.65, dur))
    a_in = ease_out_expo(progress(lt, 0.10, 0.95))
    al = a_in * fade_out

    draw_surface_centered(ctx, assets.automa_light, W / 2 - 144, H * 0.34, 70, alpha=al)
    draw_text(ctx, "Automa", W / 2 + 42, H * 0.34, font_family=SERIF, size=64, weight="Regular", color=WHITE, alpha=al, tracking=-1)

    draw_masked_line(
        ctx,
        "Beta is live.",
        W / 2,
        H * 0.495,
        progress(lt, 0.18, 0.95),
        alpha=fade_out,
        font_family=SERIF,
        size=112,
        weight="Regular",
        color=WHITE,
        tracking=-2,
    )

    draw_pill(
        ctx,
        W / 2,
        H * 0.635,
        "Start building  ·  automa.xyz",
        alpha=ease_out_cubic(progress(lt, 0.65, 1.25)) * fade_out,
        style="white",
    )

    ribbon_y = H * 0.775
    ribbon_gap = 64
    r_start_x = W / 2 - ((len(CHAINS) - 1) * ribbon_gap) / 2
    for idx, (key, _) in enumerate(CHAINS):
        ri = ease_out_cubic(progress(lt, 0.50 + idx * 0.04, 0.95 + idx * 0.04)) * fade_out
        draw_chain_medallion(ctx, assets.chains[key], "", r_start_x + idx * ribbon_gap, ribbon_y + (1.0 - ri) * 10, 44, alpha=ri * 0.92, dark=True, show_label=False)

    if lt > dur - 0.65:
        ctx.set_source_rgba(0, 0, 0, ease_in_out(progress(lt, dur - 0.65, dur)))
        ctx.paint()


def render_frame(surface, t, assets):
    ctx = cairo.Context(surface)
    ctx.set_antialias(cairo.ANTIALIAS_BEST)

    if t < ACT1[1]:
        act1_rush(ctx, t, assets)
    elif t < ACT2[1]:
        act2_steps(ctx, t, assets)
    elif t < ACT3[1]:
        act3_reveal(ctx, t, assets)
    elif t < ACT4[1]:
        act4_multichain_footage(ctx, t, assets)
    elif t < ACT5[1]:
        act5_constellation(ctx, t, assets)
    else:
        act6_finale(ctx, t, assets)

    for boundary in (ACT1[1], ACT2[1], ACT3[1], ACT4[1], ACT5[1]):
        dist = abs(t - boundary)
        if dist < 0.20:
            d = (1.0 - dist / 0.20) * 0.76
            ctx.set_source_rgba(0.04, 0.05, 0.055, d)
            ctx.paint()


def main():
    assets = Assets()
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)

    if len(sys.argv) >= 3 and sys.argv[1] == "--preview":
        sec = float(sys.argv[2])
        render_frame(surface, sec, assets)
        out_png = os.path.join(SCRATCH, f"v2_preview_{sec:.1f}.png")
        surface.write_to_png(out_png)
        print(f"Wrote preview: {out_png}")
        return

    cmd = [
        "ffmpeg", "-y", "-v", "warning",
        "-f", "rawvideo", "-pix_fmt", "bgra",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-i", SOUNDTRACK,
        "-c:v", "libx264", "-preset", "medium", "-crf", "17",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-shortest", "-movflags", "+faststart",
        OUT_MP4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    for f in range(TOTAL_FRAMES):
        t = f / FPS
        render_frame(surface, t, assets)
        surface.flush()
        proc.stdin.write(surface.get_data())
        if f % 48 == 0 or f == TOTAL_FRAMES - 1:
            print(f"Rendered {f + 1}/{TOTAL_FRAMES} ({t:.1f}s)", flush=True)

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise SystemExit(f"ffmpeg failed with exit code {rc}")
    print(f"Done: {OUT_MP4} ({os.path.getsize(OUT_MP4) / 1048576:.2f} MB)")


if __name__ == "__main__":
    main()
