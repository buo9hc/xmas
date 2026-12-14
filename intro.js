(() => {
  "use strict";

  const intro = document.getElementById("intro");
  const canvas = document.getElementById("burst");
  if (!intro || !canvas) return;

  const V = new URL(document.currentScript.src).searchParams.get("v") || "";
  const asset = (name) => `assets/${name}` + (V ? `?v=${V}` : "");
  const load = (name) => { const im = new Image(); im.src = asset(name); return im; };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Sprites that burst out of the present.
  const flakes = [1, 2, 3, 4].map((i) => load(`snow_${i}.webp`));
  const gifts = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => load(`gift_${i}.webp`));
  const baubles = [1, 2, 4, 8].map((i) => load(`ornament_${i}.webp`));

  const tagText = (window.CARD_CONFIG || {}).introTag;
  if (tagText) intro.querySelector(".tag").textContent = tagText;

  let opened = false;

  // Gift tag: swings on the beats of the waiting music while it plays (see audio.js);
  // otherwise a CSS swing at the same tempo (one side per beat).
  const swing = intro.querySelector(".tag-swing");
  const audio = window.CardAudio;
  const TAG_AMPLITUDE = 8;                         // degrees each side
  if (audio) swing.style.setProperty("--swing-period", (2 * audio.beatInterval).toFixed(3) + "s");
  function syncTag() {
    if (opened) return;
    const pos = audio && audio.beatPosition();
    if (pos === null || pos === undefined) {
      swing.classList.remove("synced");
    } else {
      swing.classList.add("synced");
      swing.style.rotate = (TAG_AMPLITUDE * Math.cos(Math.PI * pos)).toFixed(2) + "deg";
    }
    requestAnimationFrame(syncTag);
  }
  if (!reducedMotion) requestAnimationFrame(syncTag);

  function open() {
    if (opened) return;
    opened = true;
    swing.classList.remove("synced");
    swing.style.rotate = "";
    if (audio) audio.onOpen();
    intro.classList.add("opening");
    document.body.classList.remove("intro-active");

    if (reducedMotion) {
      setTimeout(() => intro.classList.add("gone"), 450);
      return;
    }
    // The burst starts as the bow pops (after its short "pull" squash).
    setTimeout(burst, 120);
    setTimeout(() => intro.classList.add("gone"), 1400);
  }

  intro.addEventListener("click", open);
  intro.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
  });
  intro.focus({ preventScroll: true });

  function burst() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Origin: the bow, where the ribbons cross (38% down, see --cy in style.css).
    const ox = vw / 2, oy = vh * 0.38;
    const unit = Math.max(Math.min(vw, vh) / 800, 0.75);   // scale speeds and sizes with the screen (floor for phones)
    const parts = [];
    const add = (n, make) => { for (let i = 0; i < n; i++) parts.push(make(i, n)); };
    const rnd = (a, b) => a + Math.random() * (b - a);

    // Gifts and baubles: heavy, fly out and fall with gravity.
    add(16, (i, n) => {
      const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
      const sp = rnd(700, 1250) * unit;
      const isGift = i % 4 !== 3;
      return {
        img: isGift ? gifts[i % gifts.length] : baubles[i % baubles.length],
        x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 450 * unit,
        g: 1700 * unit, drag: 0.6, size: (isGift ? rnd(56, 92) : rnd(40, 58)) * unit,
        rot: rnd(-0.5, 0.5), vr: rnd(-6, 6), life: rnd(1.5, 1.9), age: 0, sprite: true,
      };
    });
    // Snow: light, bursts wide then drifts.
    add(70, () => {
      const a = rnd(0, Math.PI * 2);
      const sp = rnd(250, 1050) * unit;
      const crystal = Math.random() < 0.55;
      return {
        img: flakes[(Math.random() * flakes.length) | 0], crystal,
        x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150 * unit,
        g: 260 * unit, drag: 2.2, size: (crystal ? rnd(14, 30) : rnd(5, 11)) * unit,
        rot: rnd(0, Math.PI), vr: rnd(-3, 3), life: rnd(1.6, 2.4), age: 0, sprite: crystal,
      };
    });

    let last = performance.now();
    function tick(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, vw, vh);
      let alive = 0;
      for (const p of parts) {
        p.age += dt;
        if (p.age >= p.life) continue;
        alive++;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const t = p.age / p.life;
        ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        if (p.sprite && p.img.complete && p.img.naturalWidth) {
          const w = p.size, h = w * p.img.naturalHeight / p.img.naturalWidth;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.drawImage(p.img, -w / 2, -h / 2, w, h);
          ctx.restore();
        } else {
          ctx.fillStyle = "#faf8f3";
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alive) requestAnimationFrame(tick);
      else canvas.remove();
    }
    requestAnimationFrame(tick);
  }
})();
