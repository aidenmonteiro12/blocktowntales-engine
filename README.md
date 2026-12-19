# blocktowntales-engine

Makes the "In this town" TikTok series. Every story is a small JSON file, and one command turns it into two finished vertical videos with narration, captions, music, a hook card and an end card.

- `setup.sh`: installs what's needed on a fresh Linux machine (Python packages and the voice models)
- `make.py`: renders a story (use `--stills` for a quick preview sheet)
- `queue.py`: assigns posting times and captions; state is kept in `state.json`
- `STORY_GUIDE.md`: the story format and content rules
- `DAILY.md`: what the daily scheduled run does
- `stories/`: every story that has been made, plus `index.json`
- `web/`: the three.js scene code (base.js from Seasons 1–2, plus engine.js)
