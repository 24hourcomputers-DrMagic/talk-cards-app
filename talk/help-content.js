/* Written instructions for the helptheworld.online accessibility layer. Two layers per section:
   grown-ups (full detail) and kids (big coloured blocks). Plain words, one idea per sentence. */
window.TALK_HELP_HTML = (function () {
  function sec(title, adult, kid, open) {
    return '<details' + (open ? ' open' : '') + '><summary>' + title + '</summary><div class="adultlayer"><p><b>For grown-ups</b></p>' + adult + '</div>' +
      '<p><b>For kids</b></p><div class="kidlayer">' + kid + '</div></details>';
  }
  function k(color, text) { return '<span class="kb-' + color + '">' + text + '</span>'; }
  var h = '';
  h += sec('👋 About this app', 
    '<p class="big-tag">Designed to understand anyone who has a hard time communicating</p><p class="kicker adult-only">Coming to a disability near you.</p>' +
    '<p>Talk Cards is a free app. It helps people who cannot speak, or find speaking hard, say what they need and want. It is for young children from about 18 months, older children, adults and older adults.</p>' +
    '<p><b>Brought to you by The Very Best Company.</b> We\'re trying to do things that help the world. Making a small difference one click at a time. <a href="https://theverybestcompany.com" target="_blank" rel="noopener">Made by The Very Best Company</a></p>' +
    '<p class="demo-note">🔒 This app is free. It works without the internet. It collects no personal data, has no accounts and no tracking, and nothing you type or say leaves your device.</p>' +
    '<p><a class="big dl" href="download/talk-offline.zip" download>⬇️ Download free app (works offline)</a></p>',
    k('green', '🆓 Free') + k('blue', '📴 Works offline') + k('yellow', '🔒 Private') + k('red', '🗣️ Helps you talk'), true);
  h += sec('🆘 Basic needs come first',
    '<p>The first job of this app is basic needs. Teach these before colours, games or other words.</p><ul><li>Medicine, bathroom, help, doctor, call 911, call Mom, dressing and bath are pinned at the top of the red column, in that order.</li><li>Then: pain (sharp or dull, then where), headache, sick, thirsty, hungry, tired, scared, stop, too loud, allergy, lost and more.</li><li>Teach in the real moment. When the learner is thirsty, press Thirsty together, then give a drink right away.</li><li>Always respond, even in practice. This builds trust.</li><li>Move on to other words when the learner can use thirsty, hungry, pain and help.</li></ul>',
    k('red', '💊 Medicine') + k('red', '🚽 Bathroom') + k('red', '✋ Help') + k('red', '🩺 Doctor') + k('red', '📞 Call'));
  h += sec('📞 Call buttons and safety',
    '<p>Call 911 and Call Mom need <b>two taps</b>. The first tap shows a big ✅ and ❌. The second tap on ✅ opens the phone dialer. If nobody taps, it stops by itself after 5 seconds.</p><p>A grown-up sets Mom\'s name and number in Grown-ups → Friends and contacts.</p>' +
    '<p class="demo-note">⚠️ Safety: this app does not replace emergency services. In a real emergency, use your phone\'s own emergency dialer. Tell the people on the contact buttons that they may get calls from the app.</p>',
    k('green', '✅ Yes = call') + k('red', '❌ No = stop') + k('yellow', '⏱️ 5 seconds'));
  h += sec('🧑‍🏫 Trainer guide',
    '<ol><li><b>Set up.</b> Answer the three start questions. Set the PIN, Mom\'s number and friends in Grown-ups.</li><li><b>Pick the first cards.</b> Start with 3 to 5 needs: thirsty, hungry, bathroom, help, pain.</li><li><b>Record.</b> In Grown-ups → Train sounds, record the learner\'s own sound for a card, 3 to 5 times. Do the same for movements if they use them.</li><li><b>Confirm.</b> When the app guesses, press ✅ if right. If wrong, pick the right card. Each yes teaches the app.</li><li><b>Daily routine.</b> 10 to 15 calm minutes a day. Use cards in real life: meals, bath, bedtime, outings.</li></ol><p>The best trainer speaks the language the learner is learning, and is someone they trust.</p>',
    k('blue', '1️⃣ Set up') + k('green', '2️⃣ Pick cards') + k('orange', '3️⃣ Record') + k('yellow', '4️⃣ Confirm') + k('purple', '5️⃣ Every day'));
  h += sec('🧒 Learner guide (hearing)',
    '<p>Tap a picture. It says the words. Tap 🔊 How it works on any column to hear help. Make your own sound and press 🎤 Listen. The app guesses. A grown-up says yes or picks the right card.</p>',
    k('yellow', '👆 Tap a picture') + k('green', '🔊 It talks') + k('blue', '🎤 Make your sound') + k('orange', '⭐ Yay!'));
  h += sec('🤟 Learner guide (deaf or hard of hearing, visual first)',
    '<p>Pick a hearing profile in the start questions or in Grown-ups: captions only, captions + vibration, or visual flash only.</p><ul><li>Every spoken line appears as big text (captions). Change the size in Grown-ups.</li><li>Alerts and notifications flash the screen edges, pulse, and vibrate instead of making sounds.</li><li>Cards show the words in large text so others can read them.</li><li>Sign-language clips: each core card has a clip slot. Clips are shown only when verified clips are added. Until then it says “clip coming”.</li></ul>',
    k('yellow', '👀 Look') + k('blue', '💬 Read the words') + k('red', '⚡ Flash = look now') + k('green', '📳 Buzz'));
  h += sec('🪜 When it is not working yet (fallbacks)',
    '<ul><li><b>Break it into smaller steps.</b> Show one card, then two.</li><li><b>Switch to touch.</b> If sounds are hard, tap or point.</li><li><b>Eye gaze.</b> Look at a card and hold the look.</li><li><b>Switch access.</b> A big button, a key, a blink or a head tilt.</li><li><b>Gestures and movements.</b> Train a movement for a card.</li><li>Keep sessions short and happy. Stop before the learner is tired.</li></ul>',
    k('orange', '🐢 Go slow') + k('green', '👆 Touch') + k('blue', '👀 Eyes') + k('purple', '🔘 Button') + k('yellow', '🙋 Move'));
  h += sec('🎨 The dual-level learning model',
    '<p><b>Level One: First Blocks (from about 18 months).</b> Big coloured blocks. One colour at a time: red, then blue, yellow, green. Any touch is celebrated. The colour-mixing game (Learn): touch two of red, yellow and blue. A plus sign, a chime, a swirl, and the new colour drops into the box. Blue + yellow = green. Red + yellow = orange. Red + blue = purple.</p>' +
    '<p><b>Level Two: Growing Steps (start at any age).</b></p><ul><li><b>Stage A (about 1.5 to 3):</b> shapes and first needs, 10 to 20 words, one card at a time.</li><li><b>Stage B (3 to 5):</b> two-word talking, 30 to 60 words, simple matching puzzles.</li><li><b>Stage C (5 to 8):</b> short sentences, 100 to 200 words, question words.</li><li><b>Stage D (8 to 12):</b> building independence, 300+ words, own phrases.</li><li><b>Stage E (teens and adults):</b> full voice, open vocabulary, quick phrases for school, work and doctors.</li></ul><p>Every page has two layers: details for grown-ups, and big blocks with a big Next arrow for kids.</p>',
    k('red', '🟥 Red') + k('yellow', '🟨 Yellow') + k('blue', '🟦 Blue') + k('green', '🟦 + 🟨 = 🟩'));
  h += sec('🌈 The colour code',
    '<p>The strip at the bottom of each card shows the word type, like the Fitzgerald key used in many symbol tools.</p>',
    k('yellow', '🟨 People') + k('green', '🟩 Actions') + k('orange', '🟧 Things') + k('blue', '🟦 Describing words') + k('purple', '🟪 Questions') + k('red', '🟥 Important') + k('pink', '🩷 Social words'));
  h += sec('🎤 Sound training',
    '<p>Grown-ups → Train sounds. Pick a card or a number (1 to 20). Press Record and let the learner make <b>their own sound</b>. Do 3 to 5 samples. In Talk, press 🎤 Listen. The app shows its best 3 guesses. Confirm or correct. Confirmed sounds are added, so it gets better. Sounds stay on this device.</p><p>Tips: a quiet room helps. Sounds that are very different are easiest. If two sounds get mixed up, record more samples of each.</p>',
    k('blue', '🎤 Make your sound') + k('green', '✅ Yes!') + k('yellow', '🔁 Again'));
  h += sec('🙋 Movement training (camera)',
    '<ul><li><b>Light:</b> face a window or lamp. Avoid bright light behind the learner.</li><li><b>Framing:</b> show the whole upper body: head, shoulders, arms and hands.</li><li><b>Same spot:</b> seat the learner in the same place each time.</li><li><b>Distinct movements:</b> pick movements that look different (pat tummy vs. wave).</li><li><b>Examples:</b> record 3 to 5 examples of 10 seconds, on different days.</li><li><b>Relabel:</b> delete a movement and record it again if it gets confused.</li><li><b>Too similar?</b> Make one bigger, use one hand vs. two, or add a hand shape.</li><li><b>Sensitivity:</b> each movement has a slider. Higher = easier to trigger.</li><li><b>Privacy:</b> only body and hand dots are saved. Video is never stored or sent.</li></ul><p>The camera pack (about 33 MB) loads the first time you turn it on and is then kept for offline use.</p>',
    k('yellow', '💡 Good light') + k('blue', '🪑 Same seat') + k('green', '🙋 Do your move') + k('orange', '🔁 3 to 5 times'));
  h += sec('👀 How I choose: eyes, switches, blinks',
    '<p><b>Eye gaze:</b> Grown-ups → How I choose → Eyes → Calibrate. Look at each red dot. Then look at a card and hold the look until the ring fills. Hold time: 0.5 to 3 seconds. Webcam eye gaze is rough, so cards get bigger and ▲ ▼ page buttons appear.</p>' +
    '<p><b>Switch scanning:</b> one switch = automatic scanning. The app lights up each column, then each row, then each card. Press when the right one is lit. Two switches = Space moves, Enter chooses. Set the scan speed. Turn on a tick sound or a voice for each item.</p>' +
    '<p><b>Switches can be:</b> any key, a tap anywhere, a Bluetooth switch (it sends a key), a long blink, or a head tilt (left = next, right = choose). Set the long-blink length so normal blinks are ignored.</p>',
    k('blue', '👀 Look and hold') + k('purple', '🔘 Press when lit') + k('green', '😑 Long blink') + k('orange', '↔️ Tilt'));
  h += sec('🧑‍🍼 Caregiver view, pairing and alerts',
    '<p><b>Same device:</b> Grown-ups (PIN) → Caregiver view. It shows what the learner is pointing at or trying to say, the top guesses, and Confirm, Correct and Speak buttons, plus a recent activity log (stored only here).</p>' +
    '<p><b>Second phone (no internet):</b> both devices on the same local Wi-Fi. Open the app on the caregiver phone with <code>?mode=caregiver</code>. On the learner device: Grown-ups → Pair → Make my code. Scan or paste it on the caregiver phone, then send the answer code back. No servers are used.</p>' +
    '<p><b>Alerts:</b> pain, help, doctor, 911 and other emergency cards make a loud alarm, flash and vibrate. A paired caregiver phone gets an alert with sound, vibration and a notification if allowed. Turn each one on or off in Grown-ups → Alerts. Calls still need two taps.</p>' +
    '<p>Step-by-step help: press <b>🧑‍🍼 Caregiver lessons</b> at the top of this page.</p>',
    k('orange', '📋 See what they say') + k('green', '✅ Confirm') + k('blue', '✏️ Correct') + k('red', '🔔 Alert'));
  h += sec('👵 Older adults and families',
    '<p>Open the app with <code>?mode=family</code> for parents helping kids, or kids helping older family members. It turns on large text, warm high-contrast colours, simpler menus, a slower voice, and the needs column first. Each part can be turned on or off in Grown-ups.</p><p>Age tiers: toddler (1.5 to 4), child (5 to 12), teen and adult.</p>',
    k('orange', '🔠 Big text') + k('yellow', '🐢 Slow voice') + k('red', '🆘 Needs first'));
  h += sec('🦕 Kids layer: Dino, my hero, badges',
    '<p><b>Dino game:</b> Dino asks for a need. The child makes their sound, like “woo woo woo” for hungry. Dino saves it as a training sample and dances.</p><p><b>My hero:</b> build a superhero (colours, cape, symbol, name). Record your voice and pick a power voice. Your hero can be the narrator.</p><p><b>Badges:</b> use 5 different cards for the Science Award. Use Happy Times or friend cards 3 times for 20 Kindness Tokens. Missions give treasures. Mystery tokens come from sample world pins. Rewards never show during or right after an emergency card.</p><p>Open with <code>?mode=kids</code> to start here.</p>',
    k('green', '🦕 Dino') + k('blue', '🦸 My hero') + k('yellow', '🏅 Badges') + k('purple', '🎁 Mystery tokens'));
  h += sec('📲 Install and offline',
    '<p><b>Phone:</b> open the app address, then use the browser menu: “Add to Home screen” (Android) or Share → “Add to Home Screen” (iPhone). After the first visit it works offline.</p><p><b>Computer:</b> press the install icon in the address bar, or download the ZIP, unzip it, and open <b>index.html</b>. (Camera features need the app opened from a web address or installed.)</p>',
    k('blue', '📲 Add to home screen') + k('green', '📴 Works offline'));
  return h;
})();
