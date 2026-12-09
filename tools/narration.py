# -*- coding: utf-8 -*-
"""All spoken narration and lesson text. Kid text aims for grade 2-3, adult text for grade 5-6."""
BRAND = "This free app is brought to you by The Very Best Company. We're trying to do things that help the world, making a small difference one click at a time."
TAG = "It's designed to understand anyone who has a hard time communicating."
KICKER = "Coming to a disability near you."

WELCOME_VIDEO = [  # (caption, scene) - narration is the captions joined
 ("Welcome, and congratulations!", "confetti"),
 ("You just downloaded a free app made to help you be understood.", "phone"),
 ("It's designed to understand anyone who has a hard time communicating.", "people"),
 ("Coming to a disability near you.", "kicker"),
 ("Tap pictures, make your own sounds, use a movement, or use your eyes,", "inputs"),
 ("and this app will help say what you mean.", "speak"),
 ("It works without the internet, and nothing you do leaves your device.", "offline"),
 ("Brought to you by The Very Best Company.", "brand"),
 ("We're trying to do things that help the world, making a small difference one click at a time.", "world"),
 ("Let's get started together.", "start"),
]

NARR = {
 "welcome": "Hello, and welcome to Talk Cards! " + TAG + " " + KICKER + " " + BRAND + " Here is how it works. Tap any picture card. It says its words out loud and opens to show more. Tap it again to close it. The red column is for important needs, like help, pain and the bathroom. They are always at the top. Pinch with two fingers, or press the big plus and minus buttons, to make the cards bigger. Press How it works on any column to hear more. Press the Help pin at the edge of the screen for the full guide. Let's start!",
 "how-everyday": "This is the Everyday column. It has cards for your day, like wake up, brush teeth, coat, and cold feet. It also has choices, like this one, that one, more, and all done. Tap a card to say it. It also opens to show notes for grown-ups. " + BRAND,
 "how-happy": "This is the Happy Times column. It has fun things to ask for, like play ball, go for a walk, swimming, and fishing. The Friends List has your friends. Tap a friend to ask to see them or play with them. Grown-ups can add new friends. " + BRAND,
 "how-important": "This is the Important and Emergency column. These cards come first. Medicine, bathroom, help, doctor, call 911, and call Mom are always at the top. To call, tap the card. Then tap the big green check to say yes. If you wait five seconds, it stops by itself. In a real emergency, use the phone's own emergency dialer. " + BRAND,
 "help-intro": "Welcome to the guide. " + TAG + " " + KICKER + " " + BRAND + " This app is free. It works without the internet. It collects no personal data, has no accounts and no tracking, and nothing you type or say leaves your device. Each part of this guide has two layers. The top layer is for grown-ups, with full details. The bottom layer is for kids, with big colored blocks.",
 "how-learn": "Welcome to Learn. Play the color game: touch two colors and watch them mix. Blue and yellow make green! Try the numbers from one to twenty. You can also type any number, and the app will read it out loud.",
 "how-train": "This is sound training. A grown-up picks a card. The learner makes their own sound for it, three to five times. The app saves the sound on this device only. Then, in Talk mode, the app listens. It shows its best three guesses. Press yes if it is right, or pick the right card. Every yes helps the app learn.",
 "how-dino": "Hi! I'm Dino! I want to learn your sounds. When I ask for something, make your special sound. I will remember it. Ready? Let's play!",
 "how-hero": "Make your own superhero! Pick colors, a cape, a symbol, and a name. Then record your voice. Pick a power voice, like Mighty or Rocket. Your hero voice can tell you how the app works. Finish missions to win tokens and treasures!",
 "how-movement": "This is movement training. The camera watches a movement, like patting the tummy for hungry. Record the same movement three to five times. The app keeps only dots for the body and hands, never the video. Then, when the learner makes that movement, the app shows its best guess and says it.",
 "how-access": "This is How I choose. You can tap, use a switch, use your eyes, or blink. With a switch, the app lights up each column, then each card. Press the switch when the right one lights up. With eyes, look at a card and hold your look until the ring fills up.",
 "how-caregiver": "This is the caregiver view. It shows what the learner is trying to say. You see the best guesses. Press Confirm if it is right. Press Correct to pick the right card. Press Speak to say it out loud. Emergency cards make a loud alarm, so you know right away.",
 "download-page": "Talk Cards. A free app. " + TAG + " " + KICKER + " It helps people who cannot speak, including young children from about eighteen months, say what they need and want. They use picture cards and their own sounds, with a trainer to guide them. Basic needs come first. There are three columns: Everyday, Happy Times, and Important and Emergency. Cards are tiny cartoons with words under them. Tap to open them. Pinch to zoom. Audio help is everywhere. Contact buttons need two taps to call. There is a color mixing game and badges to earn. It is one hundred percent free. It works without the internet. There are no accounts, no tracking, and nothing leaves your device. To get it, press Download free app, or press Open the app now, then add it to your home screen. Brought to you by The Very Best Company. We're trying to do things that help the world. Making a small difference one click at a time.",
 "dino-ask": "Can you make your sound for this?",
 "dino-yay": "Yay! Great sound! I saved it!",
 "dino-again": "Let's try again. Make your sound now!",
 "dino-match": "I think you said this!",
 "confirm-911": "Call 911? Tap the green check to call.",
 "confirm-mom": "Call Mom? Tap the green check to call.",
 "cancelled": "Okay, cancelled.",
 "badge-science": "You've unlocked the science award!",
 "badge-kindness": "You've been awarded twenty kindness tokens!",
 "token": "You found a token!",
 "mystery": "Ooh! A mystery token from a world pin!",
 "mission": "Mission complete! Great job!",
 "setup": "Hi! Let's set up. Three easy questions. Who is using the app? How do you choose? And which voice do you like?",
 "listen-now": "I'm listening. Make your sound now.",
 "record-now": "Recording. Make your sound now.",
 "mix-bluyel": "Blue and yellow make green!",
 "mix-redyel": "Red and yellow make orange!",
 "mix-redblu": "Red and blue make purple!",
 "col-red": "Red", "col-yellow": "Yellow", "col-blue": "Blue",
 "pain-sharp": "It's a sharp pain.", "pain-dull": "It's a dull, aching pain.",
}
for part in ["head", "tummy", "mouth", "ear", "chest", "back", "arm", "leg"]:
    NARR["pain-" + part] = "My %s hurts." % part

TOUR = [  # chapter key, title, scene emoji list, narration (20-40 s)
 ("cards", "Phrase cards", "🃏🗣️🔍", "Talk Cards has one hundred picture cards in three columns. Everyday is for your day. Happy Times is for fun and friends. Important and Emergency is for big needs. Each card is a tiny cartoon with a word under it. Tap a card and it speaks. It also opens to show the full sentence, an example sound, and a note for grown-ups. Pinch, or press plus and minus, to make cards bigger."),
 ("colors", "Color mixing", "🟥🟨🟦", "In Learn, try the color game. Touch two colors, one after the other. A plus sign pops up. You hear a happy chime. The colors swirl together. The new color drops into your treasure box. Blue and yellow make green. Red and yellow make orange. Red and blue make purple."),
 ("numbers", "Numbers", "1️⃣2️⃣3️⃣", "Numbers live in Learn too. Tap the numbers one to twenty to hear them. Grown-ups can train a sound for each number. You can also type any whole number, like sixty-six or six hundred twenty-one. The app writes it in words and reads it out loud."),
 ("needs", "Needs and emergency", "🆘💊🚽", "Basic needs come first. The red column always starts with medicine, bathroom, help, doctor, call 911, call Mom, dressing, and bath. Pain asks if it is sharp or dull, then where it hurts. Calls need two taps, so they do not happen by mistake. The app does not replace emergency services. In a real emergency, use the phone's own emergency dialer."),
 ("sound", "Sound training", "🎤〰️✅", "Many learners have their own sounds. In Train, a grown-up picks a card. The learner makes their sound three to five times. The app saves it on this device only. In Talk mode, press Listen. The app shows its best three guesses. Press yes to confirm, or pick the right card. Each yes makes the app smarter."),
 ("movement", "Movement", "🙋📷🔵", "Some learners use movements. Turn on Movement in Train. The camera watches the learner make a movement, like patting the tummy for hungry. Record it three to five times. The app keeps only dots for the body and hands. Video is never saved or sent. Later, the app spots the movement and opens the matching card."),
 ("gaze", "Eye gaze", "👀⭕", "Some learners use their eyes. In How I choose, pick Eyes. First, look at each dot to calibrate. Then look at a card and keep looking. A ring fills up, and the card is picked. Grown-ups can change how long the look takes. Webcam eye gaze is rough, so cards get bigger in this mode."),
 ("switch", "Switch input", "🔘➡️", "Some learners use a switch. A switch can be any key, a tap anywhere, a Bluetooth button, a long blink, or a head tilt. The app lights up each column, then each row, then each card. Press the switch when the right one lights up. You can set the speed, or use two switches: one to move and one to pick."),
 ("caregiver", "Caregiver view", "🧑‍🍼📋🔔", "The caregiver view is for grown-ups. It shows what the learner is trying to say, with the best guesses. Press Confirm, Correct, or Speak. A second phone can join over the same home Wi-Fi with a code, with no internet. Emergency cards sound a loud alarm, flash, and buzz, so a helper knows right away."),
 ("dino", "Dino game", "🦕🎵", "Dino mode is a game for kids. Dino asks for something, like I'm hungry. The child makes their sound, like woo woo woo. Dino saves it as a training sample, and does a happy dance. It uses the same learning as Train, just more fun."),
 ("hero", "Superhero avatar", "🦸🎙️⭐", "Kids can build a superhero. Pick colors, a cape, a symbol, and a name. Record your voice and add a power voice, like Mighty or Rocket. Your hero voice can be the narrator. Missions, tokens, treasures, and mystery tokens help your hero power up."),
 ("badges", "Badges and tokens", "🏅🪙", "Badges cheer kids on. Use five different cards to unlock the Science Award. Use Happy Times or friend cards three times to earn twenty Kindness Tokens. Badges never show during or right after an emergency card."),
 ("privacy", "Offline and privacy", "📴🔒", "Talk Cards works without the internet. It collects no personal data. There are no accounts and no tracking. Sounds, movements, friends, and settings stay on this device. You can download the free offline copy from the Help guide. " + BRAND),
]

LESSONS = [  # caregiver lessons: (title, [(picture emoji, step text), ...])
 ("Open the caregiver view", [("⚙️", "Press the Grown-ups button at the top."), ("🔢", "Type your PIN. The first PIN is 1 2 3 4."), ("🧑‍🍼", "Press Caregiver view."), ("📋", "A panel opens. It shows what the learner is doing.")]),
 ("Read what they are saying", [("👀", "Look at the big box at the top of the panel."), ("🃏", "It shows the card the learner picked or tried."), ("🥇", "Below it are the best three guesses."), ("🕘", "The list at the bottom shows what happened before.")]),
 ("Confirm", [("✅", "If the guess is right, press Confirm."), ("🗣️", "The app says the words out loud."), ("🧠", "The app also learns from it. Next time it guesses better.")]),
 ("Correct", [("❌", "If the guess is wrong, press Correct."), ("🃏", "Pick the right card from the list."), ("💬", "Say the right words to the learner, kindly."), ("🧠", "The app saves the fix and learns.")]),
 ("Alerts", [("🔔", "Emergency cards make a loud sound, a flash, and a buzz."), ("🏃", "Go to the learner right away."), ("🎚️", "In Grown-ups, you can turn each alert on or off.")]),
 ("Pair a second phone", [("📶", "Both phones must use the same home Wi-Fi."), ("📱", "On your phone, open the app with caregiver mode."), ("🔳", "On the learner's device, press Pair. A code appears."), ("📷", "Scan the code, or copy and paste it."), ("🔁", "Send your answer code back the same way."), ("🔗", "Now your phone shows the learner's cards live.")]),
 ("In an emergency", [("🆘", "Stay calm. Go to the learner."), ("📞", "Use the phone's own emergency dialer to call 911."), ("🤕", "Use the pain cards to learn what hurts and where."), ("💛", "Stay with them and keep them safe until help comes.")]),
]
