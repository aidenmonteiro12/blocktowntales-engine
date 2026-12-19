"""Make the two finished videos of one story.

    python3 make.py stories/<id>.json            # full render: out/<id>/part1.mp4, part2.mp4
    python3 make.py stories/<id>.json --stills   # quick check: out/<id>/sheet1.png, sheet2.png (one frame per shot)

The story format is described in STORY_GUIDE.md.
"""
import sys, os, json, re, io, base64, subprocess, threading, http.server, functools, copy
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import audiolib as AL

W, H, FPS = 720, 1280, 30
POP = "/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf"
SR_TTS = 24000
VOICES = {"af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
          "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "bf_alice", "bf_emma", "bf_isabella",
          "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis"}
SETS = {"street", "park", "school", "classroom", "hallway", "bedroom", "kitchen", "living", "hospital", "hospital_hall", "cafeteria", "stage", "store", "field", "insert", "town"}


# ------------------------------------------------------------------ validation
def long_mode():
    if "--long" in sys.argv: return True
    try: return bool(json.load(open(f"{HERE}/state.json")).get("monetize", {}).get("active"))
    except Exception: return False

MIN_LONG = 62.0   # seconds per part in monetization mode (TikTok Creator Rewards needs 60s+)

def validate(st):
    errs = []
    lo, hi = (12, 28) if long_mode() else (4, 12)
    for k in ["id", "title", "label", "narrator", "hook1", "hook2", "parts"]:
        if k not in st: errs.append(f"missing '{k}'")
    if errs: return errs
    if not re.fullmatch(r"[a-z0-9_]+", st["id"]): errs.append("id must be lowercase letters, digits, _")
    if not voice_ok(st["narrator"]): errs.append(f"unknown narrator voice {st['narrator']}")
    if len(st["parts"]) != 2: errs.append("need exactly 2 parts")
    for pi, part in enumerate(st["parts"]):
        L = part.get("lines", [])
        if not lo <= len(L) <= hi: errs.append(f"part {pi+1}: {len(L)} lines (want {lo}-{hi}{' in monetization mode' if long_mode() else ''})")
        for li, ln in enumerate(L):
            if not ln.get("text"): errs.append(f"part {pi+1} line {li+1}: no text")
            if ln.get("voice") and not voice_ok(ln["voice"]): errs.append(f"part {pi+1} line {li+1}: unknown voice {ln['voice']}")
            b = ln.get("beat") or {}
            if b.get("set") not in SETS: errs.append(f"part {pi+1} line {li+1}: unknown set {b.get('set')}")
            if len(ln.get("text", "")) > 140: errs.append(f"part {pi+1} line {li+1}: text too long (max 140 chars)")
    return errs


# ------------------------------------------------------------------ narration
_kokoro = None
def tts():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(f"{HERE}/models/kokoro-v1.0.onnx", f"{HERE}/models/voices-v1.0.bin")
    return _kokoro

def voice_of(spec):
    """'af_kore' or a blend like 'af_kore+af_nova' / 'af_kore:0.7+af_nova:0.3' -> (voice, lang)."""
    parts = [p.strip() for p in spec.split("+")]
    names = [p.split(":")[0] for p in parts]
    lang = "en-gb" if names[0][:1] == "b" else "en-us"
    if len(parts) == 1: return names[0], lang
    ws = [float(p.split(":")[1]) if ":" in p else 1.0 for p in parts]; tot = sum(ws)
    style = sum(tts().get_voice_style(n) * (w / tot) for n, w in zip(names, ws))
    return style.astype(np.float32), lang

def voice_ok(spec):
    return all(p.split(":")[0].strip() in VOICES for p in str(spec).split("+"))

AGE_SHIFT = {"child": 2.2, "teen": 0.8, "adult": 0.0, "elder": -1.2}
INDOOR = {"classroom", "hallway", "bedroom", "kitchen", "living", "hospital", "hospital_hall", "cafeteria", "stage", "store"}

def line_mood(beat):
    cast = beat.get("cast") or []
    if not cast: return "neutral"
    c = cast[0]; f = c.get("face", ""); d = c.get("do", "")
    if f in ("sad", "cry", "talksad") or d in ("cry", "sad_walk", "look_down"): return "sad"
    if f in ("laugh", "happycry") or d in ("laugh", "cheer", "jump"): return "happy"
    return "neutral"

def process_line(a, sr, shift, dialogue, beat, work, k):
    """pitch for age, de-ess, small room on dialogue. a: float32 mono at sr."""
    filt = []
    if abs(shift) > 0.01: filt.append(f"rubberband=pitch={2 ** (shift / 12):.5f}:formant={'shifted' if shift > 0 else 'preserved'}")
    filt.append("deesser=i=0.35:m=0.5:f=0.5")
    if dialogue:
        filt.append("aecho=0.85:0.6:23|37:0.16|0.10" if beat.get("set") in INDOOR else "aecho=0.9:0.7:40:0.05")
    src, dst = f"{work}/l{k}.wav", f"{work}/l{k}p.wav"
    sf.write(src, a, sr)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-af", ",".join(filt), "-ar", str(sr), "-ac", "1", dst], check=True)
    out, _ = sf.read(dst, dtype="float32"); return out

def mouth_env(a, sr):
    hop = sr // 30; n = len(a) // hop
    if n == 0: return []
    r = np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, axis=1))
    ref = np.percentile(r, 92) + 1e-6; r = np.convolve(r / ref, [0.25, 0.5, 0.25], "same")
    lv = np.where(r < 0.2, 0, np.where(r < 0.6, 1, 2))
    return [int(x) for x in lv]

def narrate(st, pi, work):
    part = st["parts"][pi]; cliff = pi == 0
    lines = copy.deepcopy(part["lines"])
    if cliff:
        last = copy.deepcopy(lines[-1].get("beat", {})); last["cam"] = "wide"
        for c in last.get("cast", []):
            if c.get("do") == "talk": c["do"] = "stand"
        lines.append({"text": "To be continued.", "speed": 0.9, "pause": 1.8, "beat": last, "tbc": True})
    else:
        lines[-1].setdefault("pause", 2.2)
    chunks = [np.zeros(int(0.4 * SR_TTS), np.float32)]; t = 0.4; meta = []
    for k, ln in enumerate(lines):
        dialogue = bool(ln.get("voice"))
        vspec = ln.get("voice") or st["narrator"]
        voice, lang = voice_of(vspec)
        mood = line_mood(ln.get("beat", {}))
        speed = float(ln["speed"]) if "speed" in ln else {"sad": 0.93, "happy": 1.04}.get(mood, 1.0)
        a, sr = tts().create(ln["text"], voice=voice, speed=speed, lang=lang, sentence_pause=0.32, clause_pause=0.14)
        a = a.astype(np.float32)
        idx = np.where(np.abs(a) > 0.02)[0]
        s0, s1 = (idx[0], idx[-1]) if len(idx) else (0, len(a))
        a = a[max(0, s0 - 240): s1 + 2400]
        age = ln.get("age") or (st.get("narrator_age", "adult") if not dialogue else "adult")
        if ln.get("tbc"): age = st.get("narrator_age", "adult")
        a = process_line(a, SR_TTS, AGE_SHIFT.get(age, 0.0) + (-0.25 if mood == "sad" else 0.0), dialogue, ln.get("beat", {}), work, k)
        dur = len(a) / SR_TTS
        raw = ln["text"].replace("...", "…").split()
        wts = []
        for w in raw:
            wt = len(re.sub(r"[^A-Za-z0-9']", "", w)) + 2
            if w[-1] in ",;:—": wt += 3
            if w[-1] in ".?!…": wt += 4
            wts.append(wt)
        tot, acc, wl = max(1, sum(wts)), 0, []
        for w, wt in zip(raw, wts):
            wl.append([re.sub(r"[.,?!\"…;:]", "", w), round(t + 0.01 + (dur - 0.11) * acc / tot, 3), w]); acc += wt
        pause = float(ln.get("pause", 0.4))
        meta.append({"text": ln["text"], "start": round(t, 3), "end": round(t + dur, 3), "words": wl, "beat": ln.get("beat", {}),
                     "speaker": vspec, "env": mouth_env(a, SR_TTS), "dialogue": dialogue})
        chunks += [a, np.zeros(int(pause * SR_TTS), np.float32)]; t += dur + pause
    audio = np.concatenate(chunks); audio = audio / (np.abs(audio).max() + 1e-9) * 0.9
    sf.write(f"{work}/voice.wav", audio, SR_TTS)
    tm = {"label": f"{st['label']} · part {pi + 1}", "cliff": cliff, "total": round(t, 3), "lines": meta}
    json.dump(tm, open(f"{work}/timing.json", "w"), indent=1)
    return tm


# ------------------------------------------------------------------ rendering
def build_scene():
    web = f"{HERE}/web"
    with open(f"{web}/scene.js", "w") as f:
        for p in ["base.js", "engine.js", "api.js"]: f.write(open(f"{web}/{p}").read())

_srv = None
def serve():
    global _srv
    if _srv: return _srv.server_address[1]
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=f"{HERE}/web")
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    _srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=_srv.serve_forever, daemon=True).start()
    return _srv.server_address[1]

import cv2
FONT_CACHE = {}
def font(sz):
    if sz not in FONT_CACHE: FONT_CACHE[sz] = ImageFont.truetype(POP, sz)
    return FONT_CACHE[sz]

_chunk_cache = {}
def chunk_img(words, active):
    key = (tuple(words), active)
    if key in _chunk_cache: return _chunk_cache[key]
    base = 54
    while True:
        sizes = [base + 8 if i == active else base for i in range(len(words))]
        widths = [font(sz).getlength(w) for w, sz in zip(words, sizes)]
        total = sum(widths) + 16 * (len(words) - 1)
        if total < 640 or base <= 36: break
        base -= 4
    Wd, Hd = int(total) + 60, base * 2 + 30
    im = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0)); sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ds, d = ImageDraw.Draw(sh), ImageDraw.Draw(im)
    x = 30; cy = Hd // 2
    for i, (w, sz, wd) in enumerate(zip(words, sizes, widths)):
        f = font(sz)
        ds.text((x, cy + 4), w, font=f, fill=(0, 0, 0, 210), anchor="lm", stroke_width=7, stroke_fill=(0, 0, 0, 210))
        d.text((x, cy), w, font=f, fill=(255, 226, 70) if i == active else (255, 255, 255), anchor="lm", stroke_width=5, stroke_fill=(20, 20, 24))
        x += wd + 16
    sh = sh.filter(ImageFilter.GaussianBlur(5)); sh.alpha_composite(im); _chunk_cache[key] = sh
    return sh

def build_chunks(tm):
    """words -> list of (start, end, chunk_words, active_index)."""
    out = []
    for ln in tm["lines"]:
        ws = ln["words"]; cur = []
        groups = []
        for w in ws:
            cur.append(w)
            if len(cur) == 3 or w[2][-1:] in ",.?!…;:" : groups.append(cur); cur = []
        if cur: groups.append(cur)
        for gi, g in enumerate(groups):
            gw = [x[0] for x in g]
            for j, w in enumerate(g):
                st0 = w[1]
                nxt = g[j + 1][1] if j + 1 < len(g) else (groups[gi + 1][0][1] if gi + 1 < len(groups) else ln["end"] + 0.3)
                out.append((st0, nxt, gw, j, g[0][1]))
    return out

def overlay(img, t, chunks, label):
    for st0, en, gw, j, gstart in chunks:
        if st0 <= t < en:
            ci = chunk_img(gw, j)
            pop = min(1.0, (t - gstart) / 0.09)
            if pop < 1:
                sc = 0.86 + 0.14 * pop; ci = ci.resize((max(1, int(ci.width * sc)), max(1, int(ci.height * sc))))
            img.paste(ci, (W // 2 - ci.width // 2, int(H * 0.60) - ci.height // 2), ci)
            break
    if 2.9 < t < 4.6:
        li = chunk_img([label], -1) if False else None
        f = font(28); d = ImageDraw.Draw(img)
        d.text((W // 2, 168), label, font=f, fill="white", anchor="mm", stroke_width=3, stroke_fill=(20, 20, 24))

# ---- color grade (OpenCV, uint8)
def _lut(r, g, b, curve=0.55):
    x = np.arange(256) / 255.0
    sc = 0.5 + 0.5 * np.tanh(2.4 * (x - 0.5)) / np.tanh(1.2)
    base = x * (1 - curve) + sc * curve
    ch = lambda m, a: np.clip((base * m + a / 255.0) * 255, 0, 255).astype(np.uint8)
    return np.dstack([ch(*r), ch(*g), ch(*b)]).reshape(256, 1, 3)
LUTS = {"neutral": _lut((1.0, 0), (1.0, 0), (1.0, 0), 0.45), "warm": _lut((1.05, 6), (1.01, 2), (0.92, -2), 0.5),
        "cool": _lut((0.93, 0), (0.99, 2), (1.05, 8), 0.4), "night": _lut((0.94, 0), (0.98, 2), (1.06, 6), 0.45)}
_yy, _xx = np.mgrid[0:H, 0:W]
_v = 1 - 0.34 * ((((_xx - W / 2) / (W * 0.62)) ** 2 + ((_yy - H / 2) / (H * 0.62)) ** 2) ** 1.25)
VIGN = cv2.merge([np.clip(_v * 255, 0, 255).astype(np.uint8)] * 3)

def beat_grade(beat):
    if beat.get("grade") in LUTS: return beat["grade"]
    faces = [c.get("face", "") for c in beat.get("cast", [])] + [c.get("do", "") for c in beat.get("cast", [])]
    fx = beat.get("fx", []) or []
    if any(f in ("laugh", "happycry", "cheer") for f in faces) or "confetti" in fx or "hearts" in fx: return "warm"
    if any(f in ("sad", "cry", "sad_walk") for f in faces) or beat.get("weather") == "rain": return "cool"
    if beat.get("time") == "night": return "night"
    return "neutral"

def grade(img, mood):
    a = np.asarray(img)
    a = cv2.LUT(a, LUTS[mood])
    if mood == "cool":
        gr = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY); a = cv2.addWeighted(a, 0.84, cv2.merge([gr, gr, gr]), 0.16, 0)
    sm = cv2.resize(a, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    hl = cv2.subtract(sm, (178, 178, 178, 0)); hl = cv2.GaussianBlur(hl, (0, 0), 7)
    a = cv2.addWeighted(a, 1.0, cv2.resize(hl, (W, H), interpolation=cv2.INTER_LINEAR), 0.85, 0)
    a = cv2.multiply(a, VIGN, scale=1 / 255)
    return Image.fromarray(a)

def shots_of(tm):
    L = tm["lines"]
    starts = [0.0] + [L[i]["start"] - 0.12 for i in range(1, len(L))]
    ends = starts[1:] + [tm["total"]]
    shots = []
    for i in range(len(L)):
        b = copy.deepcopy(L[i]["beat"]); b["_mouth"] = L[i].get("env"); b["_mouthOff"] = L[i]["start"] - starts[i]
        shots.append((b, starts[i], ends[i]))
    return shots, build_chunks(tm)

def browser(p):
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": W, "height": H})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{serve()}/index.html")
    pg.wait_for_function("window.isReady === true", timeout=90000)
    return b, pg, errs

def grab(pg, t):
    url = pg.evaluate("(t) => window.frame(t)", t)
    return Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGB")

def render(st, tm, work, stills=False):
    from playwright.sync_api import sync_playwright
    shots, words = shots_of(tm)
    with sync_playwright() as p:
        b, pg, errs = browser(p)
        pg.evaluate("(c) => window.defineCast(c)", st.get("characters", {}))
        if stills:
            ims = []
            for i, (beat, s0, s1) in enumerate(shots):
                pg.evaluate("([b,d]) => window.setupBeat(b,d)", [beat, s1 - s0])
                img = grade(grab(pg, (s1 - s0) * 0.55), beat_grade(beat)); overlay(img, s0 + (s1 - s0) * 0.55, words, tm["label"])
                d = ImageDraw.Draw(img); d.rectangle([0, 0, 120, 70], fill="black"); d.text((14, 8), str(i + 1), font=ImageFont.truetype(POP, 48), fill="yellow")
                ims.append(img.resize((240, 427)))
            cols = min(len(ims), 6); rows = (len(ims) + cols - 1) // cols
            sheet = Image.new("RGB", (240 * cols, 427 * rows), "white")
            for i, im in enumerate(ims): sheet.paste(im, ((i % cols) * 240, (i // cols) * 427))
            b.close(); return sheet, errs
        os.makedirs(f"{work}/shots", exist_ok=True)
        for i, (beat, s0, s1) in enumerate(shots):
            fn = f"{work}/shots/s{i:02d}.mp4"
            if os.path.exists(fn): continue
            dur = s1 - s0; n = int(round(s1 * FPS)) - int(round(s0 * FPS))
            pg.evaluate("([b,d]) => window.setupBeat(b,d)", [beat, dur]); gm = beat_grade(beat)
            vf = "null"
            if i == 0: vf = "fade=in:st=0:d=0.4"
            if i == len(shots) - 1: vf = f"fade=out:st={max(0, dur - 1.2):.2f}:d=1.1"
            tmp = f"{work}/shots/s{i:02d}.tmp.mp4"
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                                   "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", tmp], stdin=subprocess.PIPE)
            for f in range(n):
                img = grade(grab(pg, f / FPS), gm); overlay(img, s0 + f / FPS, words, tm["label"]); ff.stdin.write(img.tobytes())
            ff.stdin.close()
            if ff.wait() == 0: os.rename(tmp, fn)
            else: raise RuntimeError(f"ffmpeg failed on shot {i}")
        b.close()
        if errs: print("page errors:", errs[:5], flush=True)
    files = [f"{work}/shots/s{i:02d}.mp4" for i in range(len(shots))]
    with open(f"{work}/shots/list.txt", "w") as f:
        for fn in files: f.write(f"file '{fn}'\n")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{work}/shots/list.txt", "-c", "copy", f"{work}/silent.mp4"], check=True)


# ------------------------------------------------------------------ sound design
def sfx_for(beat, n0, n1, buf):
    SR = AL.SR; n = n1 - n0
    if n <= 0: return
    t = np.arange(n) / SR; seg = np.zeros(n); rng = AL.rng; bn = AL.band_noise
    s = beat.get("set", ""); tm = beat.get("time", "day"); wx = beat.get("weather")
    outdoor = s in ("street", "park", "school", "field")
    night = tm in ("night",)
    if wx == "rain": seg += bn(n, 400, 6000) * 0.10 + bn(n, 60, 400) * 0.06
    elif outdoor and not night:
        seg += bn(n, 80, 500) * 0.02
        for st in rng.uniform(0, n / SR, int(n / SR / 1.1)):
            i = int(st * SR); m = min(n - i, int(0.12 * SR)); tt = np.arange(m) / SR; f0 = rng.uniform(3200, 4800)
            seg[i:i + m] += np.sin(2 * np.pi * (f0 + 2500 * tt / 0.12) * tt) * np.sin(np.pi * tt / 0.12) * 0.025
    if night and outdoor:
        for st in np.arange(0, n / SR, 0.9):
            for k in range(4):
                i = int((st + k * 0.05) * SR); m = min(n - i, int(0.03 * SR))
                if m > 0: tt = np.arange(m) / SR; seg[i:i + m] += np.sin(2 * np.pi * 4600 * tt) * np.sin(np.pi * tt / 0.03) * 0.012
    if s == "hospital":
        for st in np.arange(0.3, n / SR, 0.85):
            i = int(st * SR); m = min(n - i, int(0.09 * SR)); tt = np.arange(m) / SR
            seg[i:i + m] += np.sin(2 * np.pi * 980 * tt) * 0.05 * np.minimum(tt / 0.005, 1)
    if s in ("hospital_hall", "hallway", "store"):
        seg += np.sin(2 * np.pi * 60 * t) * 0.012 + np.sin(2 * np.pi * 120 * t) * 0.006 + bn(n, 200, 1200) * 0.008
    if s in ("cafeteria",) or (s in ("classroom", "hallway", "stage") and (beat.get("extras", 0) or 0) > 2):
        mod = 0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t + rng.uniform(0, 6)); seg += bn(n, 300, 2200) * 0.035 * mod
    if s == "school" and beat.get("bell"):
        for k in range(3):
            st0 = int((0.15 + k * 0.45) * SR)
            if st0 < n:
                m = min(n - st0, int(1.6 * SR)); tt = np.arange(m) / SR
                seg[st0:st0 + m] += sum(a * np.sin(2 * np.pi * 1320 * r * tt) for r, a in ((1, 1), (2.76, 0.4), (5.4, 0.2))) * np.exp(-tt * 3) * 0.18
    claps = beat.get("crowdDo") == "clap" or any((c.get("do") == "clap") for c in beat.get("cast", []))
    if claps:
        clicks = np.zeros(n); idx = rng.integers(0, n, int(n / SR * 260)); clicks[idx] = rng.uniform(0.4, 1, len(idx))
        seg += AL.onepole(clicks - AL.onepole(clicks, 900), 7000) * 0.25 * np.minimum(t / 0.3, 1)
    fd = min(int(0.25 * SR), n // 2)
    if fd > 0: seg[:fd] *= np.linspace(0, 1, fd); seg[-fd:] *= np.linspace(1, 0, fd)
    buf[n0:n1] += seg

def finish(st, pi, tm, work, out):
    SR = AL.SR; L = tm["lines"]; total = tm["total"]; cliff = tm["cliff"]
    vp = f"{work}/voice44.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{work}/voice.wav", "-af",
                    "aresample=44100,highpass=f=75,equalizer=f=170:t=q:w=1:g=1.5,equalizer=f=320:t=q:w=1:g=-1.5,equalizer=f=3400:t=q:w=1.2:g=2.5,equalizer=f=11000:t=q:w=1:g=1.5,acompressor=threshold=-21dB:ratio=3:attack=4:release=120:makeup=3.5",
                    "-ac", "1", vp], check=True)
    v, _ = sf.read(vp); N = int(total * SR); v = np.pad(v, (0, max(0, N - len(v))))[:N]
    mus = AL.score(total, int(st.get("key", 0)), L[-1]["start"] - 0.05, cliff)
    starts = [0.0] + [L[i]["start"] - 0.12 for i in range(1, len(L))]; ends = starts[1:] + [total]
    sfx = np.zeros(N)
    for ln, s0, s1 in zip(L, starts, ends): sfx_for(ln["beat"], int(s0 * SR), min(N, int(s1 * SR)), sfx)
    env = AL.onepole(np.abs(v), 6.0); env = env / (env.max() + 1e-9); act = np.clip(env * 6, 0, 1)
    mus = mus / (np.abs(mus).max() + 1e-9)
    room = AL.band_noise(N, 120, 2500); room = room / (np.abs(room).max() + 1e-9) * 0.006
    mix = v / (np.abs(v).max() + 1e-9) * 0.9 + mus * (0.40 - 0.24 * act) + sfx * (1.0 - 0.5 * act) + room
    mix /= np.abs(mix).max() + 1e-9
    raw = f"{work}/mix.wav"; sf.write(raw, np.stack([mix, mix], 1) * 0.9, SR)
    hp, cp = f"{work}/hook.png", f"{work}/cta.png"
    AL.hook_png(st["hook1"] if pi == 0 else st["hook2"], hp); AL.cta_png(cliff, cp)
    D = total - 0.35; tmp = out.replace(".mp4", ".tmp.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.35", "-i", f"{work}/silent.mp4", "-ss", "0.35", "-i", raw,
                    "-loop", "1", "-i", hp, "-loop", "1", "-i", cp, "-filter_complex",
                    f"[2:v]format=rgba[h];[3:v]format=rgba[c];[0:v][h]overlay=0:0:enable='lt(t,2.8)':shortest=1[a];[a][c]overlay=0:0:enable='gte(t,{D - 2.3:.2f})':shortest=1,format=yuv420p[v];"
                    f"[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[au]",
                    "-map", "[v]", "-map", "[au]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
                    "-t", f"{D:.3f}", "-movflags", "+faststart", tmp], check=True)
    os.rename(tmp, out)


# ------------------------------------------------------------------ main
def main():
    path = sys.argv[1]; stills = "--stills" in sys.argv
    st = json.load(open(path))
    errs = validate(st)
    if errs:
        print("STORY ERRORS:\n  " + "\n  ".join(errs)); sys.exit(2)
    build_scene()
    od = f"{HERE}/out/{st['id']}"; os.makedirs(od, exist_ok=True)
    result = {"id": st["id"], "long": long_mode(), "parts": []}
    for pi in range(2):
        work = f"{od}/work{pi + 1}"; os.makedirs(work, exist_ok=True)
        tm = narrate(st, pi, work)
        if long_mode() and tm["total"] - 0.35 < MIN_LONG:
            print(f"TOO SHORT: part {pi + 1} is {tm['total'] - 0.35:.1f}s; monetization mode needs at least {MIN_LONG:.0f}s per part. Add lines (or longer pauses) and run again."); sys.exit(3)
        if stills:
            sheet, perr = render(st, tm, work, stills=True)
            sheet.save(f"{od}/sheet{pi + 1}.png"); print(f"sheet{pi + 1}: {od}/sheet{pi + 1}.png ({len(tm['lines'])} shots, {tm['total']:.1f}s)", flush=True)
            if perr: print("PAGE ERRORS:", perr[:5])
            continue
        render(st, tm, work)
        out = f"{od}/part{pi + 1}.mp4"; finish(st, pi, tm, work, out)
        sheet, _ = render(st, tm, work, stills=True); sheet.save(f"{od}/sheet{pi + 1}.png")
        result["parts"].append({"file": out, "seconds": round(tm["total"] - 0.35, 1), "sheet": f"{od}/sheet{pi + 1}.png"})
        print(f"part {pi + 1} done: {out} ({tm['total'] - 0.35:.1f}s)", flush=True)
    if not stills:
        json.dump(result, open(f"{od}/result.json", "w"), indent=1); print("ALL DONE", flush=True)

if __name__ == "__main__":
    main()
