# xmas

An animated Christmas card for the web. It opens as a wrapped present, with music and a gift tag
swinging to the beat; tapping it unwraps the present, with a chime, into a snowy scene with a
twinkling star, swinging ornaments, a looping song and two cartoon characters whose
photo-sticker heads sway.

Live demo: https://buo9hc.github.io/xmas/

It is a plain static site (HTML, CSS, JavaScript and images, no build step), so it runs on
GitHub Pages or any static host. You can make it yours by swapping in your own sticker heads.

## Make your own card

### 1. Copy the project

On GitHub, click **Use this template** → **Create a new repository**.
If you don't see that button, fork the repository or download it as a ZIP.

### 2. Make a sticker for each person

A sticker is a transparent image of a head, cut at the chin, with a white outline. The
easiest way to make one is the included tool, which takes any photo:

```sh
python3 -m venv .venv
. .venv/bin/activate                  # Windows: .venv\Scripts\activate
pip install -r tools/requirements.txt

python tools/make_sticker.py photo-of-anna.jpg assets/heads/person-1.webp
python tools/make_sticker.py photo-of-ben.jpg  assets/heads/person-2.webp
```

The tool removes the background, cuts the head along the jawline (the cartoon body supplies
the neck), adds the outline, adjusts the colours to match the card and prints three lines to
paste into `config.js`:

```text
      head: "assets/heads/person-1.webp",
      faceWidth: 0.556,
      chinX: 0.458,
```

The first run downloads two models, about 470 MB in total. Tested with Python 3.13.

Useful options:

| Option | When to use it |
| --- | --- |
| `--face N` | The photo shows several people. The tool lists the faces it found; `0` is the leftmost. |
| `--hair-to-chin` | Long hair: keeps the hair beside the cheeks down to the chin. Without it, the cut is level with the jaw, which removes collars and shoulders. |
| `--crop x0,y0,x1,y1` | Someone else's hair or shoulder still shows in the sticker: keep only this box of the photo (in photo pixels). |
| `--no-grade` | Keep the photo's own colours. |
| `--height N` | Output height in pixels (default 700). |

Tips for a good result: one person per photo, facing the camera, face clearly visible, hair not
covering the chin, a background that differs from hair and skin.

**Made your sticker in another app?** Save it as a transparent PNG or WebP with the bottom edge
at the chin (no neck), then let the tool measure it:

```sh
python tools/make_sticker.py --measure my-sticker.png
```

### 3. Edit `config.js`

```js
window.CARD_CONFIG = {
  title: "Merry Christmas",      // the greeting on the scene
  introTag: "Tap to open",       // the text on the gift tag
  people: [
    {
      head: "assets/heads/person-1.webp",
      faceWidth: 0.556,          // printed by make_sticker.py
      chinX: 0.458,              // printed by make_sticker.py
      headScale: 1,              // 1.1 = 10% bigger head, 0.9 = 10% smaller
      body: "girl-1",            // "girl-1", "girl-2", "boy-1" or "boy-2"
      alt: "Anna",               // read out by screen readers
    },
    { /* the second person, same fields */ },
  ],
};
```

The four bodies are in `assets/bodies/`. The first person stands on the left.

### 4. Change the music (optional)

Three sounds are set in the `music` part of `config.js`:

| Setting | Plays |
| --- | --- |
| `waiting` | in a loop while the present is still wrapped |
| `transition` | once, while the present unwraps |
| `main` | from the end of the transition sound, in a loop |

`waitingBeats` lists the beat times of the waiting music so the gift tag swings in time with it.
If you change the waiting music, regenerate the list and paste it into `config.js`:

```sh
pip install librosa
python tools/detect_beats.py assets/audio/waiting.mp3
```

Give the three files the same peak level, or one will sound much quieter than the others. This
is how the included files were made (cut, then raised or lowered so each peaks at about -1 dBFS):

```sh
ffmpeg -i chimes.mp3 -t 3 -af "volume=16.9dB,afade=t=out:st=2.5:d=0.5" -b:a 128k assets/audio/chime.mp3
ffmpeg -i song.mp3 -af volumedetect -f null -    # shows max_volume; raise by (-1 - max_volume) dB
```

Browsers do not let a page play sound before the visitor interacts with it. Where the waiting
music cannot start by itself, the sound button in the top-right corner starts it; tapping the
present also turns sound on, so the chime and the song still play. The same button mutes and
unmutes the card at any time.

### 5. Preview it

Serve the folder and open it in a browser (sound needs this; opening `index.html` directly
shows the card without music):

```sh
python3 -m http.server 8000           # then open http://localhost:8000
```

Check both a wide window and a phone-sized one: the card has a landscape and a portrait layout.

### 6. Publish with GitHub Pages

1. Run `./bump-version.sh` (see below), then commit and push.
2. In your repository: **Settings** → **Pages** → **Build and deployment** → **Deploy from a
   branch**, branch `main`, folder `/ (root)` → **Save**.
3. After a minute or two the card is live at `https://<your-user>.github.io/<repository>/`.

Your stickers are public once the card is published, so only use photos of people who agreed.

## Updating a published card

GitHub Pages lets browsers keep files for 10 minutes. So that visitors get your new stickers
straight away, every file is loaded with a version number (`?v=...`). Run this before each
commit that changes the card:

```sh
./bump-version.sh
```

The page itself can still be cached for up to 10 minutes; reloading shows the new version.

## Project structure

```text
index.html            page structure
config.js             your settings: texts, stickers, bodies
style.css             layout and animations
main.js               the scene: layout, ornaments, sticker placement, falling snow
intro.js              the wrapped-present opening and the unwrap burst
audio.js              music: waiting loop, transition sound, main loop, sound button, beat sync
bump-version.sh       stamps a new cache-busting version into index.html
assets/heads/         sticker heads (replace these)
assets/bodies/        the four cartoon bodies
assets/audio/         waiting.mp3, chime.mp3, main.mp3
assets/               tree, star, ornaments, gifts, bow, snowflakes
tools/make_sticker.py photo → sticker, and the config values
tools/detect_beats.py music file → beat times for the gift tag
```

## Accessibility

The present opens with a tap, a click, or Enter or Space on the keyboard. With
"reduce motion" turned on in the system settings, the card fades instead of bursting, and the
animations slow down. The sound button is a labelled toggle ("Turn sound on" / "Turn sound off") that
works with the keyboard; music pauses while the tab is hidden.

## Credits

The illustrations were generated with OpenAI image models through Codex and then edited (flat
style, palette, transparency). The heading font is [Pacifico](https://fonts.google.com/specimen/Pacifico)
from Google Fonts (SIL Open Font License). The demo stickers show the authors; please replace
them with your own.

Music:

- Waiting loop: "Jingle Bells", from the YouTube Audio Library.
- Transition: the first 3 seconds of "Wind Chimes", from the YouTube Audio Library.
- Main loop: "Jingle Bells" by Kevin MacLeod (incompetech.com).

The audio files carry no licence information. Before publishing, check the licence and any
required attribution for each track: the YouTube Audio Library shows them next to every track,
and Kevin MacLeod's licence terms are on incompetech.com. Add the attribution text they ask for
to this section and, if required, to the page.
