// Card settings: edit this file to make the card yours. See README.md for the full guide.
window.CARD_CONFIG = {
  // Greeting shown on the main scene.
  title: "Merry Christmas",

  // Text on the gift tag of the opening screen.
  introTag: "Tap to open",

  // The two characters, left to right. Each one is a cartoon body with a photo-sticker head.
  people: [
    {
      // Sticker image: a transparent PNG or WebP of a head, cut at the chin.
      // Make one from any photo with tools/make_sticker.py, which also prints the two numbers below.
      head: "assets/heads/person-1.webp",
      faceWidth: 0.556,   // width of the face / width of the sticker image (0-1)
      chinX: 0.458,       // horizontal position of the chin in the sticker (0 = left edge, 1 = right edge)
      headScale: 1,       // make the head bigger (e.g. 1.1) or smaller (e.g. 0.9)
      body: "girl-1",     // one of: "girl-1", "girl-2", "boy-1", "boy-2" (see assets/bodies/)
      alt: "Girl wearing bunny ears",
    },
    {
      head: "assets/heads/person-2.webp",
      faceWidth: 0.693,
      chinX: 0.448,
      headScale: 1,
      body: "boy-1",
      alt: "Boy wearing glasses",
    },
  ],

  // Music. Browsers only allow sound after the visitor interacts with the page, so the waiting
  // music starts when they press the sound button (or by itself where the browser allows it).
  music: {
    waiting: "assets/audio/waiting.mp3",       // loops until the present is opened
    transition: "assets/audio/chime.mp3",      // plays once while the present unwraps
    main: "assets/audio/main.mp3",             // starts when the transition sound ends, then loops
    // Beat times (seconds) of the waiting music, so the gift tag swings in time with it.
    // If you change the waiting music, regenerate them with: python tools/detect_beats.py <file>
    waitingBeats: [
        0.836, 1.370, 1.904, 2.461, 2.995, 3.553, 4.133, 4.667, 5.224, 5.759,
        6.339, 6.920, 7.500, 8.081, 8.661, 9.242, 9.845, 10.472, 11.076, 11.656,
        12.237, 12.817, 13.375, 13.978, 14.582, 15.209, 15.906, 16.602, 17.206, 17.833,
        18.437, 19.040, 19.644, 20.271, 20.875, 21.478, 22.082, 22.709, 23.313, 23.940,
        24.543, 25.147, 25.797, 26.401, 27.005, 27.585, 28.189,
    ],
  },
};
