import numpy as np
from PIL import Image, ImageDraw, ImageFont
SR = 44100
rng = np.random.default_rng(7)
POP = "/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf"

# ---------------------------------------------------------------- synthesis helpers
def onepole(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x); acc = 0.0
    # vectorised via lfilter-like recursion in chunks
    from scipy.signal import lfilter
    return lfilter([1 - a], [1, -a], x)

def piano(buf, midi, t0, length, vel):
    f = 440 * 2 ** ((midi - 69) / 12); n = int(length * SR); i = int(t0 * SR)
    if i >= len(buf): return
    n = min(n, len(buf) - i); t = np.arange(n) / SR
    tone = sum(a * np.sin(2 * np.pi * f * h * t) for h, a in ((1, 1.0), (2, 0.35), (3, 0.12), (4, 0.05)))
    env = np.minimum(t / 0.008, 1) * np.exp(-t * (1.3 + f / 1100))
    buf[i:i + n] += vel * tone * env

def pad(buf, midis, t0, length, vel):
    n = int((length + 1.5) * SR); i = int(t0 * SR)
    if i >= len(buf): return
    n = min(n, len(buf) - i); t = np.arange(n) / SR
    env = np.minimum(t / 1.2, 1) * np.clip((length + 1.5 - t) / 1.5, 0, 1)
    s = np.zeros(n)
    for m in midis:
        f = 440 * 2 ** ((m - 69) / 12)
        for det in (-0.0018, 0.0018):
            for h in range(1, 7):
                s += np.sin(2 * np.pi * f * (1 + det) * h * t + h) / h
    buf[i:i + n] += vel * s * env / (len(midis) * 6)

def boom(buf, t0, vel=1.0):
    i = int(t0 * SR); n = min(int(3.0 * SR), len(buf) - i)
    if n <= 0: return
    t = np.arange(n) / SR
    f = 55 * np.exp(-t * 1.5) + 32
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 1.6) + onepole(rng.standard_normal(n), 300) * np.exp(-t * 6) * 0.6
    buf[i:i + n] += vel * s

def riser(buf, t_end, dur=1.6, vel=0.25):
    i = int((t_end - dur) * SR); n = int(dur * SR)
    if i < 0: i, n = 0, int(t_end * SR)
    n = min(n, len(buf) - i); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    lo = onepole(noise, 800); hi = noise - onepole(noise, 2500)
    mix = lo * (1 - t / dur) + hi * (t / dur)
    buf[i:i + n] += vel * mix * (t / dur) ** 2

def reverb(x, secs=2.4, wet=0.5):
    irn = int(SR * secs)
    ir = rng.standard_normal(irn) * np.exp(-np.arange(irn) / SR * 2.6); ir[0] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + irn)))
    w = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]
    w *= np.abs(x).max() / (np.abs(w).max() + 1e-9)
    return x + w * wet

def score(total, key, hit_t, cliff):
    n = int((total + 3) * SR); pianob = np.zeros(n); padb = np.zeros(n)
    beat = 60 / 68
    prog = [(45, [57, 60, 64, 69], [45, 52, 57]), (41, [53, 57, 60, 65], [41, 48, 53]), (48, [55, 60, 64, 67], [48, 55, 60]), (43, [55, 59, 62, 67], [43, 50, 55])]
    melody = [76, 74, 72, 71, 72, 69, 67, 69]
    pat = [0, 1, 2, 3, 2, 1, 2, 1]
    t, ci = 0.0, 0
    while t < total:
        bass, ar, pd = prog[ci % 4]; k = key
        build = min(1.0, max(0.0, (t - total * 0.45) / (total * 0.45)))
        piano(pianob, bass + k, t, 4.0, 0.30)
        for j, p in enumerate(pat):
            piano(pianob, ar[p] + k, t + j * beat / 2, 2.2, (0.10 if j else 0.13) * (1 + 0.4 * build))
        if t > total * 0.35:
            m = melody[ci % len(melody)] + k
            piano(pianob, m, t, 3.0, 0.16 + 0.08 * build)
            piano(pianob, m - 12, t + 2 * beat, 2.5, 0.08 + 0.05 * build)
        pad(padb, [x + k for x in pd] + [pd[-1] + k + 12], t, 4 * beat, 0.10 + 0.32 * build)
        t += 4 * beat; ci += 1
    pianob = onepole(pianob, 4200)
    padb = onepole(padb, 1400 + 1200 * 0.5)
    mus = reverb(pianob, 2.4, 0.55) + reverb(padb, 3.0, 0.4)
    if hit_t:
        riser(mus, hit_t, 1.6, 0.06)
        boom(mus, hit_t, 0.55 if cliff else 0.35)
    fade = int(2.5 * SR); mus[int(total * SR) - fade:int(total * SR)] *= np.linspace(1, 0, fade); mus[int(total * SR):] = 0
    mus[:int(0.4 * SR)] *= np.linspace(0, 1, int(0.4 * SR))
    return mus[:int(total * SR)]

def band_noise(n, lo, hi):
    x = rng.standard_normal(n); return onepole(x, hi) - onepole(x, lo)

# ---------------------------------------------------------------- overlays
fh = ImageFont.truetype(POP, 58); fc = ImageFont.truetype(POP, 40)
def hook_png(text, path):
    ov = Image.new("RGBA", (720, 1280), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    lines = text.split("\n"); lh = 72; top = 120
    d.rounded_rectangle([30, top - 20, 690, top + lh * len(lines) + 20], 26, fill=(12, 12, 16, 235))
    for i, ln in enumerate(lines):
        d.text((360, top + lh * i + lh // 2), ln, font=fh, fill="white", anchor="mm", stroke_width=4, stroke_fill="black")
    ov.save(path)
def cta_png(cliff, path):
    ov = Image.new("RGBA", (720, 1280), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    lines = ["part 2 is on my page", "tap my name to watch"] if cliff else ["follow for more stories", "from this town"]
    y = 900
    d.rounded_rectangle([90, y - 18, 630, y + 2 * 54 + 14], 28, fill=(255, 40, 80, 215))
    for i, ln in enumerate(lines):
        d.text((360, y + 27 + i * 54), ln, font=fc, fill="white", anchor="mm")
    ov.save(path)

