# In This Town: story guide for the daily run

This repo makes the TikTok series **"In this town"** (account: blocktowntales03). It's a sad-then-hopeful story series in a blocky 3D style. Every story has **two parts** (two videos):

- **Part 1** opens with the hook line *"In this town, everyone ___."* and then *"Except for me."* It ends on a cliffhanger. The engine adds "To be continued." on its own.
- **Part 2** pays off the cliffhanger with a warm, earned ending. Its last line repeats the hook and flips it, for example *"In this town, everyone ___. Now, so do I."*

Each part is narrated in first person by the story's main character, with short lines of dialogue in other voices.

## Content rules (must follow)

- Keep it wholesome and suitable for all ages. Sad is fine (loneliness, being left out, a parent working late, a grandparent in the hospital, moving away, a lost pet that comes home). Never include self-harm or suicide, abuse, violence, crime, death of a child, graphic illness, romance between kids, politics, religion, or real people, brands or games. Never mention "Roblox."
- Every ending is hopeful. Somebody notices, helps, shows up or includes them.
- No mean jokes about any group. Bullies are rare, and they come around in the end.
- Stories are fiction set in the town. The recurring cast can appear in any story (see Cast).
- Never reuse a premise already listed in `stories/index.json`. Vary who the main character is, the setting, the time of year and the narrator voice.

## What makes a part work

- **Length:** 6–10 lines per part, each line under about 20 words. Total length is 22–40 seconds. In monetization mode, the rules are different: see the "Monetization mode" section below.
- **The first 2 seconds decide everything.** Line 1 is the "In this town, everyone…" hook over a busy, happy shot. Line 2, "Except for me.", is a close-up of the sad main character.
- Show, don't tell: one clear image per line. Mix wide shots, close-ups and two-shots. Use an `insert` shot (a note, phone or drawing) at most once per part. It works well for the emotional reveal.
- **Part 1** builds to a specific moment of surprise or worry: "…and every light in the house was off." / "…then someone put their tray down next to mine."
- **Part 2** has 1–3 lines of dialogue from another character, a physical payoff (a hug, cheering, a crowd, confetti) and the callback line at the end.
- **hook1 / hook2** are the title cards shown for the first 2.8 seconds. Use 2–3 short lines separated by `\n`, each 18 characters or fewer, all lowercase, in a curiosity-gap style: "she didn't tell\nanyone it was\nher birthday".
- **caption1 / caption2** are the TikTok captions. Each is one sentence plus a question or call to comment, and may include an emoji. Do **not** put posting times or hashtags in them; `postq.py` adds those.

## Story file format (`stories/<id>.json`)

```json
{
  "id": "s3_ava",                      // lowercase, digits, _ ; unique
  "title": "Ava's birthday",
  "label": "ava's story",              // small label shown in the video
  "narrator": "af_kore",               // voice of the main character; a blend works too: "af_kore:0.7+af_nova:0.3"
  "narrator_age": "child",             // child | teen | adult | elder: shapes the narrator's pitch
  "key": 3,                            // music key shift, -6..7, vary it per story
  "hook1": "she didn't tell\nanyone it was\nher birthday",
  "hook2": "every light in\nthe house was off",
  "caption1": "She didn't tell anyone it was her birthday 👇",
  "caption2": "Tag someone who made your birthday special 🎂",
  "theme": "forgotten birthday / found family",   // one line, for the index
  "characters": { "ava": {"base": "kid4", "shirt": "#e8a0c8", "hair": "pigtails", "small": true} },
  "parts": [ { "lines": [ LINE, LINE, ... ] }, { "lines": [ ... ] } ]
}
```

**LINE**: `{"text": "...", "voice": "af_sky" (optional, other speaker), "age": "child" (for that speaker), "speed": 1.0, "pause": 0.4, "beat": BEAT}`

- `speed` is 0.9–1.1. If you leave it out, it's set from the shot's mood: sad lines are slower, happy lines a touch faster.
- `age` shapes another speaker's voice. Always set it for kids (`child`) and old people (`elder`).
- `pause` is the silence after the line, 0.3–0.8 seconds. Use a longer pause after big moments.

**BEAT** (one shot, shown while the line plays):

```json
{"set": "classroom", "time": "day", "weather": null,
 "cast": [ {"who": "ava", "spot": "desk6", "face": "sad", "do": "look_down"} ],
 "cam": "close:0", "extras": 8, "fx": [], "props": [], "board": ["Spelling Test", "Today!"]}
```

### Sets and their spots

`time` is `day`, `morning`, `dusk` or `night`. Outdoor sets also accept `weather`: `rain` or `snow`.

| set | spots (stand unless noted) | extra options |
|---|---|---|
| street | A, B, C, D, E (sidewalk), road; bench1/bench2 (seated) only if `"busstop": true` | busstop |
| park | A, B, C, D, E, tree, bench1, bench2 (seated), grass (sit on ground) | |
| school (outside) | A, B, C, D, E, door, steps (sit) | sign, clock [h,m], bell:true (bell sound) |
| classroom | front (teacher), A, B, aisle, door, desk1–desk12 (seated, facing the board; rows of 4, desk1–4 front row) | board: text or [lines], clock |
| hallway (school) | A, B, C, lockerL, lockerR, floor (sit against the lockers) | sign (banner) |
| bedroom | bed (lying), bedside (sitting on the bed), A, B, window (back to camera), desk (seated), floor | sign (poster text) |
| kitchen | table1, table2, table3, table4 (seated), counter (back to camera), A, B, C, fridge | props at "table" |
| living | couch1, couch2 (seated), A, B, C, door, window (back to camera), floor | tree:true (holiday tree), photo: text, sofa/wall colors |
| hospital (room) | bed (patient lying), bedside (chair), A, B, door, window | heart monitor animates |
| hospital_hall | A, B, C, chair, chair2 (seated), desk | |
| cafeteria | seat1–seat4 (front table, facing camera), back1–back5 (back table), A, B, C | sign; trays appear in front of seated people |
| stage (school auditorium) | stage, stageL, stageR, wings, aisle, back | crowd:false hides the audience, crowdFace, crowdDo:"clap", sign, spotlight:false |
| store | counter (cashier), A, B, C, door | sign |
| field (sports) | A, B, C, D, E, goal, bleachers (seated) | |
| insert (close-up object, no cast) | none | kind: note, letter, drawing, sign or phone; text: [lines]. For phone: from (contact name); start a line with ">" for a message the main character sent |
| town (aerial view of the whole town) | none | |

- Up to 6 cast per beat. Two cast on the same standing spot are placed side by side.
- Seated spots work for kids and adults.
- `extras: N` (0–10) adds background people. In classroom and cafeteria they fill the empty seats; elsewhere they stand around. Use `extrasFace` to set their faces.

### Cast (`who`)

**Recurring:**
- `jayden`: teen, beanie, hoodie, the original main character
- `lily`: Jayden's little sister, pink dress, pigtails (small)
- `mom`: Jayden and Lily's mom. She was in the hospital in Season 1 and is home now
- `harlow`: Ms. Harlow, the strict-but-kind teacher, grey bun and glasses
- `marcus`: the funny kid
- `ruiz`: Mr. Ruiz, the old man on the bench who became the crossing guard
- `ruiz_vest`: Mr. Ruiz in his crossing-guard vest
- `danny`: the new kid, glasses
- `sophie`: the quiet girl who sang at the talent show
- `rosa`: Nurse Rosa
- `mia`: Rosa's daughter (small)
- `biscuit`: Mr. Ruiz's dog
- `doctor`, `nurse`, `dad`

**Generic:**
- `kid0` to `kid5`: classmates
- `adult0` to `adult5`: parents and townspeople

**New characters:** define them in `characters`:

```json
"nora": {"base": "kid2", "shirt": "#2a9d8f", "pants": "#333340", "skin": "#8a5a3c", "hair": "long", "hairColor": "#3a2214",
         "small": true, "dress": false, "hoodie": false, "glasses": false, "cap": "#aa3333", "beanie": null, "coat": null, "vest": false, "face": "neutral"}
```

- `hair` is `short`, `long`, `bun` or `pigtails`.
- `small: true` makes a young child (about 70% size).
- A dog: `{"type": "dog", "color": "#d8a060", "collar": false}`.
- Give a new main character a distinctive shirt color, and keep them looking the same in both parts.

**Skin tones** (vary them): `#f7dcc0`, `#f0c8a0`, `#eec49c`, `#d9a77e`, `#c68e62`, `#b8835a`, `#8a5a3c`

### Cast fields

- **face:** smile, soft, laugh, sad, cry, angry, sleep, neutral, surprised, talk, talksad, happycry, sing
- **do:**
  - talk (moves the mouth for the line)
  - stand, sit (automatic on seated spots), walk, run, walk_in (walks into the spot), walk_out
  - sad_walk, cry, laugh, sing, sleep, wave, cheer (arms up, bouncing), clap, point, look_down, look_up, jump, shiver
  - hug (needs `"with": <cast index>`; both stand on the same spot)
  - handhold (needs `with`)
  - give / hold (arms forward)
  - Dogs: sit, lie, sad, happy, jump, walk, run.
- **facing:** default faces the camera. Also `left`, `right`, `back`, or a cast index such as `1` to look at that person.
- **prop** (held): phone, book, paper, letter, card, gift, flower, balloon, umbrella, backpack (worn), trophy, sign (`propText`), ball, guitar, jar, blanket
- **headX:** tilts the head down (0.3) or up (-0.3).

### Beat-level fields

- **props** (placed): `[{"kind": "cake", "at": "table"}]`, or `at` a spot name. Kinds are the same as held props, plus cake and tray.
- **fx:** rain, snow, notes (music notes over cast 0), zzz, hearts (between cast 0 and 1), confetti, stars (night sky)
- **bubble:** `{"who": 0, "text": "Thank you!"}`, a speech bubble with at most 18 characters.
- **grade** (optional): `warm`, `cool`, `night` or `neutral`. It's picked automatically from faces and weather: sad shots go cool, happy or confetti shots go warm.

**Lip-sync:** every cast member with `"do": "talk"` (or `sing` / `cry`) moves their mouth to the actual audio of that line. Give the speaking character `do: talk` on dialogue lines and on narration lines where they are telling the story to camera. Everyone blinks and breathes on their own.

### Camera (`cam`)

- `wide`: the set's establishing shot, with a slow push in
- `close:N`: face close-up of cast N. Best for emotion.
- `medium:N`: waist-up shot of cast N
- `two:N,M`: both characters
- `low:N`: hero angle, looking up
- `high`: above the group
- `back:N`: over the shoulder of N, looking where they look
- `follow:N`: side tracking shot for walk, run or sad_walk
- `pan`: slow sideways move across the wide shot

Use `close` for "Except for me." and for reactions, and `wide` or `two` for payoffs.

### Voices

Blending two voices makes a unique character: `"af_bella:0.6+af_heart:0.4"`. Give every new main character their own blend, so no two stories sound alike.

| main characters (narrator) | other speakers |
|---|---|
| girls: af_kore, af_nova, af_sky, af_jessica, af_river, af_alloy | women: af_heart (Mom), af_sarah (Ms. Harlow), af_nicole (Rosa), af_bella, af_aoede |
| boys: am_puck, am_liam, am_echo, am_adam (dog/goofy) | men: am_onyx (Mr. Ruiz), am_eric (doctor), am_fenrir (dad), am_michael (Jayden), bm_george, bm_lewis |
| British: bf_emma, bf_lily, bm_daniel, bm_fable | |

Already used as narrators:
- am_michael (Jayden)
- af_sky (Lily)
- am_puck (Marcus)
- am_onyx (Ruiz)
- af_sarah (Harlow)
- af_heart (Mom)
- am_liam (Danny)
- af_nicole (Rosa)
- am_adam (Biscuit)
- af_jessica (Sophie)
- af_kore (Ava)

Reuse a voice only for the same character.

## Monetization mode (TikTok Creator Rewards)

When `state.json` → `monetize.active` is true, every part must run **at least 62 seconds**, because Creator Rewards only pays on videos of 60 seconds or more.
- Write **14–22 lines per part**: more scenes and more dialogue, not padding.
- Keep the first 2 seconds just as strong.
- Pace part 1 as setup, a complication and the cliffhanger. Pace part 2 as the turn, the dialogue scene and the payoff.

`make.py` refuses to finish a part under 62 seconds, and `postq.py assign` refuses to queue one. If a part comes up short, add a scene. Don't slow the speech down.

Rewards also depend on originality, watch time and search value. So every story must be a brand-new premise, and `caption1` should include a natural searchable phrase, such as "sad story", "birthday surprise" or "new kid at school".

## Making it

```bash
python3 make.py stories/<id>.json --stills   # ~1 min: out/<id>/sheet1.png, sheet2.png (one frame per line)
python3 make.py stories/<id>.json            # ~6-10 min: out/<id>/part1.mp4, part2.mp4, result.json
```

Always look at both sheets with the Read tool before the full render. Fix any shot where:
- a face is hidden or cut off,
- the main subject is off-frame,
- the shot is dark or empty, or
- the shot doesn't match the line.

Re-run `--stills` until every shot reads clearly. After the full render, look at the sheets again, and check that `result.json` shows both parts at 18–45 seconds.
