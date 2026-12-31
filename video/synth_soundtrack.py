"""
Generates an original, uplifting 30.00s (120 BPM) electronic-cinematic startup
launch soundtrack synced precisely to Automa's 30s Beta Launch Film cuts:
  0.00 - 5.60s  : Warm filtered analog intro pad + airy riser
  5.60 - 8.40s  : Tension build + sub swell + filter sweep
  8.40 - 13.80s : Clean impact hit + crystalline Automa reveal (Am9 -> Fmaj9 -> Cmaj9)
  13.80 - 21.40s: Full 120 BPM startup groove (punchy kick, crisp clap, 16th glassy arp, rolling bass)
  21.40 - 26.20s: Lush alabaster breakdown (minimal pulse, sparkling bell plucks)
  26.20 - 30.00s: Grand finale Cmaj9 chord boom + shimmer tail into crisp silence

Output: mastered 48kHz stereo WAV via ffmpeg (reverb, air EQ, glue compression, -14 LUFS).
"""

import array
import math
import os
import random
import subprocess
import wave

SR = 48000
DUR = 30.0
N = int(SR * DUR)

SCRATCH = "/home/Argha/.gemini/antigravity-cli/brain/43865961-90e9-4156-a754-08e13eaa636b/scratch/beta-30s"
RAW_WAV = os.path.join(SCRATCH, "soundtrack_v2_raw.wav")
OUT_WAV = os.path.join(SCRATCH, "soundtrack_v2.wav")

# Frequencies (A minor / C major uplifting startup palette)
NOTES = {
    "F2": 87.31, "G2": 98.00, "A2": 110.00, "C3": 130.81, "D3": 146.83, "E3": 164.81,
    "F3": 174.61, "G3": 196.00, "A3": 220.00, "B3": 246.94,
    "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00, "B4": 493.88,
    "C5": 523.25, "D5": 587.33, "E5": 659.25, "G5": 783.99, "A5": 880.00, "B5": 987.77,
    "C6": 1046.50, "E6": 1318.51,
}

# Chord timeline (start_s, end_s, pad_notes, bass_note)
CHORDS = [
    (0.0,  2.8,  ["F3", "A3", "C4", "E4"], "F2"),
    (2.8,  5.6,  ["D3", "F3", "A3", "C4"], "D3"),
    (5.6,  8.4,  ["A2", "C3", "E3", "B3"], "A2"),
    (8.4,  11.1, ["F3", "A3", "C4", "E4", "G4"], "F2"),
    (11.1, 13.8, ["C3", "E3", "G3", "B3", "D4"], "C3"),
    (13.8, 15.8, ["A2", "E3", "G3", "B3", "C4"], "A2"),
    (15.8, 17.8, ["F2", "C3", "E3", "G3", "A3"], "F2"),
    (17.8, 19.6, ["C3", "G3", "B3", "D4", "E4"], "C3"),
    (19.6, 21.4, ["G2", "D3", "G3", "B3", "E4"], "G2"),
    (21.4, 23.8, ["F3", "A3", "C4", "E4"], "F2"),
    (23.8, 26.2, ["A3", "C4", "E4", "G4", "B4"], "A2"),
    (26.2, 30.0, ["C3", "G3", "B3", "D4", "E4", "G4", "B4"], "C3"),
]

# Arp note patterns per chord (16th notes @ 120 BPM = 0.125s)
ARP_NOTES = [
    ["C5", "E5", "G5", "B5", "E5", "G5", "B5", "C6"],
    ["A4", "C5", "E5", "G5", "C5", "E5", "G5", "A5"],
    ["G4", "B4", "D5", "E5", "B4", "D5", "E5", "G5"],
    ["B4", "D5", "E5", "G5", "D5", "E5", "G5", "B5"],
]

def clamp(x, lo=-1.0, hi=1.0):
    return lo if x < lo else hi if x > hi else x

def smooth_env(t, s, e, atk=0.25, rel=0.35):
    if t < s or t > e:
        return 0.0
    a = min(1.0, (t - s) / max(1e-5, atk))
    r = min(1.0, (e - t) / max(1e-5, rel))
    return a * r

def soft_saw(phase):
    # Band-limited warm analog saw approximation (5 harmonics)
    return (
        math.sin(phase)
        + 0.45 * math.sin(2 * phase)
        + 0.25 * math.sin(3 * phase)
        + 0.14 * math.sin(4 * phase)
        + 0.08 * math.sin(5 * phase)
    ) * 0.58

def sidechain_duck(t, start, end):
    if t < start or t >= end:
        return 1.0
    beat_phase = ((t - start) % 0.5) / 0.5  # 120 BPM kick every 0.5s
    return 0.28 + 0.72 * min(1.0, beat_phase * 2.4) ** 0.75

def main():
    os.makedirs(SCRATCH, exist_ok=True)
    left = [0.0] * N
    right = [0.0] * N
    rng = random.Random(2026)

    tau = math.tau

    # 1. Warm lush stereo supersaw pads + deep sub-bass
    for idx, (cs, ce, notes, bass) in enumerate(CHORDS):
        i0 = max(0, int(cs * SR))
        i1 = min(N, int(ce * SR))
        bass_f = NOTES[bass]
        is_finale = idx == len(CHORDS) - 1
        rel = 2.4 if is_finale else 0.55
        atk = 0.08 if idx in (3, 5, 11) else 0.35

        # Detuned stereo voices per chord tone
        freqs = [NOTES[n] for n in notes]
        for i in range(i0, i1):
            t = i / SR
            env = smooth_env(t, cs, ce, atk=atk, rel=rel)
            if env <= 0.0:
                continue

            # Gentle loudness arc across film
            if t < 5.6:
                gain = 0.22 + 0.10 * (t / 5.6)
            elif t < 8.4:
                gain = 0.30 + 0.12 * ((t - 5.6) / 2.8)
            elif t < 13.8:
                gain = 0.36
            elif t < 21.4:
                gain = 0.34 * sidechain_duck(t, 13.8, 21.4)
            elif t < 26.2:
                gain = 0.28
            else:
                gain = 0.44 * max(0.0, 1.0 - max(0.0, (t - 27.2) / 2.8) ** 1.3)

            pl = 0.0
            pr = 0.0
            for j, f in enumerate(freqs):
                det = 0.0032 * ((j % 3) - 1)
                p1 = tau * f * (1.0 - det) * t + j * 0.7
                p2 = tau * f * (1.0 + det) * t + j * 1.1
                pl += soft_saw(p1) * 0.5 + math.sin(p1) * 0.5
                pr += soft_saw(p2) * 0.5 + math.sin(p2) * 0.5
            norm = 1.0 / max(1, len(freqs))
            left[i] += pl * norm * env * gain
            right[i] += pr * norm * env * gain

            # Deep sub bass
            sub_gain = 0.26 if t < 13.8 else (0.34 * sidechain_duck(t, 13.8, 21.4) if t < 21.4 else (0.20 if t < 26.2 else 0.36 * max(0.0, 1.0 - max(0.0, (t - 27.0) / 3.0))))
            sub = math.sin(tau * bass_f * t) + 0.18 * math.sin(tau * bass_f * 2.0 * t)
            left[i] += sub * env * sub_gain * 0.75
            right[i] += sub * env * sub_gain * 0.75

    # 2. Punchy kick drum (13.80 -> 21.40 full groove, plus softer pulse 8.4 -> 13.8 & impact hits)
    kick_times = []
    # Soft heartbeat during reveal
    for k in range(10):
        tk = 8.4 + k * 0.5
        if tk < 13.6:
            kick_times.append((tk, 0.38, 95.0))
    # Full energetic 120 BPM groove
    tk = 13.8
    while tk < 21.3:
        kick_times.append((tk, 0.88, 138.0))
        tk += 0.5
    # Subtle minimal pulse during constellation
    for k in range(4):
        kick_times.append((21.4 + k * 1.0, 0.35, 105.0))

    for kt, amp, start_f in kick_times:
        i0 = int(kt * SR)
        dur_k = 0.34
        for offset in range(int(dur_k * SR)):
            i = i0 + offset
            if i >= N:
                break
            lt = offset / SR
            pitch = 42.0 + (start_f - 42.0) * math.exp(-lt * 26.0)
            phase = tau * (42.0 * lt + (start_f - 42.0) * (1.0 - math.exp(-lt * 26.0)) / 26.0)
            env = math.exp(-lt * 9.5) * min(1.0, lt / 0.002)
            click = math.sin(tau * 1800 * lt) * math.exp(-lt * 190.0) * 0.14
            s = (math.sin(phase) * env + click) * amp
            left[i] += s
            right[i] += s

    # 3. Impact sub-drops at major scene cuts (8.40s Automa reveal, 13.80s groove drop, 26.20s finale)
    for dt, amp in [(8.40, 0.72), (13.80, 0.58), (26.20, 0.82)]:
        i0 = int(dt * SR)
        dur_d = 1.65
        for offset in range(int(dur_d * SR)):
            i = i0 + offset
            if i >= N:
                break
            lt = offset / SR
            f = 34.0 + 78.0 * math.exp(-lt * 5.2)
            env = math.exp(-lt * 2.1) * min(1.0, lt / 0.008)
            s = math.sin(tau * f * lt) * env * amp
            left[i] += s
            right[i] += s

    # 4. Crisp electronic clap / snap (14.30 -> 21.30 on beats 2 & 4)
    ct = 14.3
    while ct < 21.3:
        i0 = int(ct * SR)
        for offset in range(int(0.16 * SR)):
            i = i0 + offset
            if i >= N:
                break
            lt = offset / SR
            env = math.exp(-lt * 34.0) * min(1.0, lt / 0.0015)
            # Layered micro-burst for snappy modern clap texture
            burst = 1.0 + 0.5 * math.exp(-((lt - 0.011) * 260.0) ** 2)
            noise = (rng.random() * 2.0 - 1.0) * env * burst * 0.24
            left[i] += noise * 0.95
            right[i] += noise * 1.05
        ct += 1.0

    # 5. Crisp off-beat hi-hats (13.80 -> 26.00)
    ht = 14.05
    while ht < 25.8:
        i0 = int(ht * SR)
        is_main = ht < 21.4
        amp = 0.11 if is_main else 0.055
        prev = 0.0
        for offset in range(int(0.065 * SR)):
            i = i0 + offset
            if i >= N:
                break
            lt = offset / SR
            raw = rng.random() * 2.0 - 1.0
            hp = raw - prev * 0.88  # quick high-pass shimmer
            prev = raw
            env = math.exp(-lt * 65.0)
            s = hp * env * amp
            pan = 0.65 if int(ht * 4) % 2 == 0 else 0.35
            left[i] += s * (1.0 - pan * 0.5)
            right[i] += s * (0.5 + pan * 0.5)
        ht += 0.25 if is_main else 0.5

    # 6. Sparkling crystalline arpeggio (13.80 -> 26.00, 16th/8th notes)
    at = 13.8
    step = 0
    while at < 26.0:
        is_drop = at < 21.4
        pat_idx = (step // 16) % len(ARP_NOTES)
        note_name = ARP_NOTES[pat_idx][step % 8]
        f = NOTES[note_name]
        i0 = int(at * SR)
        note_dur = 0.28 if is_drop else 0.42
        amp = 0.135 if is_drop else 0.105
        pan = 0.35 + 0.30 * math.sin(step * 0.65)

        for offset in range(int(note_dur * SR)):
            i = i0 + offset
            if i >= N:
                break
            lt = offset / SR
            env = math.exp(-lt * (10.5 if is_drop else 6.8)) * min(1.0, lt / 0.004)
            # Bell-like harmonic pluck
            tone = math.sin(tau * f * lt) + 0.32 * math.sin(tau * f * 2.0 * lt) * math.exp(-lt * 16.0)
            s = tone * env * amp
            left[i] += s * (1.0 - pan)
            right[i] += s * pan

        at += 0.125 if is_drop else 0.25
        step += 1

    # 7. Subtle sparkling chime notes on Automa logo reveal (8.45s) & finale (26.25s)
    for base_t, chord in [
        (8.45, ["C5", "E5", "G5", "B5", "E6"]),
        (26.25, ["C5", "G5", "B5", "E6"]),
    ]:
        for k, nm in enumerate(chord):
            f = NOTES[nm]
            i0 = int((base_t + k * 0.09) * SR)
            for offset in range(int(2.2 * SR)):
                i = i0 + offset
                if i >= N:
                    break
                lt = offset / SR
                env = math.exp(-lt * 2.2) * min(1.0, lt / 0.006)
                s = (math.sin(tau * f * lt) + 0.2 * math.sin(tau * f * 2.0 * lt)) * env * 0.12
                pan = 0.2 + 0.6 * (k / max(1, len(chord) - 1))
                left[i] += s * (1.0 - pan)
                right[i] += s * pan

    # 8. Airy rising noise sweeps leading into 8.4s reveal and 26.2s finale
    for sweep_start, sweep_end, peak in [(6.2, 8.4, 0.11), (24.4, 26.2, 0.09)]:
        i0 = int(sweep_start * SR)
        i1 = int(sweep_end * SR)
        prev = 0.0
        for i in range(i0, min(N, i1)):
            u = (i - i0) / max(1, i1 - i0)
            env = (u ** 2.3) * peak
            raw = rng.random() * 2.0 - 1.0
            lp = prev * (0.94 - 0.55 * u) + raw * (0.06 + 0.55 * u)
            prev = lp
            left[i] += lp * env
            right[i] += lp * env * 0.96

    # Gentle soft-clip limiter + write raw stereo 16-bit WAV
    pcm = array.array("h")
    for i in range(N):
        t = i / SR
        fade_in = min(1.0, t / 0.35)
        fade_out = min(1.0, (DUR - t) / 1.4)
        g = fade_in * fade_out
        l = math.tanh(left[i] * g * 1.15) * 0.90
        r = math.tanh(right[i] * g * 1.15) * 0.90
        pcm.append(int(clamp(l) * 32767))
        pcm.append(int(clamp(r) * 32767))

    with wave.open(RAW_WAV, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    # Studio mastering chain via ffmpeg: lush stereo hall reverb, warm EQ, glue compressor, -14 LUFS
    cmd = [
        "ffmpeg", "-y", "-v", "warning",
        "-i", RAW_WAV,
        "-af",
        "aecho=0.8:0.86:48|84:0.20|0.14,"
        "equalizer=f=90:t=q:w=1.2:g=2.5,"
        "equalizer=f=8500:t=q:w=1.0:g=2.0,"
        "acompressor=threshold=-18dB:ratio=2.8:attack=12:release=140:makeup=2,"
        "alimiter=limit=0.92,"
        "loudnorm=I=-14:TP=-1.0:LRA=9",
        "-ar", str(SR),
        "-ac", "2",
        OUT_WAV,
    ]
    subprocess.run(cmd, check=True)
    print(f"Mastered soundtrack: {OUT_WAV} ({os.path.getsize(OUT_WAV) / 1048576:.2f} MB)")


if __name__ == "__main__":
    main()
