"""
Automa 60-second (1:00) 16:9 (1920x1080 @ 24fps) cinematic launch film.
Weaves the user's attached 30s studio-nature film (trimmed strictly to 1.85s-27.55s
so zero original brand text appears) with Automa's editorial paper (#F0F0EF),
deep slate (#22292A), stippled particle horizon, and Newsreader + Inter typography.

Usage:
  python3 video/render_launch_60s.py                # builds video/automa-launch-film-60s.mp4
  python3 video/render_launch_60s.py --preview 26   # renders a single QA frame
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
REPO = os.path.dirname(HERE)
PUBLIC = os.path.join(REPO, "public")
SRC_VIDEO = "/home/Argha/.gemini/antigravity-cli/brain/2e8e6bef-e9b4-4c9a-a8f1-bd6e4bcd910f/.user_uploaded/uploaded_media_1798633784030.mp4"
OUT_MP4 = os.path.join(HERE, "automa-launch-film-60s.mp4")

TMP_DIR = "/home/Argha/.gemini/antigravity-cli/brain/2e8e6bef-e9b4-4c9a-a8f1-bd6e4bcd910f/scratch/tmp-60s"
TMP_AUDIO = os.path.join(TMP_DIR, "soundtrack.wav")
CLIPS = {
    "act1": (1.85, 6.50),
    "act2": (8.35, 8.00),
    "act3": (16.35, 9.00),
    "act4": (22.05, 5.50),  # strictly ends at 27.55s (zero original logo frames!)
}

W, H = 1920, 1080
FPS = 24
DURATION = 60.0
TOTAL_FRAMES = int(FPS * DURATION)

GRADE_VF = (
    f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,"
    f"crop={W}:{H},"
    f"fps={FPS},"
    "unsharp=5:5:0.45:3:3:0.0,"
    "eq=contrast=1.05:saturation=0.90:brightness=-0.02,"
    "colorbalance=rs=-0.02:gs=0.01:bs=0.03:rh=0.01:bh=0.02,"
    "vignette=PI/6"
)

# Brand palette matching src/app/globals.css
PAPER = (0.941, 0.941, 0.937)       # #F0F0EF
INK = (0.114, 0.141, 0.145)         # #1D2425
INK_MUTED = (0.310, 0.341, 0.345)   # #4F5758
SLATE = (0.133, 0.161, 0.165)       # #22292A
SLATE_DARK = (0.090, 0.110, 0.114)  # #171C1D
TEAL = (0.408, 0.659, 0.627)        # #68A8A0
INDIGO = (0.561, 0.643, 0.863)      # #8FA4DC
PLUM = (0.898, 0.718, 0.835)        # #E5B7D5
AMBER = (0.847, 0.690, 0.533)       # #D8B088
WHITE = (0.988, 0.988, 0.984)

SERIF_FAMILY = "Newsreader 16pt 16pt"
SANS_FAMILY = "Inter"

# Segment timeline (sums to 60.0s exact)
SEGMENTS = [
    ("intro",      0.0,  4.5),   # dark particle cold open + Automa mark
    ("act1",       4.5, 11.0),   # footage 1.85 -> 8.35 (6.5s)
    ("problem",   11.0, 15.0),   # slate intertitle: need rails they can't break
    ("act2",      15.0, 23.0),   # footage 8.35 -> 16.35 (8.0s)
    ("prompt",    23.0, 29.0),   # paper + particle hero live command box
    ("act3",      29.0, 38.0),   # footage 16.35 -> 25.35 (9.0s)
    ("flow",      38.0, 46.0),   # slate 3-step flow: Connect / Enable / Transact
    ("act4",      46.0, 51.5),   # footage 22.05 -> 27.55 (5.5s, strictly before AE logo!)
    ("outro",     51.5, 60.0),   # warm paper + particle horizon finale + CTA
]

# Pre-generate deterministic stippled particle wave dots
rng = random.Random(2026)
WAVE_DOTS = []
for i in range(720):
    u = rng.random()
    spread = rng.random() ** 1.4
    if u < 0.28:
        c = TEAL
    elif u < 0.48:
        c = AMBER
    elif u < 0.74:
        c = PLUM
    else:
        c = INDIGO
    WAVE_DOTS.append((u, spread, 1.3 + rng.random() * 2.8, 0.28 + rng.random() * 0.62, c, rng.random() * math.tau, i % 11 == 0))


# ---------------------------------------------------------------------------
# Easing & drawing helpers
# ---------------------------------------------------------------------------
def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def seg(t, t0, t1):
    return clamp((t - t0) / max(1e-6, t1 - t0))


def ease_out(t):
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in_out(t):
    t = clamp(t)
    return 3 * t * t - 2 * t * t * t


def ease_back(t, s=1.35):
    t = clamp(t)
    if t <= 0:
        return 0.0
    if t >= 1:
        return 1.0
    t -= 1.0
    return t * t * ((s + 1) * t + s) + 1.0


def load_png(path):
    return cairo.ImageSurface.create_from_png(path)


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
    size=36,
    weight=Pango.Weight.NORMAL,
    italic=False,
    color=INK,
    alpha=1.0,
    align="left",
    valign="top",
    letter_spacing=0.0,
    max_width=None,
):
    if alpha <= 0.005:
        return 0, 0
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
    layout.set_text(text, -1)
    _, log = layout.get_pixel_extents()
    tw, th = log.width, log.height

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


def draw_particle_wave(ctx, t, base_y=H * 0.72, spread_h=H * 0.30, drift_amp=1.0, alpha_mult=1.0):
    for u, spread, rad, alpha, col, phase, is_drift in WAVE_DOTS:
        px = u * W
        ridge = (
            math.sin(u * math.pi * 2.1 + t * 0.55) * 44
            + math.cos(u * math.pi * 3.8 - t * 0.38 + 0.7) * 24
            + math.sin(u * math.pi * 1.1 - 0.4) * 32
        )
        if is_drift:
            cycle = (spread + t * 0.08 * drift_amp) % 1.0
            py = base_y + ridge - cycle * 320
            a = alpha * alpha_mult * math.sin(cycle * math.pi)
        else:
            py = base_y + ridge + spread * spread_h - 40 + math.sin(t * 1.4 + phase) * 5
            a = alpha * alpha_mult * (0.76 + 0.24 * math.sin(t * 2.0 + phase))
        if py < -10 or py > H + 10 or a <= 0.01:
            continue
        ctx.new_path()
        ctx.arc(px, py, rad, 0, math.tau)
        ctx.set_source_rgba(col[0], col[1], col[2], a)
        ctx.fill()


# ---------------------------------------------------------------------------
# Extract graded, logo-free footage clips & extend audio cleanly to 60s
# ---------------------------------------------------------------------------
def prepare_media():
    os.makedirs(TMP_DIR, exist_ok=True)
    # Extend the uploaded video's real stereo soundtrack seamlessly to 60.0s
    # using clean middle section loops with crossfades and gentle fade in/out.
    print("Building 60s soundtrack from uploaded film audio...")
    af = (
        "[0:a]atrim=start=0.0:end=27.5,asetpts=PTS-STARTPTS[a1];"
        "[0:a]atrim=start=7.0:end=27.5,asetpts=PTS-STARTPTS[a2];"
        "[0:a]atrim=start=7.0:end=25.0,asetpts=PTS-STARTPTS[a3];"
        "[a1][a2]acrossfade=d=1.8:c1=tri:c2=tri[m1];"
        "[m1][a3]acrossfade=d=2.2:c1=tri:c2=tri[full];"
        "[full]atrim=0:60.0,asetpts=PTS-STARTPTS,"
        "afade=t=in:st=0:d=1.2,afade=t=out:st=57.8:d=2.2,"
        "loudnorm=I=-15:TP=-1.5:LRA=9[out]"
    )
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-i", SRC_VIDEO,
        "-filter_complex", af,
        "-map", "[out]", "-ar", "44100", "-ac", "2",
        TMP_AUDIO,
    ], check=True)


def open_clip_stream(name):
    start, dur = CLIPS[name]
    cmd = [
        "ffmpeg", "-v", "error",
        "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", SRC_VIDEO,
        "-vf", GRADE_VF,
        "-f", "rawvideo", "-pix_fmt", "bgra", "-",
    ]
    return subprocess.Popen(cmd, stdout=subprocess.PIPE)


# ---------------------------------------------------------------------------
# Cinematic overlays & motion graphics scenes
# ---------------------------------------------------------------------------
def draw_film_scrim_and_caption(ctx, local_t, clip_dur, items):
    """Subtle bottom vignette + clean Newsreader/Inter editorial captions."""
    scrim = cairo.LinearGradient(0, H * 0.58, 0, H)
    scrim.add_color_stop_rgba(0.0, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 0.0)
    scrim.add_color_stop_rgba(0.65, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 0.42)
    scrim.add_color_stop_rgba(1.0, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 0.68)
    ctx.set_source(scrim)
    ctx.rectangle(0, H * 0.58, W, H * 0.42)
    ctx.fill()

    # Subtle top-left chapter watermark
    draw_text(
        ctx,
        "AUTOMA",
        74,
        58,
        size=15,
        weight=Pango.Weight.SEMIBOLD,
        color=PAPER,
        alpha=0.68,
        letter_spacing=3.4,
    )
    draw_text(
        ctx,
        "THE AGENTIC ECONOMY",
        W - 74,
        58,
        size=13,
        weight=Pango.Weight.MEDIUM,
        color=PAPER,
        alpha=0.52,
        align="right",
        letter_spacing=2.6,
    )

    for start, end, line1, line2 in items:
        if local_t < start or local_t > end:
            continue
        fin = ease_out(seg(local_t, start, start + 0.55))
        fout = 1.0 - ease_out(seg(local_t, end - 0.45, end))
        alpha = fin * fout
        dy = (1.0 - fin) * 20

        y_base = H - 185 + dy
        draw_text(
            ctx,
            line1,
            W / 2,
            y_base,
            family=SERIF_FAMILY,
            size=68,
            color=PAPER,
            alpha=alpha,
            align="center",
            valign="bottom",
            letter_spacing=-1.4,
        )
        draw_text(
            ctx,
            line2,
            W / 2,
            y_base + 76,
            family=SERIF_FAMILY,
            size=68,
            italic=True,
            color=PAPER,
            alpha=alpha * 0.96,
            align="center",
            valign="bottom",
            letter_spacing=-1.2,
        )

    # Gentle crossfade edges on each act
    fade_in = ease_out(seg(local_t, 0.0, 0.45))
    fade_out = 1.0 - ease_out(seg(local_t, clip_dur - 0.45, clip_dur))
    edge = fade_in * fade_out
    if edge < 0.999:
        ctx.set_source_rgba(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0 - edge)
        ctx.rectangle(0, 0, W, H)
        ctx.fill()


def scene_intro(ctx, t, light_mark):
    # Rich obsidian radial slate + rising stippled particles
    bg = cairo.RadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, 1180)
    bg.add_color_stop_rgba(0.0, 0.165, 0.200, 0.208, 1.0)
    bg.add_color_stop_rgba(0.6, SLATE[0], SLATE[1], SLATE[2], 1.0)
    bg.add_color_stop_rgba(1.0, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0)
    ctx.set_source(bg)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    draw_particle_wave(ctx, t, base_y=H * 0.74, spread_h=H * 0.28, alpha_mult=ease_out(seg(t, 0.0, 1.3)))

    p = ease_out(seg(t, 0.35, 1.3))
    out = 1.0 - ease_out(seg(t, 3.85, 4.48))
    a = p * out
    sc = 0.94 + 0.06 * p

    ctx.save()
    ctx.translate(W / 2, H * 0.44)
    ctx.scale(sc, sc)
    draw_surface_fit(ctx, light_mark, -52, -138, 104, 104, alpha=a)
    draw_text(ctx, "Automa", 0, 22, family=SERIF_FAMILY, size=112, color=PAPER, alpha=a, align="center", valign="center", letter_spacing=-2.6)
    draw_text(
        ctx,
        "FINANCIAL INFRASTRUCTURE FOR THE AGENTIC ECONOMY",
        0,
        104,
        size=18,
        weight=Pango.Weight.MEDIUM,
        color=(0.74, 0.78, 0.79),
        alpha=a * ease_out(seg(t, 0.85, 1.65)),
        align="center",
        valign="center",
        letter_spacing=3.4,
    )
    ctx.restore()


def scene_problem(ctx, lt, dur):
    bg = cairo.RadialGradient(W * 0.5, H * 0.45, 50, W * 0.5, H * 0.5, 1180)
    bg.add_color_stop_rgba(0.0, 0.16, 0.195, 0.20, 1.0)
    bg.add_color_stop_rgba(1.0, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0)
    ctx.set_source(bg)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    draw_particle_wave(ctx, lt + 5.0, base_y=H * 0.82, spread_h=H * 0.22, alpha_mult=0.65)

    p = ease_out(seg(lt, 0.15, 0.85))
    out = 1.0 - ease_out(seg(lt, dur - 0.5, dur))
    a = p * out
    dy = (1.0 - p) * 24

    draw_text(ctx, "THE SHIFT", W / 2, H * 0.34 + dy, size=17, weight=Pango.Weight.SEMIBOLD, color=TEAL, alpha=a, align="center", valign="center", letter_spacing=3.6)
    draw_text(ctx, "Autonomous agents", W / 2, H * 0.44 + dy, family=SERIF_FAMILY, size=92, color=PAPER, alpha=a, align="center", valign="center", letter_spacing=-2.0)
    draw_text(ctx, "need rails they can’t break.", W / 2, H * 0.54 + dy, family=SERIF_FAMILY, size=92, italic=True, color=PAPER, alpha=a, align="center", valign="center", letter_spacing=-1.8)

    # Drawn hairline + 3 constraints
    lp = ease_out(seg(lt, 0.55, 1.35))
    lw = 760 * lp
    ctx.set_source_rgba(1, 1, 1, 0.14 * out)
    ctx.rectangle(W / 2 - lw / 2, H * 0.655, lw, 1.5)
    ctx.fill()

    pa = ease_out(seg(lt, 0.85, 1.45)) * out
    labels = ["NO UNRESTRICTED KEYS", "NO BLIND SPEND", "NO SILENT FAILURES"]
    for i, lbl in enumerate(labels):
        lx = W / 2 + (i - 1) * 320
        draw_text(ctx, lbl, lx, H * 0.70, size=16, weight=Pango.Weight.MEDIUM, color=(0.72, 0.76, 0.77), alpha=pa, align="center", valign="center", letter_spacing=2.1)


def scene_prompt_showcase(ctx, lt, dur, horizon_surf):
    # Warm editorial paper canvas + real hero stippled particle horizon gently gliding
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    pan_x = -60 + math.sin(lt * 0.45) * 42
    draw_surface_fit(ctx, horizon_surf, pan_x, H - 720, 2040, 1147, alpha=0.92)
    tf = cairo.LinearGradient(0, H - 760, 0, H - 460)
    tf.add_color_stop_rgba(0.0, PAPER[0], PAPER[1], PAPER[2], 1.0)
    tf.add_color_stop_rgba(1.0, PAPER[0], PAPER[1], PAPER[2], 0.0)
    ctx.set_source(tf)
    ctx.rectangle(0, H - 760, W, 320)
    ctx.fill()

    fade_in = ease_out(seg(lt, 0.0, 0.45))
    fade_out = 1.0 - ease_out(seg(lt, dur - 0.5, dur))
    a = fade_in * fade_out

    # Centered editorial intro above command card
    draw_text(ctx, "Turn intent into", W / 2, 198, family=SERIF_FAMILY, size=72, color=INK, alpha=a, align="center", valign="center", letter_spacing=-1.8)
    draw_text(ctx, "policy-controlled settlement.", W / 2, 272, family=SERIF_FAMILY, size=72, italic=True, color=INK, alpha=a, align="center", valign="center", letter_spacing=-1.6)

    # Signature landing-page floating dark slate command box
    cw, ch = 1040, 340
    cx, cy = W / 2 - cw / 2, 370 + (1.0 - ease_out(seg(lt, 0.1, 0.8))) * 28
    pop = ease_back(seg(lt, 0.15, 0.85), s=1.15)
    ctx.save()
    ctx.translate(W / 2, cy + ch / 2)
    ctx.scale(0.95 + 0.05 * pop, 0.95 + 0.05 * pop)

    # Soft layered editorial shadow
    for spread, off_y, sa in [(18, 22, 0.07), (8, 12, 0.10), (2, 4, 0.12)]:
        rrect(ctx, -cw / 2 - spread, -ch / 2 + off_y, cw + spread * 2, ch + spread * 0.6, 28 + spread * 0.4)
        ctx.set_source_rgba(0.08, 0.11, 0.12, sa * a)
        ctx.fill()

    # Card fill
    rrect(ctx, -cw / 2, -ch / 2, cw, ch, 24)
    cg = cairo.LinearGradient(0, -ch / 2, 0, ch / 2)
    cg.add_color_stop_rgba(0.0, 0.145, 0.176, 0.180, a)
    cg.add_color_stop_rgba(1.0, 0.110, 0.137, 0.141, a)
    ctx.set_source(cg)
    ctx.fill()
    ctx.set_source_rgba(1, 1, 1, 0.10 * a)
    ctx.set_line_width(1.5)
    ctx.stroke()

    # Typewriter query
    prompt = "Allow my agent to pay OpenRouter up to 5 NEAR a week"
    n = int(clamp((lt - 0.6) / 1.9) * (len(prompt) + 0.99))
    shown = prompt[:n]
    tw, _ = draw_text(ctx, shown, -cw / 2 + 48, -ch / 2 + 64, size=31, color=PAPER, alpha=a, valign="center")
    if lt < 3.6 and math.sin(lt * 10.0) > 0:
        ctx.set_source_rgba(PLUM[0], PLUM[1], PLUM[2], 0.95 * a)
        ctx.rectangle(-cw / 2 + 54 + tw, -ch / 2 + 44, 3, 40)
        ctx.fill()

    # Policy check response box sliding in at lt=2.65
    resp_p = ease_out(seg(lt, 2.65, 3.25))
    if resp_p > 0.01:
        rrect(ctx, -cw / 2 + 48, -ch / 2 + 128, cw - 96, 108, 16)
        ctx.set_source_rgba(1, 1, 1, 0.05 * resp_p * a)
        ctx.fill()
        ctx.set_source_rgba(1, 1, 1, 0.12 * resp_p * a)
        ctx.set_line_width(1.2)
        ctx.stroke()

        draw_text(ctx, "POLICY ENGINE · AUTHORIZED", -cw / 2 + 76, -ch / 2 + 158, size=14, weight=Pango.Weight.SEMIBOLD, color=TEAL, alpha=resp_p * a, valign="center", letter_spacing=1.6)
        draw_text(ctx, "Allowlist verified  ·  Weekly budget 37.50 remaining  ·  Scoped key active", -cw / 2 + 76, -ch / 2 + 198, size=22, color=(0.86, 0.89, 0.89), alpha=resp_p * a, valign="center")

    # Bottom toolbar chips + white submit square
    chips = [("See Payment Flow", TEAL), ("Ask Docs", INDIGO), ("NEAR", PLUM)]
    chip_x = -cw / 2 + 48
    for lbl, col in chips:
        rrect(ctx, chip_x, ch / 2 - 68, 200 if len(lbl) > 10 else 128, 36, 18)
        ctx.set_source_rgba(1, 1, 1, 0.06 * a)
        ctx.fill()
        ctx.new_path()
        ctx.arc(chip_x + 18, ch / 2 - 50, 4.5, 0, math.tau)
        ctx.set_source_rgba(col[0], col[1], col[2], a)
        ctx.fill()
        draw_text(ctx, lbl, chip_x + 32, ch / 2 - 50, size=15, weight=Pango.Weight.MEDIUM, color=(0.80, 0.84, 0.85), alpha=a, valign="center")
        chip_x += (216 if len(lbl) > 10 else 144)

    rrect(ctx, cw / 2 - 96, ch / 2 - 74, 48, 48, 12)
    ctx.set_source_rgba(WHITE[0], WHITE[1], WHITE[2], a)
    ctx.fill()
    draw_text(ctx, "↑", cw / 2 - 72, ch / 2 - 50, size=26, weight=Pango.Weight.BOLD, color=INK, alpha=a, align="center", valign="center")

    ctx.restore()


def scene_flow(ctx, lt, dur):
    bg = cairo.RadialGradient(W * 0.5, H * 0.45, 50, W * 0.5, H * 0.5, 1180)
    bg.add_color_stop_rgba(0.0, 0.16, 0.195, 0.20, 1.0)
    bg.add_color_stop_rgba(1.0, SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0)
    ctx.set_source(bg)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    draw_particle_wave(ctx, lt + 20.0, base_y=H * 0.84, spread_h=H * 0.20, alpha_mult=0.55)

    out = 1.0 - ease_out(seg(lt, dur - 0.5, dur))
    hp = ease_out(seg(lt, 0.1, 0.75)) * out
    draw_text(ctx, "HOW IT WORKS", W / 2, 224, size=16, weight=Pango.Weight.SEMIBOLD, color=TEAL, alpha=hp, align="center", valign="center", letter_spacing=3.4)
    draw_text(ctx, "From agent intent to settled action.", W / 2, 304, family=SERIF_FAMILY, size=76, color=PAPER, alpha=hp, align="center", valign="center", letter_spacing=-1.8)

    # Drawn horizontal signal rail
    rail_x, rail_w, rail_y = 180, W - 360, 440
    rp = ease_out(seg(lt, 0.45, 2.2))
    ctx.set_source_rgba(1, 1, 1, 0.10 * out)
    ctx.rectangle(rail_x, rail_y, rail_w, 2)
    ctx.fill()
    grad = cairo.LinearGradient(rail_x, 0, rail_x + rail_w, 0)
    grad.add_color_stop_rgba(0.0, TEAL[0], TEAL[1], TEAL[2], out)
    grad.add_color_stop_rgba(0.5, INDIGO[0], INDIGO[1], INDIGO[2], out)
    grad.add_color_stop_rgba(1.0, PLUM[0], PLUM[1], PLUM[2], out)
    ctx.set_source(grad)
    ctx.rectangle(rail_x, rail_y, rail_w * rp, 3)
    ctx.fill()

    steps = [
        ("01", "Connect", "Bring agents in", "Integrate agent apps with lightweight SDK hooks and scoped keys.", TEAL),
        ("02", "Enable", "Define the rules", "Attach budgets, recipient allowlists, and approval logic upfront.", INDIGO),
        ("03", "Transact", "Settle on-chain", "Execute verifiable payments on NEAR with sub-second finality.", PLUM),
    ]
    for i, (num, tag, title, desc, col) in enumerate(steps):
        sp = ease_out(seg(lt, 0.6 + i * 0.65, 1.35 + i * 0.65)) * out
        sx = rail_x + i * 545
        sy = 510 + (1.0 - ease_out(seg(lt, 0.6 + i * 0.65, 1.35 + i * 0.65))) * 28

        # Dot on rail
        ctx.new_path()
        ctx.arc(sx + 10, rail_y + 1, 7, 0, math.tau)
        ctx.set_source_rgba(col[0], col[1], col[2], sp)
        ctx.fill()

        if i > 0:
            ctx.set_source_rgba(1, 1, 1, 0.09 * out)
            ctx.rectangle(sx - 44, sy + 10, 1.2, 230)
            ctx.fill()

        draw_text(ctx, f"{num} — {tag.upper()}", sx, sy + 20, size=15, weight=Pango.Weight.SEMIBOLD, color=col, alpha=sp, letter_spacing=2.0)
        draw_text(ctx, title, sx, sy + 88, family=SERIF_FAMILY, size=50, color=PAPER, alpha=sp, letter_spacing=-1.0)
        draw_text(ctx, desc, sx, sy + 158, size=23, color=(0.72, 0.76, 0.77), alpha=sp, max_width=460)


def scene_outro(ctx, lt, dur, dark_mark, horizon_surf):
    # Warm editorial paper rising into the iconic real particle horizon wave
    ctx.set_source_rgba(PAPER[0], PAPER[1], PAPER[2], 1.0)
    ctx.rectangle(0, 0, W, H)
    ctx.fill()

    pan_x = -60 + math.sin(lt * 0.35) * 38
    draw_surface_fit(ctx, horizon_surf, pan_x, H - 780, 2040, 1147, alpha=0.98)

    # Seamless paper feather above the particle wave
    top_f = cairo.LinearGradient(0, H - 800, 0, H - 460)
    top_f.add_color_stop_rgba(0.0, PAPER[0], PAPER[1], PAPER[2], 1.0)
    top_f.add_color_stop_rgba(1.0, PAPER[0], PAPER[1], PAPER[2], 0.0)
    ctx.set_source(top_f)
    ctx.rectangle(0, H - 800, W, 360)
    ctx.fill()

    # Subtle bottom slate anchor
    bg_fade = cairo.LinearGradient(0, H - 180, 0, H)
    bg_fade.add_color_stop_rgba(0.0, SLATE[0], SLATE[1], SLATE[2], 0.0)
    bg_fade.add_color_stop_rgba(1.0, SLATE[0], SLATE[1], SLATE[2], 0.92)
    ctx.set_source(bg_fade)
    ctx.rectangle(0, H - 180, W, 180)
    ctx.fill()

    p = ease_out(seg(lt, 0.3, 1.15))
    dy = (1.0 - p) * 26

    # Optically centered brand row: Automa | • BUILT ON NEAR
    ctx.save()
    ctx.translate(W / 2 - 18, 224 + dy)
    draw_surface_fit(ctx, dark_mark, -162, -21, 34, 34, alpha=p)
    draw_text(ctx, "Automa", -114, -4, size=26, weight=Pango.Weight.SEMIBOLD, color=INK, alpha=p, valign="center", letter_spacing=-0.5)
    ctx.set_source_rgba(INK[0], INK[1], INK[2], 0.22 * p)
    ctx.rectangle(-2, -16, 1.5, 24)
    ctx.fill()
    ctx.new_path()
    ctx.arc(22, -4, 4.5, 0, math.tau)
    ctx.set_source_rgba(TEAL[0], TEAL[1], TEAL[2], p)
    ctx.fill()
    draw_text(ctx, "BUILT ON NEAR", 38, -4, size=16, weight=Pango.Weight.MEDIUM, color=INK_MUTED, alpha=p, valign="center", letter_spacing=2.0)
    ctx.restore()

    # Main Newsreader display headline
    draw_text(ctx, "Give AI Agents the", W / 2, 362 + dy, family=SERIF_FAMILY, size=112, color=INK, alpha=p, align="center", valign="center", letter_spacing=-2.6)
    draw_text(ctx, "Power to Transact.", W / 2, 478 + dy, family=SERIF_FAMILY, size=112, italic=True, color=INK, alpha=p, align="center", valign="center", letter_spacing=-2.4)

    # Subtitle
    pa = ease_out(seg(lt, 0.9, 1.6))
    draw_text(
        ctx,
        "Programmable, policy-controlled financial infrastructure for the agentic economy.",
        W / 2,
        578,
        size=25,
        color=INK_MUTED,
        alpha=pa,
        align="center",
        valign="center",
    )

    # Quiet domain lockup over bottom slate band
    ba = ease_out(seg(lt, 1.4, 2.2))
    draw_text(ctx, "AUTOMA.XYZ", W / 2, H - 72, size=18, weight=Pango.Weight.MEDIUM, color=PAPER, alpha=0.88 * ba, align="center", valign="center", letter_spacing=4.2)

    # Final gentle fade to obsidian at the very end
    end_fade = ease_out(seg(lt, dur - 1.15, dur))
    if end_fade > 0.005:
        ctx.set_source_rgba(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], end_fade)
        ctx.rectangle(0, 0, W, H)
        ctx.fill()


# ---------------------------------------------------------------------------
# Main render loop
# ---------------------------------------------------------------------------
def main():
    os.makedirs(TMP_DIR, exist_ok=True)
    dark_mark = load_png(os.path.join(PUBLIC, "automa-mark-dark.png"))
    light_mark = load_png(os.path.join(PUBLIC, "automa-mark-light.png"))
    horizon_surf = load_png("/home/Argha/.gemini/antigravity-cli/brain/2e8e6bef-e9b4-4c9a-a8f1-bd6e4bcd910f/scratch/horizon-2040.png")

    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surface)

    if len(sys.argv) >= 3 and sys.argv[1] == "--preview":
        t = float(sys.argv[2])
        out_png = sys.argv[3] if len(sys.argv) >= 4 else f"/tmp/automa-60s-{t:.1f}.png"
        if t < 4.5:
            scene_intro(ctx, t, light_mark)
        elif t < 15.0:
            scene_problem(ctx, max(0.0, t - 11.0), 4.0)
        elif t < 29.0:
            scene_prompt_showcase(ctx, max(0.0, t - 23.0), 6.0, horizon_surf)
        elif t < 46.0:
            scene_flow(ctx, max(0.0, t - 38.0), 8.0)
        else:
            scene_outro(ctx, max(0.0, t - 51.5), 8.5, dark_mark, horizon_surf)
        surface.write_to_png(out_png)
        print("Wrote preview:", out_png)
        return

    prepare_media()

    # Live ffmpeg pipe per footage segment (zero temp rawvideo disk usage!)
    frame_bytes = W * H * 4
    active_clip = {"name": None, "proc": None}

    def close_clip():
        if active_clip["proc"] is not None:
            p = active_clip["proc"]
            if p.stdout:
                p.stdout.close()
            p.wait()
            active_clip["proc"] = None
            active_clip["name"] = None

    def load_video_frame(name):
        if active_clip["name"] != name:
            close_clip()
            active_clip["name"] = name
            active_clip["proc"] = open_clip_stream(name)
        p = active_clip["proc"]
        assert p is not None and p.stdout is not None
        chunks = []
        rem = frame_bytes
        while rem > 0:
            part = p.stdout.read(rem)
            if not part:
                break
            chunks.append(part)
            rem -= len(part)
        if rem > 0:
            return None
        buf = b"".join(chunks)
        return cairo.ImageSurface.create_for_data(bytearray(buf), cairo.FORMAT_ARGB32, W, H, W * 4)

    captions = {
        "act1": [
            (0.4, 3.3, "Software used to wait.", "Now it moves on its own."),
            (3.6, 6.2, "Agents are ready to act.", "The rails weren’t."),
        ],
        "act2": [
            (0.4, 4.0, "Bounded autonomy.", "Rules set by humans."),
            (4.3, 7.6, "Every request checked", "before a single unit moves."),
        ],
        "act3": [
            (0.5, 4.3, "Under the hood.", "Built on NEAR Protocol."),
            (4.7, 8.5, "Sub-second finality.", "Predictable micro-fees."),
        ],
        "act4": [
            (0.5, 5.1, "Safe. Observable.", "Always revocable."),
        ],
    }

    print(f"Rendering {TOTAL_FRAMES} frames ({W}x{H} @ {FPS}fps, 60.0s) -> {OUT_MP4}")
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

    seg_lookup = []
    for name, s, e in SEGMENTS:
        seg_lookup.append((name, s, e))

    last_vid = {}
    for f_idx in range(TOTAL_FRAMES):
        t = f_idx / FPS
        active_seg = seg_lookup[-1]
        for s_item in seg_lookup:
            if s_item[1] <= t < s_item[2]:
                active_seg = s_item
                break
        name, t0, t1 = active_seg
        lt = t - t0
        dur = t1 - t0

        if name == "intro":
            scene_intro(ctx, t, light_mark)
        elif name == "problem":
            scene_problem(ctx, lt, dur)
        elif name == "prompt":
            scene_prompt_showcase(ctx, lt, dur, horizon_surf)
        elif name == "flow":
            scene_flow(ctx, lt, dur)
        elif name == "outro":
            scene_outro(ctx, lt, dur, dark_mark, horizon_surf)
        else:
            vf = load_video_frame(name)
            if vf is not None:
                last_vid[name] = vf
            else:
                vf = last_vid.get(name)
            if vf is not None:
                ctx.set_source_surface(vf, 0, 0)
                ctx.paint()
            else:
                ctx.set_source_rgba(SLATE_DARK[0], SLATE_DARK[1], SLATE_DARK[2], 1.0)
                ctx.rectangle(0, 0, W, H)
                ctx.fill()
            draw_film_scrim_and_caption(ctx, lt, dur, captions[name])

        proc.stdin.write(surface.get_data())
        if (f_idx + 1) % 120 == 0:
            print(f"  {f_idx + 1}/{TOTAL_FRAMES} frames ({t:.1f}s)")

    close_clip()
    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed with exit code {rc}")
    print("Done:", OUT_MP4, f"({os.path.getsize(OUT_MP4) / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
