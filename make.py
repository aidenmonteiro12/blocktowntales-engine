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
def validate(st):
    errs = []
    for k in ["id", "title", "label", "narrator", "hook1", "hook2", "parts"]:
        if k not in st: errs.append(f"missing '{k}'")
    if errs: return errs
    if not re.fullmatch(r"[a-z0-9_]+", st["id"]): errs.append("id must be lowercase letters, digits, _")
    if st["narrator"] not in VOICES: errs.append(f"unknown narrator voice {st['narrator']}")
    if len(st["parts"]) != 2: errs.append("need exactly 2 parts")
    for pi, part in enumerate(st["parts"]):
        L = part.get("lines", [])
        if not 4 <= len(L) <= 12: errs.append(f"part {pi+1}: {len(L)} lines (want 5-12)")
        for li, ln in enumerate(L):
            if not ln.get("text"): errs.append(f"part {pi+1} line {li+1}: no text")
            if ln.get("voice") and ln["voice"] not in VOICES: errs.append(f"part {pi+1} line {li+1}: unknown voice {ln['voice']}")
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

def narrate(st, pi, work):
    part = st["parts"][pi]; cliff = pi == 0
    lines = copy.deepcopy(part["lines"])
    if cliff:
        last = copy.deepcopy(lines[-1].get("beat", {})); last["cam"] = "wide"
        lines.append({"text": "To be continued.", "speed": 0.9, "pause": 1.8, "beat": last, "tbc": True})
    else:
        lines[-1].setdefault("pause", 2.2)
    chunks = [np.zeros(int(0.4 * SR_TTS), np.float32)]; t = 0.4; meta = []
    for ln in lines:
        voice = ln.get("voice") or st["narrator"]
        a, sr = tts().create(ln["text"], voice=voice, speed=float(ln.get("speed", 1.0)), lang="en-us")
        a = a.astype(np.float32)
        idx = np.where(np.abs(a) > 0.02)[0]
        s0, s1 = (idx[0], idx[-1]) if len(idx) else (0, len(a))
        a = a[max(0, s0 - 240): s1 + 2400]
        dur = len(a) / SR_TTS
        words = ln["text"].replace("...", "").split()
        wts = []
        for w in words:
            wt = len(re.sub(r"[^A-Za-z0-9']", "", w)) + 2
            if w[-1] == ",": wt += 3
            if w[-1] in ".?!": wt += 4
            wts.append(wt)
        tot, acc, wl = max(1, sum(wts)), 0, []
        for w, wt in zip(words, wts):
            wl.append([re.sub(r"[.,?!\"]", "", w).lower(), round(t + 0.01 + (dur - 0.11) * acc / tot, 3)]); acc += wt
        pause = float(ln.get("pause", 0.4))
        meta.append({"text": ln["text"], "start": round(t, 3), "end": round(t + dur, 3), "words": wl, "beat": ln.get("beat", {}), "speaker": voice})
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

_cache = {}
def text_img(w, size=50):
    key = (w, size)
    if key in _cache: return _cache[key]
    f = ImageFont.truetype(POP, size); tw = int(f.getlength(w)) + 60
    im = Image.new("RGBA", (tw, size * 2 + 10), (0, 0, 0, 0)); sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((tw // 2, size + 8), w, font=f, fill=(0, 0, 0, 200), anchor="mm", stroke_width=5, stroke_fill=(0, 0, 0, 200))
    sh = sh.filter(ImageFilter.GaussianBlur(4)); im.alpha_composite(sh, (0, 3))
    ImageDraw.Draw(im).text((tw // 2, size + 5), w, font=f, fill="white", anchor="mm", stroke_width=2, stroke_fill=(30, 30, 30))
    _cache[key] = im; return im

def overlay(img, t, words, label):
    cur = None
    for i, (w, ws, le) in enumerate(words):
        nxt = words[i + 1][1] if i + 1 < len(words) else 1e9
        if ws <= t < min(nxt, le + 0.35): cur = w
    if cur:
        wi = text_img(cur); img.paste(wi, (W // 2 - wi.width // 2, int(H * 0.58) - wi.height // 2), wi)
    if 2.9 < t < 4.6:
        li = text_img(label, 30); img.paste(li, (W // 2 - li.width // 2, 150), li)

def shots_of(tm):
    L = tm["lines"]
    starts = [0.0] + [L[i]["start"] - 0.12 for i in range(1, len(L))]
    ends = starts[1:] + [tm["total"]]
    words = [(w, ws, ln["end"]) for ln in L for w, ws in ln["words"]]
    return [(L[i]["beat"], starts[i], ends[i]) for i in range(len(L))], words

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
                img = grab(pg, (s1 - s0) * 0.55); overlay(img, s0 + (s1 - s0) * 0.55, words, tm["label"])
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
            pg.evaluate("([b,d]) => window.setupBeat(b,d)", [beat, dur])
            vf = "null"
            if i == 0: vf = "fade=in:st=0:d=0.4"
            if i == len(shots) - 1: vf = f"fade=out:st={max(0, dur - 1.2):.2f}:d=1.1"
            tmp = f"{work}/shots/s{i:02d}.tmp.mp4"
            ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                                   "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", tmp], stdin=subprocess.PIPE)
            for f in range(n):
                img = grab(pg, f / FPS); overlay(img, s0 + f / FPS, words, tm["label"]); ff.stdin.write(img.tobytes())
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
                    "aresample=44100,highpass=f=90,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3200:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=5:release=90:makeup=3,aecho=0.9:0.5:30:0.07",
                    "-ac", "1", vp], check=True)
    v, _ = sf.read(vp); N = int(total * SR); v = np.pad(v, (0, max(0, N - len(v))))[:N]
    mus = AL.score(total, int(st.get("key", 0)), L[-1]["start"] - 0.05, cliff)
    starts = [0.0] + [L[i]["start"] - 0.12 for i in range(1, len(L))]; ends = starts[1:] + [total]
    sfx = np.zeros(N)
    for ln, s0, s1 in zip(L, starts, ends): sfx_for(ln["beat"], int(s0 * SR), min(N, int(s1 * SR)), sfx)
    env = AL.onepole(np.abs(v), 6.0); env = env / (env.max() + 1e-9); act = np.clip(env * 6, 0, 1)
    mus = mus / (np.abs(mus).max() + 1e-9)
    mix = v / (np.abs(v).max() + 1e-9) * 0.9 + mus * (0.42 - 0.24 * act) + sfx * (1.0 - 0.5 * act)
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
    result = {"id": st["id"], "parts": []}
    for pi in range(2):
        work = f"{od}/work{pi + 1}"; os.makedirs(work, exist_ok=True)
        tm = narrate(st, pi, work)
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
