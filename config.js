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
};
