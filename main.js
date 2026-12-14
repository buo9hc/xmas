(() => {
  "use strict";

  // Natural pixel sizes of the assets and the neck anchor of each body (fractions of the body image),
  // measured from the PNG alpha channels when the assets were exported.
  const IMG = {
    tree: { w: 1095, h: 1348 },
    star: { w: 395, h: 400 },
    gifts: { w: 1100, h: 439 },
    ornament: [null, { w: 209, h: 300 }, { w: 213, h: 300 }, { w: 213, h: 300 }, { w: 212, h: 300 },
      { w: 273, h: 300 }, { w: 284, h: 300 }, { w: 192, h: 300 }, { w: 233, h: 300 }],
  };

  // Cartoon bodies (assets/bodies/<name>.webp). neckX/neckY: centre and top of the neck stub, neckH:
  // length of the bare neck down to the collar, all as fractions of the image; measured from the images.
  // heightScale: girls are drawn a little shorter than boys.
  const BODIES = {
    "girl-1": { w: 550, h: 1100, neckX: 0.5145, neckY: 0.0036, neckH: 0.0727, heightScale: 0.89 },
    "girl-2": { w: 523, h: 1100, neckX: 0.5163, neckY: 0.0036, neckH: 0.0491, heightScale: 0.89 },
    "boy-1": { w: 544, h: 1100, neckX: 0.4945, neckY: 0.0036, neckH: 0.0600, heightScale: 1 },
    "boy-2": { w: 526, h: 1100, neckX: 0.5057, neckY: 0.0036, neckH: 0.0618, heightScale: 1 },
  };

  // A face is drawn this wide relative to its body image (before the person's headScale).
  const FACE_TO_BODY = 0.51;

  // Head sway of each character (left, right): different speeds so they never move in sync.
  const SWAY = [{ dur: "2.6s", delay: "0s", amp: "6deg" }, { dur: "3.1s", delay: "-1.2s", amp: "5deg" }];

  // Ornament hang points on the tree (fractions of the tree image), chosen to sit inside the
  // silhouette and away from the tree's own three bows. id = ornament_<id>.webp
  // 1 burgundy ball, 2 rust ball, 3 olive ball, 4 camel ball, 6 rocking horse, 7 pinecone, 8 bell
  const ORNAMENTS = [
    { id: 1, fx: 0.44, fy: 0.22 },
    { id: 4, fx: 0.57, fy: 0.36 },
    { id: 2, fx: 0.35, fy: 0.41 },
    { id: 8, fx: 0.67, fy: 0.49 },
    { id: 3, fx: 0.47, fy: 0.54 },
    { id: 6, fx: 0.27, fy: 0.66 },
    { id: 7, fx: 0.58, fy: 0.66 },
    { id: 1, fx: 0.80, fy: 0.63 },
  ];

  // Two layouts in design units; the stage is scaled to fit the viewport.
  const LAYOUTS = {
    landscape: {
      W: 1600, H: 900,
      title: { cx: 1190, top: 34, w: 720, size: 84 },
      tree: { cx: 640, bottom: 865, h: 740, ornamentW: 0.077, giftsW: 0.70 },
      // People stand side by side from `left`; `height` is a full-size body; `gap` is their overlap.
      people: { left: 915, bottom: 880, height: 360, gap: 24 },
    },
    // Portrait: characters stand beside the tree on the right and may overlap it.
    portrait: {
      W: 900, H: 1700,
      title: { cx: 450, top: 120, w: 860, size: 92 },
      tree: { cx: 420, bottom: 1560, h: 1000, ornamentW: 0.077, giftsW: 0.70 },
      people: { left: 492, bottom: 1620, height: 450, gap: 30 },
    },
  };

  // Cache-busting: GitHub Pages serves every file with max-age=600, so asset URLs carry the version
  // given to main.js (index.html loads it as main.js?v=...).
  const V = new URL(document.currentScript.src).searchParams.get("v") || "";
  const asset = (name) => `assets/${name}` + (V ? `?v=${V}` : "");

  const $ = (sel, root = document) => root.querySelector(sel);
  const px = (el, props) => { for (const k in props) el.style[k] = props[k] + "px"; };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const stage = $("#stage");
  const treeWrap = $("#tree");
  const ornamentLayer = $(".ornaments", treeWrap);
  const sparkleLayer = $(".sparkles", treeWrap);

  // Settings from config.js (with safe defaults if a value is missing).
  const CFG = window.CARD_CONFIG || {};
  if (CFG.title) {
    $(".greeting h1").textContent = CFG.title;
    document.title = CFG.title;
  }

  // Build the two characters: a cartoon body plus a photo-sticker head.
  const people = (CFG.people || []).slice(0, 2).map((p, i) => {
    const el = document.querySelectorAll(".person")[i];
    const bodyName = p.body in BODIES ? p.body : (i === 0 ? "girl-1" : "boy-1");
    const body = BODIES[bodyName];
    $(".body", el).src = asset(`bodies/${bodyName}.webp`);
    const headImg = $(".head", el);
    headImg.alt = p.alt || "";
    headImg.addEventListener("load", layout);      // the head's size is only known once it has loaded
    headImg.src = asset(String(p.head || "").replace(/^assets\//, ""));
    return {
      el, body, headImg,
      faceWidth: p.faceWidth || 0.6,
      chinX: p.chinX ?? 0.5,
      headScale: p.headScale || 1,
      sway: SWAY[i],
    };
  });

  // Build ornaments and sparkles once; their positions are set in layout().
  const ornamentEls = ORNAMENTS.map((o, i) => {
    const img = new Image();
    img.src = asset(`ornament_${o.id}.webp`);
    img.alt = "";
    img.className = "ornament";
    img.style.setProperty("--dur", (1.0 + (i % 4) * 0.18).toFixed(2) + "s");
    img.style.setProperty("--delay", (-i * 0.37).toFixed(2) + "s");
    img.style.setProperty("--amp", (12 + (i % 3) * 4) + "deg");
    ornamentLayer.appendChild(img);
    return img;
  });

  const SPARKLES = 9;
  const sparkleEls = Array.from({ length: SPARKLES }, (_, i) => {
    const s = document.createElement("span");
    s.className = "sparkle";
    s.style.setProperty("--d", (-(i * 1.8) / SPARKLES).toFixed(2) + "s");
    sparkleLayer.appendChild(s);
    return s;
  });

  function setupPerson(person, left, bottom, fullHeight) {
    const { el, body, headImg } = person;
    const bodyH = fullHeight * body.heightScale;
    const bodyW = bodyH * body.w / body.h;
    // Head size comes from the face, so stickers with ears, hats or long hair still match the body.
    const faceW = FACE_TO_BODY * bodyW * person.headScale;
    const headW = faceW / person.faceWidth;
    const ratio = headImg.naturalWidth ? headImg.naturalHeight / headImg.naturalWidth : 1.6;
    const headH = headW * ratio;
    // The sticker is cut at the jaw, so the chin rests on the collar: the head overlaps the bare
    // cartoon neck (neckY + neckH) plus the sticker's white outline (~0.6% of the body height).
    const overlap = (body.neckY + body.neckH + 0.006) * bodyH;
    const neckTop = headH - overlap;              // distance from the wrapper top to the body's top edge
    const wrapH = bodyH + neckTop;
    px(el, { left, top: bottom - wrapH, width: bodyW, height: wrapH });
    px(headImg, { left: body.neckX * bodyW - person.chinX * headW, top: 0, width: headW, height: headH });
    headImg.style.setProperty("--dur", person.sway.dur);
    headImg.style.setProperty("--delay", person.sway.delay);
    headImg.style.setProperty("--amp", person.sway.amp);
    return bodyW;
  }

  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const L = vw / vh < 0.9 ? LAYOUTS.portrait : LAYOUTS.landscape;
    const scale = Math.min(vw / L.W, vh / L.H);
    px(stage, { width: L.W, height: L.H, left: (vw - L.W * scale) / 2, top: (vh - L.H * scale) / 2 });
    stage.style.transform = `scale(${scale})`;

    // Greeting
    const g = $(".greeting");
    px(g, { left: L.title.cx - L.title.w / 2, top: L.title.top, width: L.title.w });
    $("h1", g).style.fontSize = L.title.size + "px";

    // Tree box
    const t = L.tree;
    const tw = t.h * IMG.tree.w / IMG.tree.h;
    px(treeWrap, { left: t.cx - tw / 2, top: t.bottom - t.h, width: tw, height: t.h });

    // Star sits on the tip, its cone overlapping the top of the tree.
    const starH = t.h * 0.15, starW = starH * IMG.star.w / IMG.star.h;
    const starTop = -starH * 0.78;
    px($(".star", treeWrap), { left: tw / 2 - starW / 2, top: starTop, width: starW, height: starH });
    const starCy = starTop + starH * 0.45;
    const raysD = starH * 2.6;
    px($(".rays", treeWrap), { left: tw / 2 - raysD / 2, top: starCy - raysD / 2, width: raysD, height: raysD });
    px(sparkleLayer, { left: tw / 2 - raysD / 2, top: starCy - raysD / 2, width: raysD, height: raysD });
    sparkleEls.forEach((s, i) => {
      const a = (i / SPARKLES) * Math.PI * 2 + 0.4;
      const r = raysD * (0.28 + 0.14 * ((i * 7) % 3) / 2);
      s.style.left = raysD / 2 + Math.cos(a) * r + "px";
      s.style.top = raysD / 2 + Math.sin(a) * r + "px";
      s.style.setProperty("--s", (starH * (0.12 + 0.06 * (i % 3))).toFixed(1) + "px");
    });

    // Ornaments hang from their string tops.
    const ow = tw * t.ornamentW;
    ornamentEls.forEach((el, i) => {
      const o = ORNAMENTS[i], n = IMG.ornament[o.id];
      const w = ow * n.w / 210;
      px(el, { left: o.fx * tw - w / 2, top: o.fy * t.h, width: w, height: w * n.h / n.w });
    });

    // Gifts at the base, slightly in front of the lowest branches.
    const gw = tw * t.giftsW, gh = gw * IMG.gifts.h / IMG.gifts.w;
    px($(".gifts", treeWrap), { left: tw / 2 - gw / 2, top: t.h - gh + t.h * 0.015, width: gw, height: gh });

    // Characters side by side, the second one slightly overlapping the first.
    let x = L.people.left;
    for (const person of people) {
      x += setupPerson(person, x, L.people.bottom, L.people.height) - L.people.gap;
    }

    snow.resize(vw, vh);
  }

  // ---------- Falling snow on two canvases (behind and in front of the scene) ----------
  const flakeImgs = [1, 2, 3, 4].map((i) => { const im = new Image(); im.src = asset(`snow_${i}.webp`); return im; });

  function makeLayer(canvas, opts) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, flakes = [];
    const spawn = (anyY) => {
      const crystal = Math.random() < opts.crystalRatio;
      const size = crystal ? opts.crystal[0] + Math.random() * (opts.crystal[1] - opts.crystal[0])
                           : opts.dot[0] + Math.random() * (opts.dot[1] - opts.dot[0]);
      return {
        x: Math.random() * w,
        y: anyY ? Math.random() * h : -size - Math.random() * 40,
        size, crystal,
        img: flakeImgs[(Math.random() * flakeImgs.length) | 0],
        vy: (opts.speed[0] + Math.random() * (opts.speed[1] - opts.speed[0])) * (0.6 + size / 20),
        sway: 10 + Math.random() * 25,
        phase: Math.random() * Math.PI * 2,
        freq: 0.4 + Math.random() * 0.8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 1.2,
        alpha: opts.alpha[0] + Math.random() * (opts.alpha[1] - opts.alpha[0]),
      };
    };
    return {
      resize(vw, vh) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = vw; h = vh;
        canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const target = Math.round(Math.max((vw * vh) / opts.areaPerFlake, opts.minCount) * (reducedMotion ? 0.3 : 1));
        while (flakes.length < target) flakes.push(spawn(true));
        flakes.length = target;
      },
      step(dt, t) {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#faf8f3";
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.vy * dt;
          f.rot += f.vr * dt;
          const x = f.x + Math.sin(t * f.freq + f.phase) * f.sway;
          if (f.y > h + f.size) { flakes[i] = spawn(false); continue; }
          ctx.globalAlpha = f.alpha;
          if (f.crystal && f.img.complete && f.img.naturalWidth) {
            ctx.save();
            ctx.translate(x, f.y);
            ctx.rotate(f.rot);
            ctx.drawImage(f.img, -f.size / 2, -f.size / 2, f.size, f.size);
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(x, f.y, f.size / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      },
    };
  }

  const back = makeLayer($("#snow-back"), {
    areaPerFlake: 5200, minCount: 160, crystalRatio: 0.25, dot: [2, 5], crystal: [7, 12],
    speed: [22, 45], alpha: [0.45, 0.8],
  });
  const front = makeLayer($("#snow-front"), {
    areaPerFlake: 16000, minCount: 45, crystalRatio: 0.45, dot: [4, 8], crystal: [12, 20],
    speed: [45, 80], alpha: [0.75, 1],
  });
  const snow = { resize(vw, vh) { back.resize(vw, vh); front.resize(vw, vh); } };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05) * (reducedMotion ? 0.4 : 1);
    last = now;
    const t = now / 1000;
    back.step(dt, t);
    front.step(dt, t);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", layout);
  layout();
  requestAnimationFrame(frame);
})();
