# Talk Cards: architecture of every layer

Updated 9 Dec 2026 (PT). Diagram: `docs/architecture-diagram.svg` / `.png` (updated copy of the layer diagram; the original is kept as `docs/architecture-diagram-original.*`).

Talk Cards is a static, plain-JavaScript offline PWA (classic scripts, no modules, no network calls after load). It is served from a sub-path `/talk/` with relative URLs, and the service worker is registered with scope `./` only. All user data (settings, friends, log, trained sounds, trained movements, hero voice) stays on the device in `localStorage` (`talkcards.v1`) and IndexedDB (`talkcards`).

## Layer table

| Layer | What it does | Plugs into | Offline / online | Pack (size) |
|---|---|---|---|---|
| **Communication core** | 100 symbol cards in 3 columns (Everyday, Happy Times, Important & Emergency), 8 pinned emergency cards in fixed order, tap = speaks + expands, Speak button, two-tap confirm for Call 911 / Call Mom, Friends list, pain map, pinch/ctrl-wheel/button zoom, welcome + welcome video, Help guide, download page | Centre of everything | **Offline** (service worker precache; ZIP works from `file://`) | **Core**: folder about 10.3 MB, ZIP 8.6 MB |
| **Sound training** | Records the learner's own sounds (getUserMedia), MFCC features, DTW nearest-neighbour, top-3 guesses with Confirm / Correct, confirmed samples added back; numbers 1–20 trainable | Core (guess → card expanded, highlighted, spoken) | **Offline** (mic permission needed) | Core |
| **Number reader** | Numbers 1–20 grid plus reader 0–999,999,999,999; word MP3s chained (trimmed silence) | Core / Learn | Offline | Core |
| **Colour-mixing lessons** | Red/yellow/blue, plus sign, C–E–G chime, blend, result drops into box | Core / Learn | Offline | Core |
| **Movement (input layer)** | Pose + hand landmarks (MediaPipe Tasks Vision, local), 10 s examples (3–5 per card), landmarks only stored (never video), normalised + velocity features, sliding-window DTW, "no movement" rejection, waits for a window covering the movement, rejects "too close to call", top 3, per-movement sensitivity, camera indicator; emergency cards still need two taps | Core | Offline after first use (pack cached by SW on first enable). Not available from `file://` | **Optional camera pack** `camera/` 32 MB (not in ZIP) |
| **Eye gaze / blink / tilt / switch (input layer)** | 9-point gaze calibration (ridge regression), dwell 0.5–3 s with fill ring, bigger targets in gaze mode; long-blink and head-tilt switches; one-switch auto scan or two-switch scan, adjustable speed, optional sound/voice per item | Core | Offline (camera pack needed for gaze/blink/tilt). Webcam gaze is approximate | Camera pack for face features; switch in core |
| **Caregiver view** | PIN-protected, live panel of what the learner is saying/pointing at, Confirm / Correct / Speak, activity log with email (mailto) / print export, alerts (alarm, flash, vibrate, remote notification; each toggleable). Same device, or a second phone paired by QR / copy-paste over WebRTC (no servers, no STUN; **same Wi-Fi needed**) | Core, emergencies | Offline on the same device / same Wi-Fi. Pairing across networks is not supported | Core |
| **Learning / lessons** | Caregiver lessons (one step per screen, Listen, auto-pause, Next / Say it again, Show me, "Step 3 of 8"), 13-chapter tour, welcome video | Core, Play | Offline | Core (optional tour MP4 not produced) |
| **Play layer** | Dino game (teach Dino your sounds), superhero avatar builder, tokens, missions, treasures, mystery tokens with world-pin hooks (`?token=`, `postMessage`) | Core and lessons | Offline | Core |
| **Superhero narrator** | Avatar voice changer (4 power voices, WebAudio chain), recorded lines become the narrator, pitch-style effect on default narration | Feeds every spoken output of the core | Offline | Core |
| **Blind / low-vision module** | Seeing-eye camera guide, object recognition, 44 offline recipes, outdoor navigation with steady-hold trigger, education lessons A–E, press-once-to-hear | Narrator (spoken output), core emergency two-press | Offline by default; online options are stubs, off | **Separate add-on** `/workspace/talk-app-blind/module/` (blind-layer.js 157 KB); seeing-eye vision pack 21.9 MB (ZIP 16.2 MB). **Not yet merged into `talk/`** |
| **Hearing-impaired layer** | Visual-only alerts: flashing edges + **pulsing bell icon** + vibration; live captions for everything spoken, adjustable caption size; **"Say it again"** button under the captions replays the last phrase or narration; sign-language clip slots on expanded core cards (empty, no invented signs); hearing profile in first-run setup (sound and words / captions only / captions + vibration / visual flash only) | Core (cards and emergency), captions | Offline | Core; sign clips would be an optional pack |
| **Elderly-friendly tier** (settings overlay) | Larger fonts, slower speech, simpler menus (hides Learn and Play in the nav, zoom level/reset, "How it works" buttons; keeps Talk, Help, Grown-ups, Needs, one-button help), warm high-contrast scheme. **Each part is separately toggleable** in Grown-ups → Seeing, hearing and comfort. Setup answer "An older adult" turns all four on. `?mode=family` also turns them on | Settings overlay across all layers | Offline | Core |
| **Age tiers** (settings overlay) | Toddler 1.5–4 (bigger rounded cards), 5–12, teen/adult | Settings overlay | Offline | Core |
| **Platform** | Offline PWA, manifest (`start_url`/`scope` `./`), icons, service worker (cache-first, versioned, camera pack cached on first use, range requests for audio), download page + ZIP | Everything | Offline | Core ZIP 8.6 MB; full folder with camera pack about 51.7 MB |

## Storage and privacy
- No accounts, no analytics, no third-party scripts or CDNs.
- Camera: only landmark numbers are stored (IndexedDB `moves`); video is shown live and never saved or sent.
- Privacy note in the app: "This app is free. It works without the internet. It collects no personal data, has no accounts and no tracking, and nothing you type or say leaves your device."

## Empty slots (nothing invented)
- **Badge videos** (science award, 20 kindness tokens): searched the box filesystem, Google Drive, Dropbox, Box, YouTube (TubeAlfred: out of credits; yt-dlp on @DrMagic: no results) and memory. Not found. Slots `media/badge-science.mp4`, `media/badge-kindness.mp4` are empty; the app shows a still image and text.
- **Sign-language clips**: 31 slots, all empty. Cards: medication, bathroom, help, doctor, call911, callmom, dressing, bath, pain, headache, sick, thirsty, hungry, tired, scared, stop, playball, walk, swimming, outside, fishing, hello, goodbye, yes, no, more, alldone, hug, iloveyou, jenny, tom.

## Entry URLs
- `/talk/` main app; `?mode=kids` (opens Play); `?mode=family` (large, warm, simple); `?mode=caregiver` (caregiver phone); `?token=CODE` (mystery token); `/talk/download/` download page.
