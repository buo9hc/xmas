// Sound for the card, using the Web Audio API so loops are gapless and the main music can be
// scheduled after the tap (iOS only lets a page start sound from inside a user gesture).
//
//   waiting    loops while the present is still wrapped; the gift tag swings on its beats
//   transition plays once when the present is opened
//   main       starts when the transition sound ends and loops from then on
//
// Browsers block sound until the visitor interacts with the page, so the waiting music may not
// start by itself. The sound button (top right) starts it; tapping the present unlocks sound too.
(() => {
  "use strict";

  const AC = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById("sound");
  const music = (window.CARD_CONFIG || {}).music || {};
  if (!AC || !button || !music.waiting) {
    if (button) button.hidden = true;
    return;
  }

  const V = new URL(document.currentScript.src).searchParams.get("v") || "";
  const withVersion = (path) => path + (V ? `?v=${V}` : "");

  const FADE_OUT = 0.25;      // s, waiting music fades out when the present is opened
  const MAIN_FADE_IN = 0.6;   // s, main music fades in after the transition sound
  // The three files are peak-normalised to about -1 dBFS, so they play at the same gain.
  const VOLUME = { waiting: 1, transition: 1, main: 1 };

  const ctx = new AC();
  const master = ctx.createGain();
  master.connect(ctx.destination);

  const buffers = {};
  function load(name) {
    if (!music[name]) return Promise.resolve(null);
    if (!buffers[name]) {
      buffers[name] = fetch(withVersion(music[name]))
        .then((r) => { if (!r.ok) throw new Error(`${music[name]}: HTTP ${r.status}`); return r.arrayBuffer(); })
        .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
        .catch((err) => { console.warn("Sound file could not be loaded:", err.message || err); return null; });
    }
    return buffers[name];
  }
  ["waiting", "transition", "main"].forEach(load);

  let phase = "waiting";          // waiting -> opened
  let muted = false;
  let current = null;             // { name, source, gain, startedAt }

  function play(name, { loop = false, when = ctx.currentTime, fadeIn = 0 } = {}) {
    return load(name).then((buffer) => {
      if (!buffer) return null;
      const gain = ctx.createGain();
      gain.connect(master);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(gain);
      const start = Math.max(when, ctx.currentTime);
      if (fadeIn) {
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(VOLUME[name], start + fadeIn);
      } else {
        gain.gain.value = VOLUME[name];
      }
      source.start(start);
      return { name, source, gain, startedAt: start, buffer };
    });
  }

  function stop(track, fade) {
    if (!track) return;
    const t = ctx.currentTime;
    track.gain.gain.cancelScheduledValues(t);
    track.gain.gain.setValueAtTime(track.gain.gain.value, t);
    track.gain.gain.linearRampToValueAtTime(0, t + fade);
    track.source.stop(t + fade + 0.05);
  }

  function startWaiting() {
    if (phase !== "waiting" || current) return;
    current = { name: "waiting", pending: true };
    play("waiting", { loop: true }).then((track) => {
      if (phase !== "waiting") { stop(track, 0); return; }
      current = track;
      render();
    });
  }

  // Called by intro.js when the present is opened (inside the tap, so sound is allowed).
  function onOpen() {
    phase = "opened";
    ctx.resume();
    if (current && current.source) stop(current, FADE_OUT);
    current = null;
    const t0 = ctx.currentTime + 0.05;
    play("transition", { when: t0 }).then((chime) => {
      const mainAt = t0 + (chime ? chime.buffer.duration : 0);
      return play("main", { loop: true, when: mainAt, fadeIn: MAIN_FADE_IN });
    }).then((track) => { current = track; render(); });
    render();
  }

  // ---------- Sound button ----------
  const playing = () => ctx.state === "running" && !muted && !!current;
  function render() {
    const on = playing() || (phase === "opened" && ctx.state === "running" && !muted);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    button.classList.toggle("on", on);
  }

  button.addEventListener("click", (e) => {
    e.stopPropagation();                       // the button must not open the present
    if (ctx.state !== "running" || muted) {
      muted = false;
      master.gain.setValueAtTime(1, ctx.currentTime);
      ctx.resume().then(() => {
        if (phase === "waiting") startWaiting();
        render();
      });
    } else {
      muted = true;
      master.gain.setValueAtTime(0, ctx.currentTime);
      render();
    }
  });
  button.addEventListener("keydown", (e) => e.stopPropagation());   // Enter/Space stay on the button

  // Any interaction unlocks sound for later (the tap on the present then plays the transition).
  const unlock = () => { if (ctx.state === "suspended" && !muted) ctx.resume().then(render); };
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });

  // Pause while the tab is hidden.
  let resumeOnShow = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { resumeOnShow = ctx.state === "running"; ctx.suspend(); }
    else if (resumeOnShow) ctx.resume().then(render);
  });

  // Try to start the waiting music straight away; browsers that block it leave the context suspended.
  ctx.resume().catch(() => {}).finally(() => {
    if (ctx.state === "running") startWaiting();
    render();
  });
  ctx.onstatechange = render;

  // ---------- Beat sync for the gift tag ----------
  // waitingBeats: beat times (s) in the waiting music. The tag reaches the end of its swing on every
  // beat, alternating sides; between beats it moves along a cosine, so it stays smooth.
  const beats = (music.waitingBeats || []).slice().sort((a, b) => a - b);
  function beatPosition() {
    if (!current || current.name !== "waiting" || !current.source || ctx.state !== "running" || beats.length < 2) return null;
    const dur = current.buffer.duration;
    const elapsed = ctx.currentTime - current.startedAt;
    if (elapsed < 0) return null;
    const loop = Math.floor(elapsed / dur);
    const t = elapsed - loop * dur;
    const n = beats.length;
    // Find the beat interval containing t; the list wraps around the end of the loop.
    let i = n - 1;
    for (let k = 0; k < n; k++) { if (beats[k] > t) { i = k - 1; break; } }
    let a, b, index;
    if (i < 0) { a = beats[n - 1] - dur; b = beats[0]; index = loop * n - 1; }
    else if (i === n - 1) { a = beats[n - 1]; b = beats[0] + dur; index = loop * n + n - 1; }
    else { a = beats[i]; b = beats[i + 1]; index = loop * n + i; }
    return index + (t - a) / (b - a);
  }

  function medianInterval() {
    if (beats.length < 2) return 0.6;
    const d = beats.slice(1).map((b, i) => b - beats[i]).sort((x, y) => x - y);
    return d[d.length >> 1];
  }

  const state = () => ({ context: ctx.state, track: current && current.name, muted, phase,
    startedAt: current && current.startedAt, now: ctx.currentTime });

  window.CardAudio = { onOpen, beatPosition, beatInterval: medianInterval(), state };
})();
