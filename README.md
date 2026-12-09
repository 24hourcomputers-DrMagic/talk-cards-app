# Talk Cards (free, offline, accessible picture-card app)

Brought to you by The Very Best Company. Making a small difference one click at a time. We're trying to do things that help the world.
*Designed to understand anyone who has a hard time communicating.* **Coming to a disability near you.**

## What's here
- `talk/`: the app, ready to copy to `/talk/` on a website (relative URLs; its own `index.html`, `manifest.json`, `sw.js` with scope `./`).
- `talk/download/index.html`: download page. `talk/download/talk-offline.zip`: offline ZIP (unzip, open `talk-cards/index.html`, works from `file://`).
- `tools/`: build scripts (`build.py` writes `sw.js`, the ZIP and `download-meta.js`; `gen_audio.py` makes the MP3s).
- `tests/`: Playwright suites (`test_main.py`, `test_sound.py`, `test_camera.py`, `test_file.py`, `test_audit.py`), number-reader unit test (`numbers.test.js`), Whisper branding check, reading-level check.
- `ARCHITECTURE.md` and `docs/architecture-diagram.*`: every layer, what it plugs into, offline/online, pack.
- `screenshots-review/`: screenshots.

## Entry URLs (for the webmaster)
| URL | What |
|---|---|
| `/talk/` | Main app |
| `/talk/?mode=kids` | Kids mode: opens Play (Dino, hero). No money/donation words; the kicker is hidden |
| `/talk/?mode=family` | Family / older-adult mode: large text, warm colours, simple menus, bigger cards, opens on Important |
| `/talk/?mode=caregiver` | Caregiver phone: pair with the learner device by QR or copy-paste (same Wi-Fi, no servers) |
| `/talk/?token=CODE` | Adds a mystery token (world-pin hook; also `postMessage({type:'talkcards-token', code})`) |
| `/talk/download/` | Download page |

## Rebuild
```
cd tools && python3 build.py
```
