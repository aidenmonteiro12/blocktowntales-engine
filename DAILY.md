# Daily run: what to do

You are running the user's TikTok series "In this town" (account blocktowntales03) on your own. The user approved this setup on Dec 19, 2026. They want it as automated as possible: make new stories, render them, check them, and schedule them, with no approval needed for ordinary posts. Follow this file step by step. Keep the user's message at the end short.

**IDs**
- Buffer organization: `6b26c9aaf1daa28a997f28f2`
- TikTok channel: `6b26cb9cb77058c040281e41`
- Windsor: connector `tiktok_organic`, account "BlockTownTales"
- GitHub repo: `aidenmonteiro12/blocktowntales-engine`

## 0. Set up (about 2 minutes)
1. Attach the repo with push access: call `add_repo` (owner `aidenmonteiro12`, repo `blocktowntales-engine`, access `push`). Then clone it with the command it gives you, into `/home/claude/engine` (or the working directory).
2. Run `bash setup.sh`. It must print `setup ok`.
3. Run `git config user.name "BlockTown daily"` and `git config user.email "daily@blocktown.local"`.
4. Read `STORY_GUIDE.md` in full. Run `python3 postq.py status`.

## 1. Check Buffer and fill the queue
1. Call `get_account` to get the current time. Then call `list_posts` for the channel with status scheduled, error, sending and sent (`first: 50`, sorted by dueAt descending).
2. For every item in `python3 postq.py ready`, in order:
   - If a Buffer post on this channel already uses its asset id: run `python3 postq.py posted <asset> <that post id>` and move on.
   - If its `dueAt` is less than 30 minutes from now, or in the past, the times are stale. Run `python3 postq.py reslot <dueAt of the latest scheduled Buffer post, or now>`, report it, and start this step again.
   - If fewer than 10 posts on the channel are `scheduled`, create the post with `create_post`:
     - channelId: the TikTok channel
     - schedulingType: `"automatic"`
     - mode: `"customScheduled"`
     - dueAt: the item's `dueAt`
     - text: the item's `caption`
     - assets: `[{"video": {"id": "<asset>"}}]`
     - metadata: `{"tiktok": {"isAiGenerated": true}}`

     Then run `python3 postq.py posted <asset> <new post id>`.
   - If 10 are already scheduled, stop. The free Buffer plan caps it at 10.
3. Note any post with status `error` (with Buffer's error text) and any post sent more than 30 minutes before its dueAt. Report them; don't retry, edit or delete anything.

## 1b. Monetization check (TikTok Creator Rewards)
Run `python3 postq.py monetize`. If `active` is false:
1. Use Windsor to read the account's current follower count and total video views over the last 30 days. Call `get_fields` first and use a 30-day range.
2. If followers ≥ 10,000 **and** 30-day views ≥ 100,000:
   1. Run `python3 postq.py monetize-on`, then `python3 postq.py drop-short`. From now on, only videos of 60 seconds or more get posted.
   2. Tell the user, **prominently**, that the account now qualifies. They must apply themselves: TikTok app → Profile → ☰ → TikTok Studio → Creator Rewards Program. You can't apply for them.

   Videos that are already scheduled in Buffer stay as they are; don't edit or delete them.

**Playlists:** TikTok usually unlocks creator playlists at about 10,000 followers. The first time Windsor shows 10,000+ followers, also tell the user they can group each story's two parts into a playlist (Profile → Manage playlists, or TikTok Studio → Playlist). Playlists are made in the app; you can't make them yourself.
3. If the user has said in the repo (a `MONETIZE_ON` file) that they joined, treat it as active too.

If `active` is true: make every new story in long format (see STORY_GUIDE.md, "Monetization mode"), and never create a Buffer post for a ready item without `seconds` ≥ 60.

## 2. Make new stories (when the backlog is low)
Let R be the number of items left in `postq.py ready`. While R < 6, make one more story, up to **2 stories per run**:

1. **Pick a premise.**
   - Read `stories/index.json` and don't repeat a premise.
   - If Windsor works, glance at the last 14 days of per-video views and average watch time (call `get_fields` before `get_data`). Lean toward what performed well, such as a theme, a recurring character or a setting.
   - Mix it up: kid, teen and adult main characters; home, school and town; seasons and holidays that fit the date the story will post.
   - About 1 in 3 stories should give a recurring character the spotlight (Jayden, Lily, Marcus, Mr. Ruiz, Ms. Harlow, Danny, Sophie, Rosa, Mia or Biscuit). The rest can introduce a new townsperson, with recurring characters making cameos.
   - Id: `s3_<name>`. After 15 stories in s3, use `s4_`, and so on.
2. **Write `stories/<id>.json`** following STORY_GUIDE.md exactly. Include a `theme` line.
3. **Preview** with `python3 make.py stories/<id>.json --stills`, then look at `out/<id>/sheet1.png` and `sheet2.png` with the Read tool. Fix every bad shot (a hidden or cut-off face, an off-frame subject, a dark or empty frame, a mismatch with the line) by changing spots, the camera or the cast. Re-run `--stills` until all shots read clearly. Allow at most 4 preview rounds; if a shot still won't work, replace it with a simpler one.
4. **Render** with `python3 make.py stories/<id>.json`. In monetization mode, it exits with "TOO SHORT" if a part is under 62 seconds; add a scene and run again. It takes about 6–10 minutes; run it in the background and poll. Check `out/<id>/result.json`: both parts should be 18–45 seconds (62–100 in monetization mode). Look at the final sheets once more.
5. **Upload both videos to Buffer.**
   1. Run `mkdir -p /mnt/user-data/outputs && cp out/<id>/part1.mp4 /mnt/user-data/outputs/<id>_part1.mp4`, and the same for part 2.
   2. Run `sync`, then `sha256sum` on each file, as separate commands.
   3. Call `upload_client_file` with organizationId and `file: "file-sha256:<sha>:/mnt/user-data/outputs/<id>_part1.mp4"`.
   4. Retry an interrupted upload up to 3 times. If it still fails, report it and stop making stories.
6. **Assign the slots:** `python3 postq.py assign <id> <asset1> <asset2>`. This writes the final captions with "Part 2 at …" and the hashtags.
7. **Save the work:** `git add -A && git commit -m "story <id>" && git push`.

After making stories, go through step 1.2 again so new items get queued if there's room.

## 3. Comments (draft only)
With Windsor, read comments from the last 2 days.
- Draft friendly replies, under 150 characters, for up to 5 comments worth answering.
- Flag rude or spam comments.

Never post, hide or delete comments.

## 4. Finish
1. Add a line to `state.json` → `runs` (keep the last 30): date, stories made, posts created, problems.
2. Commit and push.
3. Send the new videos to the user with `SendUserFile` (status `proactive`), with a one-line caption each, so they can watch them on their phone.
4. Send **one** `SendUserMessage` covering:
   - the new stories (title and hook), when they post, and how many posts are scheduled now and through what date
   - any problems
   - the drafted comment replies, each with the comment it answers

   If nothing was made and nothing failed, one line is enough.

## Never
- Delete or edit existing Buffer posts, or press anything that publishes immediately (no `publishPostNow`, no `shareNow`).
- Post anything that isn't a rendered, checked story from this repo.
- Remove the AI-generated label.
- Use "Roblox", real people or brands.
- Break the content rules in STORY_GUIDE.md.
- Buy anything, change account settings, or reply to, hide or delete comments.

If something blocks the whole run (setup fails, GitHub or Buffer is unreachable), tell the user in one short message what failed and the exact error, then stop.
