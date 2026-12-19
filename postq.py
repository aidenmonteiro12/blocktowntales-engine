"""Posting queue for the daily run. State lives in state.json (committed to the repo).

    python3 postq.py status                         # next slot, ready list
    python3 postq.py assign <story_id> <asset1> <asset2>
          -> gives the story's two parts the next two free slots (12 PM, 5 PM, 8 PM Eastern),
             writes final captions (with the "Part 2 at ..." line and hashtags) into the ready list
    python3 postq.py ready                          # JSON list of posts waiting to be created in Buffer, oldest first
    python3 postq.py posted <asset_id> <buffer_post_id>   # move one item from ready to posted
    python3 postq.py monetize                       # show monetization mode
    python3 postq.py monetize-on                    # switch to monetization mode (only 60s+ videos get posted)
    python3 postq.py drop-short                     # in monetization mode: remove ready items shorter than 60s
    python3 postq.py reslot <after_iso>             # if ready items' times are stale (in the past / too soon):
          -> re-times every ready item to consecutive slots after <after_iso> (or 2h from now, whichever is later)
             and fixes the "Part 2 at ..." wording
"""
import re
import json, sys, os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = f"{HERE}/state.json"
TZ = ZoneInfo("America/New_York")
SLOTS = [12, 17, 20]
TAGS = " #inthistown #sadstory #storytime #blocktown"

def load():
    return json.load(open(STATE))

def save(s):
    json.dump(s, open(STATE, "w"), indent=1, ensure_ascii=False)

def next_slot(after):
    d = after.astimezone(TZ)
    for day in range(0, 8):
        base = (d + timedelta(days=day)).date()
        for h in SLOTS:
            c = datetime(base.year, base.month, base.day, h, 0, tzinfo=TZ)
            if c > d: return c
    raise RuntimeError("no slot")

def when(part2, part1):
    h = {12: "noon", 17: "5 PM", 20: "8 PM"}[part2.hour]
    if part2.date() == part1.date(): return f"Part 2 at {h} on my page 👉"
    if part2.date() == part1.date() + timedelta(days=1): return f"Part 2 tomorrow at {h} on my page 👉"
    return f"Part 2 on {part2.strftime('%A')} at {h} on my page 👉"

def assign(sid, a1, a2):
    s = load()
    if any(r["asset"] in (a1, a2) for r in s["ready"] + s["posted"]):
        print("already assigned"); return
    st = json.load(open(f"{HERE}/stories/{sid}.json"))
    now = datetime.now(TZ) + timedelta(hours=2)
    last = datetime.fromisoformat(s["last_slot"])
    t1 = next_slot(max(last, now)); t2 = next_slot(t1)
    base1 = re.sub(r"\s*Part 2[^.👇👉]*(\.| 👉)?", "", st["caption1"]).strip()
    c1 = base1 + " " + when(t2, t1) + TAGS
    c2 = st["caption2"].strip() + TAGS
    secs = [None, None]
    try:
        res = json.load(open(f"{HERE}/out/{sid}/result.json")); secs = [p["seconds"] for p in res["parts"]]
    except Exception: pass
    if s.get("monetize", {}).get("active") and not all(x and x >= 60 for x in secs):
        print("REFUSED: monetization mode is on and these parts are not both 60s+ (", secs, ")"); sys.exit(3)
    s["ready"] += [{"story": sid, "part": 1, "asset": a1, "dueAt": t1.isoformat(), "caption": c1, "seconds": secs[0]},
                   {"story": sid, "part": 2, "asset": a2, "dueAt": t2.isoformat(), "caption": c2, "seconds": secs[1]}]
    s["last_slot"] = t2.isoformat()
    idx = json.load(open(f"{HERE}/stories/index.json"))
    if not any(e["id"] == sid for e in idx):
        idx.append({"id": sid, "title": st["title"], "theme": st.get("theme", ""), "narrator": st["narrator"],
                    "characters": list(st.get("characters", {}).keys()), "part1_at": t1.isoformat(), "made": datetime.now(TZ).date().isoformat()})
        json.dump(idx, open(f"{HERE}/stories/index.json", "w"), indent=1, ensure_ascii=False)
    save(s)
    print(json.dumps(s["ready"][-2:], indent=1, ensure_ascii=False))

def reslot(after_iso):
    s = load()
    t = max(datetime.fromisoformat(after_iso), datetime.now(TZ) + timedelta(hours=2))
    for r in s["ready"]:
        t = next_slot(t); r["dueAt"] = t.isoformat()
    for i, r in enumerate(s["ready"]):
        if r["part"] == 1 and i + 1 < len(s["ready"]) and s["ready"][i + 1]["story"] == r["story"]:
            t1 = datetime.fromisoformat(r["dueAt"]); t2 = datetime.fromisoformat(s["ready"][i + 1]["dueAt"])
            r["caption"] = re.sub(r"Part 2 (at|tomorrow at|on \w+ at) [^.👉#]+(\.| 👉)", when(t2, t1), r["caption"])
    if s["ready"]: s["last_slot"] = s["ready"][-1]["dueAt"]
    save(s); print(json.dumps(s["ready"], indent=1, ensure_ascii=False))

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "assign": assign(*sys.argv[2:5])
    elif cmd == "reslot": reslot(sys.argv[2])
    elif cmd == "monetize": print(json.dumps(load().get("monetize", {}), indent=1))
    elif cmd == "monetize-on":
        s = load(); m = s.setdefault("monetize", {}); m["active"] = True; m["since"] = datetime.now(TZ).isoformat(); save(s); print("monetization mode ON")
    elif cmd == "drop-short":
        s = load(); keep, gone = [], []
        for r in s["ready"]: (keep if (r.get("seconds") or 0) >= 60 else gone).append(r)
        s["ready"] = keep; s.setdefault("dropped", []).extend(gone); save(s); print(f"dropped {len(gone)} short items, kept {len(keep)}")
    elif cmd == "ready": print(json.dumps(load()["ready"], indent=1, ensure_ascii=False))
    elif cmd == "posted":
        s = load(); a, pid = sys.argv[2], sys.argv[3]
        item = next((r for r in s["ready"] if r["asset"] == a), None)
        if not item: print("not in ready"); return
        s["ready"].remove(item); item["post"] = pid; s["posted"].append(item); save(s); print("ok")
    else:
        s = load(); print("last slot:", s["last_slot"], "| ready:", len(s["ready"]), "| posted:", len(s["posted"]))
        for r in s["ready"]: print(" ", r["dueAt"], r["story"], "part", r["part"])

if __name__ == "__main__":
    main()
