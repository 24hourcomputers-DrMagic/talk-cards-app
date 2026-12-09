/* Media slots. Award videos: Dr. Magic's existing production animations were searched for (box files, Google Drive,
   Dropbox, Box, YouTube) and not found, so the slots are empty. Add a file and set its path here; nothing else changes.
   Sign-language clips: empty slots for the core vocabulary until verified clips are supplied. Do not invent signs. */
window.TALK_MEDIA = {
  badges: {
    science: { video: null, poster: null, slot: 'media/badge-science.mp4', captions: "You've unlocked the science award!" },
    kindness: { video: null, poster: null, slot: 'media/badge-kindness.mp4', captions: "You've been awarded 20 kindness tokens!" }
  },
  signs: {
    medication: null, bathroom: null, help: null, doctor: null, call911: null, callmom: null, dressing: null, bath: null,
    pain: null, headache: null, sick: null, thirsty: null, hungry: null, tired: null, scared: null, stop: null,
    playball: null, walk: null, swimming: null, outside: null, fishing: null, hello: null, goodbye: null, yes: null, no: null,
    more: null, alldone: null, hug: null, iloveyou: null, jenny: null, tom: null
  }
};
