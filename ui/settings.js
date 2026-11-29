// ---------- Design / Einstellungen ----------
const ACCENTS = { gruen: ['Grün', '#3fb950', '#2ea043'], blau: ['Blau', '#4c8dff', '#2f6fe0'], lila: ['Lila', '#a371f7', '#8957e5'], tuerkis: ['Türkis', '#2bc4b4', '#1c9c8f'], orange: ['Orange', '#f0883e', '#cf6a22'], pink: ['Pink', '#ec6cb9', '#c94f9b'], rot: ['Rot', '#f85149', '#d03530'] };
const GRADS = { neon: ['Neon', '#3fb950', '#22c3ee'], aurora: ['Aurora', '#2bd4a4', '#7b5cff'], ozean: ['Ozean', '#2f80ff', '#22d3ee'], sunset: ['Sonnenuntergang', '#ff8a3d', '#ff3d81'], candy: ['Candy', '#ec6cb9', '#8b5cf6'], lava: ['Lava', '#f85149', '#f5a524'], galaxy: ['Galaxie', '#6d5cff', '#e04fd0'], gold: ['Gold', '#f5c542', '#e0782b'], weihnachten: ['Weihnachten', '#e5383b', '#2fa84f'], frost: ['Frost', '#8fd3ff', '#c9b8ff'] };
const accentOf = (k) => { const g = GRADS[k]; if (g) return { c1: g[1], c2: g[2], grad: true }; const a = ACCENTS[k] || GRADS.neon; return ACCENTS[k] ? { c1: a[1], c2: a[2], grad: false } : { c1: a[1], c2: a[2], grad: true }; };
const BASES = {
  dunkel: ['Dunkel', { bg0: '#101216', bg1: '#14161b', bg2: '#1a1d23', bg3: '#21252d', bg4: '#2a2f39', line: '#2a2e37' }],
  mitternacht: ['Mitternacht', { bg0: '#0a0f1e', bg1: '#0e1427', bg2: '#131a30', bg3: '#1a2340', bg4: '#232e4f', line: '#222c48' }],
  lila: ['Lila Nacht', { bg0: '#0d0916', bg1: '#120d1f', bg2: '#181229', bg3: '#211936', bg4: '#2b2145', line: '#271e3b' }],
  wald: ['Wald', { bg0: '#070e0a', bg1: '#0b1510', bg2: '#101c16', bg3: '#17271f', bg4: '#20342a', line: '#1b2a22' }],
  schwarz: ['Schwarz', { bg0: '#000000', bg1: '#060708', bg2: '#0d0f12', bg3: '#16191e', bg4: '#21252c', line: '#1b1e24' }],
};
const FONTS = { system: ['System', '"Segoe UI Variable Display", "Segoe UI", Arial, sans-serif'], rund: ['Rund', '"Trebuchet MS", "Segoe UI", sans-serif'], mono: ['Mono', '"Cascadia Code", Consolas, monospace'] };
const FX = { ribbon: 'Lichtband', aurora: 'Aurora', snow: 'Schneefall', stars: 'Sterne', waves: 'Wellen', flow: 'Farbfluss', glow: 'Leuchten', grid: 'Raster', image: 'Eigenes Bild', none: 'Keiner' };

// Schneefall auf einem Canvas; stoppt von selbst, wenn das Canvas entfernt wird
// Vulkan: ein gewundener Lavafluss an der rechten Flanke, mit dunklen Felsbrocken am Ufer
const LAVA_PATH = [[196, 14], [198, 30], [214, 34], [212, 52], [210, 70], [194, 72], [200, 92], [206, 112], [240, 112], [240, 134], [240, 156], [220, 166], [236, 202]];
function lavaPoint(pts, u) {                              // beliebig viele kubische Bezier-Abschnitte
  const n = (pts.length - 1) / 3, f = Math.min(n - 1e-9, u * n), seg = Math.floor(f), k = f - seg, o = seg * 3, m = 1 - k;
  const [a, b, c, d] = [pts[o], pts[o + 1], pts[o + 2], pts[o + 3]];
  return [m * m * m * a[0] + 3 * m * m * k * b[0] + 3 * m * k * k * c[0] + k * k * k * d[0],
          m * m * m * a[1] + 3 * m * m * k * b[1] + 3 * m * k * k * c[1] + k * k * k * d[1]];
}
const LAVA_ROCKS = (() => {                               // feste Felsbrocken links und rechts des Flusses
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = [];
  for (let u = 0.06; u < 0.97; u += 0.07 + rnd() * 0.07) out.push({ u, side: rnd() < 0.5 ? -1 : 1, size: 0.6 + rnd() * 1.1, off: rnd(), sides: 5 + ((rnd() * 3) | 0) });
  return out;
})();
function drawLava(ctx, w, h, t) {
  const sx = w / 380, sy = h / 202, sc = Math.min(sx, sy);
  const at = (u) => { const [x, y] = lavaPoint(LAVA_PATH, u); return [x * sx, y * sy]; };
  const width = (u) => (3 + u * 8.5) * sc;                // oben schmal, unten breit
  const normal = (u) => { const [x1, y1] = at(Math.max(0, u - 0.004)), [x2, y2] = at(Math.min(1, u + 0.004)); const l = Math.hypot(x2 - x1, y2 - y1) || 1; return [-(y2 - y1) / l, (x2 - x1) / l, (x2 - x1) / l, (y2 - y1) / l]; };
  // 1. Glutschein am Hang
  ctx.globalCompositeOperation = 'lighter';
  for (let u = 0; u <= 1; u += 0.025) {
    const [x, y] = at(u), r = width(u) * 3.2;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,90,25,0.2)'); g.addColorStop(1, 'rgba(255,40,10,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // 2. dunkles Felsufer
  ctx.fillStyle = '#2a0e0c';
  for (let u = 0; u <= 1; u += 0.003) { const [x, y] = at(u); ctx.beginPath(); ctx.arc(x, y, width(u) + 2.4 * sc, 0, 6.283); ctx.fill(); }
  // 3. flüssige Lava: Rot und Orange fließen ineinander
  for (let u = 0; u <= 1; u += 0.0025) {
    const [x, y] = at(u);
    const a = 0.5 + 0.5 * Math.sin(u * 46 - t * 2.1), b = 0.5 + 0.5 * Math.sin(u * 17 - t * 1.2 + 1.3);
    const heat = 0.35 + 0.65 * a * b;
    ctx.fillStyle = `rgb(255,${(70 + 120 * heat) | 0},${(40 + 30 * heat) | 0})`;
    ctx.beginPath(); ctx.arc(x, y, width(u), 0, 6.283); ctx.fill();
  }
  // 4. helle Schlieren, die flussabwärts wandern (längliche Flecken entlang der Strömung)
  for (let k = 0; k < 26; k++) {
    const u = ((k / 26) + t * 0.035 * (1 + (k % 3) * 0.15)) % 1;
    const [x, y] = at(u), [nx, ny, tx, ty] = normal(u), side = Math.sin(k * 2.7) * 0.55;
    const px = x + nx * width(u) * side, py = y + ny * width(u) * side;
    const len = width(u) * (1.1 + (k % 4) * 0.35), thick = width(u) * 0.28;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(ty, tx));
    ctx.globalAlpha = 0.75 * Math.sin(u * Math.PI) ** 0.4;
    ctx.fillStyle = k % 3 ? '#ffd463' : '#fff0b8';
    ctx.beginPath(); ctx.ellipse(0, 0, len, thick, 0, 0, 6.283); ctx.fill(); ctx.restore();
  }
  ctx.globalAlpha = 1;
  // 5. Felsbrocken am Ufer
  for (const rk of LAVA_ROCKS) {
    const [x, y] = at(rk.u), [nx, ny] = normal(rk.u), r = (1.6 + rk.size * 2.2) * sc * (0.7 + rk.u * 0.6);
    const d = width(rk.u) + r * 0.55;
    const bx = x + nx * d * rk.side, by = y + ny * d * rk.side;
    ctx.fillStyle = '#34130f'; ctx.beginPath();          // kantiger Stein
    for (let k = 0; k < rk.sides; k++) { const ang = k / rk.sides * 6.283 + rk.off * 6, rr = r * (0.78 + 0.32 * Math.sin(k * 2.1 + rk.off * 9)); ctx.lineTo(bx + Math.cos(ang) * rr * 1.2, by + Math.sin(ang) * rr * 0.85); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,60,0.45)'; ctx.lineWidth = 0.8 * sc; ctx.stroke();   // Glutkante zur Lava hin
    ctx.fillStyle = 'rgba(255,170,130,0.16)'; ctx.beginPath(); ctx.ellipse(bx - r * 0.3, by - r * 0.3, r * 0.45, r * 0.25, 0, 0, 6.283); ctx.fill();
  }
  // 6. Glutsee am Fuß
  const [ex, ey] = at(1), pr = 22 * sc;
  const pg = ctx.createRadialGradient(ex, ey, 0, ex, ey, pr);
  pg.addColorStop(0, 'rgba(255,170,60,0.6)'); pg.addColorStop(1, 'rgba(255,60,20,0)');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(ex, ey, pr, pr * 0.35, 0, 0, 6.283); ctx.fill();
}

// Meer: weiche, flackernde Mondspiegelung aus vielen kurzen Lichtstreifen und ruhige Wellenlichter
function drawSea(ctx, cv, w, h, t, parts) {
  const hz = parseFloat(getComputedStyle(cv.parentElement).getPropertyValue('--hz')) || h * 0.63;
  const depth = Math.max(1, h - hz), mx = w * 0.62 + 46;
  ctx.globalCompositeOperation = 'lighter';
  // weicher Grundschein unter dem Mond
  const col = ctx.createRadialGradient(mx, hz, 0, mx, hz, depth * 0.9);
  col.addColorStop(0, 'rgba(255,240,205,0.22)'); col.addColorStop(1, 'rgba(255,240,205,0)');
  ctx.save(); ctx.translate(mx, hz); ctx.scale(0.35, 1); ctx.translate(-mx, -hz); ctx.fillStyle = col; ctx.fillRect(mx - depth, hz, depth * 2, depth); ctx.restore();
  for (let y = hz + 2; y < h; y += 2.5) {
    const d = (y - hz) / depth;                          // 0 am Horizont, 1 unten
    const fade = (1 - d) ** 1.4;
    const n1 = Math.sin(y * 0.21 + t * 1.7), n2 = Math.sin(y * 0.083 - t * 1.1), n3 = Math.sin(y * 0.53 + t * 2.9);
    const width = (26 + d * 150) * (0.45 + 0.55 * (n1 * 0.5 + 0.5));
    const x = mx + n2 * (2 + d * 7) - width / 2;
    const a = fade * (0.12 + 0.45 * Math.max(0, n3) ** 2);
    if (a < 0.02) continue;
    const g = ctx.createLinearGradient(x, 0, x + width, 0);
    g.addColorStop(0, 'rgba(255,246,220,0)'); g.addColorStop(0.5, `rgba(255,246,220,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, width, 2);
  }
  for (const q of parts) {                               // Wellenlichter quer über das Wasser
    if (q.y < hz || q.y > h) { q.y = hz + 4 + Math.random() * depth; q.x = Math.random() * w; }
    q.x += Math.sin(t * 0.3 + q.p) * 0.15;
    const d = (q.y - hz) / depth, len = 14 + d * 50 * q.s;
    const a = 0.10 * (1 - d * 0.6) * Math.max(0, Math.sin(t * 0.9 * q.s + q.p));
    if (a < 0.01) continue;
    ctx.globalAlpha = a; ctx.fillStyle = '#cfe2ff'; ctx.fillRect(q.x - len / 2, q.y, len, 1);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// Kleine Teilchen für die 3D-Räume: Sterne, Glühwürmchen, Funken, Staub im Scheinwerfer
function roomParticles(cv, kind) {
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, parts = [], last = performance.now(), lastDraw = 0, shoot = null;
  const cs = getComputedStyle(document.documentElement);
  const c1 = cs.getPropertyValue('--c1').trim() || '#fff';
  const cfg = {
    stars: { n: 1 / 2600, top: 0.62, color: () => (Math.random() < 0.2 ? c1 : '#ffffff') },
    glitter: { n: 1 / 5000, top: 0.66, color: () => (Math.random() < 0.3 ? c1 : '#fff8e0') },
    rocks: { n: 1 / 60000, top: 0.05, color: () => '#6b6f86' },
    sea: { n: 1 / 9000, top: 0.66, color: () => '#ffffff' },
    lava: { n: 0, top: 0, color: () => '#fff' },
    embers: { n: 1 / 9000, top: 0, color: () => (Math.random() < 0.5 ? '#ffb347' : '#ff6a2a') },
    dust: { n: 1 / 9000, top: 0, color: () => '#ffffff' },
  }[kind] || { n: 1 / 4000, top: 0, color: () => '#fff' };
  let hz = 0, hzAt = 0;
  const horizon = (now) => { if (!hz || now - hzAt > 1000) { hzAt = now; hz = parseFloat(getComputedStyle(cv.parentElement).getPropertyValue('--hz')) || h * 0.63; } return hz; };
  const mk = (any) => ({ x: Math.random() * w, y: kind === 'stars' ? Math.random() * (hz || h * cfg.top) : any ? cfg.top * h + Math.random() * h * (1 - cfg.top) : h + 6,
    r: kind === 'stars' ? Math.random() * 1.3 + 0.3 : kind === 'rocks' ? 5 + Math.random() * 9 : kind === 'glitter' ? 0.6 + Math.random() * 1.2 : 0.8 + Math.random() * 1.6,
    rot: Math.random() * 6.3, spin: (Math.random() - 0.5) * 0.6,
    p: Math.random() * 6.3, s: 0.4 + Math.random(), vx: (Math.random() - 0.5) * 18, vy: 10 + Math.random() * 30, c: cfg.color() });
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    parts = Array.from({ length: Math.max(8, Math.round(w * h * cfg.n)) }, () => mk(true));
  };
  const draw = (now) => {
    if (!cv.isConnected) return;
    if (S.animations !== false) requestAnimationFrame(draw);
    if (now - lastDraw < 1000 / (document.hasFocus() ? 40 : 8) - 2) return;
    const t = now / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now; lastDraw = now;
    ctx.clearRect(0, 0, w, h);
    const hzNow = horizon(now);
    if (kind === 'sea') { drawSea(ctx, cv, w, h, t, parts); return; }
    if (kind === 'lava') { drawLava(ctx, w, h, t); return; }
    for (const q of parts) {
      let a;
      if (kind === 'stars') { if (q.y > hzNow - 6) { q.y = Math.random() * (hzNow - 10); } a = (0.25 + 0.75 * Math.abs(Math.sin(t * q.s + q.p))) * Math.min(1, (hzNow - q.y) / 60); }
      else if (kind === 'glitter') a = Math.max(0, Math.sin(t * q.s * 2.2 + q.p)) ** 6;
      else if (kind === 'rocks') {
        q.x += (6 + q.s * 8) * dt; q.rot += q.spin * dt; if (q.x > w + 20) { q.x = -20; q.y = Math.random() * h * 0.6; }
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = 0.85; ctx.fillStyle = '#4a4e62';
        ctx.beginPath(); for (let k = 0; k < 7; k++) { const ang = k / 7 * 6.283, rr = q.r * (0.7 + 0.3 * Math.sin(k * 2.3 + q.p)); ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(-q.r * 0.25, -q.r * 0.25, q.r * 0.35, 0, 6.283); ctx.fill(); ctx.restore();
        continue;
      } else {
        q.y -= q.vy * dt * (kind === 'dust' ? 0.25 : 1); q.x += (q.vx * 0.3 + Math.sin(t + q.p) * 8) * dt;
        if (q.y < -6) Object.assign(q, mk(false));
        a = kind === 'dust' ? 0.25 + 0.25 * Math.sin(t + q.p) : Math.min(1, q.y / h * 1.6);
      }
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = q.c;
      if (kind !== 'stars') { ctx.shadowColor = q.c; ctx.shadowBlur = kind === 'dust' ? 0 : 10; }
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
    }
    if (kind === 'stars') {
      if (!shoot && Math.random() < dt * 0.1) shoot = { x: w * (0.4 + Math.random() * 0.6), y: h * Math.random() * 0.3, l: 0 };
      if (shoot) {
        shoot.l += dt * 1.3; const x = shoot.x - shoot.l * 420, y = shoot.y + shoot.l * 180;
        const g = ctx.createLinearGradient(x, y, x + 110, y - 47); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = Math.max(0, 1 - shoot.l); ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 110, y - 47); ctx.stroke();
        if (shoot.l > 1) shoot = null;
      }
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  };
  resize(); new ResizeObserver(resize).observe(cv);
  requestAnimationFrame(draw);
}

function snowfall(cv, opt = {}) {
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, flakes = [], last = performance.now();
  const mk = (any) => ({ x: Math.random() * w, y: any ? Math.random() * h : -6, r: Math.random() * 2.3 + 0.5, s: 14 + Math.random() * 34, p: Math.random() * 6.3, a: 0.35 + Math.random() * 0.6 });
  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flakes = Array.from({ length: Math.round(w * h / (opt.density || 8000)) }, () => mk(true));
  };
  const draw = (now) => {
    if (!cv.isConnected) return;
    const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.s * dt * (0.5 + f.r / 2.5); f.x += Math.sin(t * 0.7 + f.p) * 14 * dt + 4 * dt;
      if (f.y > h + 6 || f.x > w + 6) Object.assign(f, mk(false));
      ctx.globalAlpha = f.a; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (S.animations !== false) requestAnimationFrame(draw);
  };
  resize(); new ResizeObserver(resize).observe(cv);
  requestAnimationFrame(draw);
}

// 3D-Raum auf der Startseite
const ROOMS = { synth: 'Synthwave', meer: 'Meer bei Nacht', weltraum: 'Weltraum', vulkan: 'Vulkan', buehne: 'Bühne', none: 'Aus' };
const roomStyle = () => (S.room === false ? 'none' : (ROOMS[S.roomStyle] ? S.roomStyle : 'synth'));
function lavaCracks() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let d = '';
  for (let k = 0; k < 16; k++) {
    let x = 40 + rnd() * 920, y = 0;
    const drift = (x - 500) / 500;                       // je weiter außen, desto stärker nach außen
    d += `M${x.toFixed(1)} 0`;
    while (y < 300) {
      y += 18 + rnd() * 30; x += drift * (14 + y * 0.12) + (rnd() - 0.5) * 34;
      d += ` L${x.toFixed(1)} ${Math.min(300, y).toFixed(1)}`;
      if (rnd() < 0.22) { const bx = x + (rnd() - 0.5) * 120, by = Math.min(300, y + 30 + rnd() * 40); d += ` M${x.toFixed(1)} ${y.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)} M${x.toFixed(1)} ${y.toFixed(1)}`; }
    }
  }
  return `<svg class="cracks" viewBox="0 0 1000 300" preserveAspectRatio="none"><path class="glow" d="${d}"/><path class="core" d="${d}"/></svg>`;
}
function roomHTML() {
  const st = roomStyle();
  if (st === 'synth') return '<div class="room synth"><canvas class="rp" data-p="stars"></canvas><div class="sunglow"></div><div class="sun"></div><div class="mnt back"></div><div class="mnt"></div><div class="palm l"></div><div class="palm r"></div><div class="horizon"></div><i class="floor"></i><div class="sunrefl"></div><div class="fog"></div></div>';
  if (st === 'meer') return '<div class="room meer"><canvas class="rp" data-p="stars"></canvas><div class="halo"></div><div class="moon"><i></i></div><div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div><svg class="coast" viewBox="0 0 1000 60" preserveAspectRatio="none"><path class="far" d="M0 60 L0 38 C60 30 110 22 170 28 C230 34 260 16 330 20 C400 24 430 40 520 42 L1000 46 L1000 60 Z"/><path class="near" d="M560 60 L560 50 C640 40 700 30 780 36 C850 41 900 30 1000 34 L1000 60 Z"/></svg><div class="lhbeam"></div><div class="island"></div><div class="lighthouse"></div><div class="lamp"></div><div class="water"></div><canvas class="rp" data-p="sea"></canvas><div class="horizon"></div></div>';
  if (st === 'weltraum') return '<div class="room weltraum"><div class="nebula"></div><div class="galaxy"></div><canvas class="rp" data-p="stars"></canvas><div class="ring back"></div><div class="planet"><i></i><b></b></div><div class="ring front"></div><div class="orbit"><div class="moonlet"></div></div><canvas class="rp" data-p="rocks"></canvas><div class="beam"></div><div class="pad"></div><svg class="padring" viewBox="0 0 300 56"><ellipse class="dash" cx="150" cy="28" rx="146" ry="25"/><ellipse class="dash2" cx="150" cy="28" rx="120" ry="19"/></svg></div>';
  if (st === 'vulkan') return '<div class="room vulkan"><div class="glowsky"></div><svg class="range far" viewBox="0 0 1000 120" preserveAspectRatio="none"><path d="M0 120 L0 70 L60 40 L110 66 L180 22 L240 58 L300 34 L370 72 L430 30 L500 60 L560 18 L640 64 L700 36 L780 70 L840 28 L920 62 L1000 40 L1000 120 Z"/></svg><svg class="range near" viewBox="0 0 1000 90" preserveAspectRatio="none"><path d="M0 90 L0 50 L90 24 L160 52 L250 30 L330 64 L700 66 L780 26 L860 48 L940 20 L1000 44 L1000 90 Z"/></svg><div class="smoke s1"></div><div class="smoke s2"></div><div class="smoke s3"></div><div class="crater"></div><div class="volcano"><svg viewBox="0 0 380 202" preserveAspectRatio="none"><defs><linearGradient id="vgBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a120c"/><stop offset=".35" stop-color="#1e0907"/><stop offset="1" stop-color="#090203"/></linearGradient><linearGradient id="lavaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe38a"/><stop offset=".35" stop-color="#ff8a2a"/><stop offset="1" stop-color="#c2260e"/></linearGradient><filter id="lavaBlur" x="-20%" y="-5%" width="140%" height="110%"><feGaussianBlur stdDeviation="3.5"/></filter><path id="lv1" d="M181 16 C177 48 168 76 158 102 C147 130 131 162 114 202"/><path id="lv2" d="M199 16 C204 46 215 74 227 100 C240 128 256 164 271 202"/><path id="lv3" d="M190 18 C192 52 188 86 193 118 C196 140 194 156 197 170"/></defs><path d="M0 202 C70 176 112 128 138 70 C150 42 160 24 168 15 C180 11 200 11 212 15 C220 24 230 42 242 70 C268 128 310 176 380 202 Z" fill="url(#vgBody)"/><path d="M168 15 C180 11 200 11 212 15" fill="none" stroke="#ff9a3c" stroke-width="3" opacity=".9" filter="url(#lavaBlur)"/></svg><canvas class="rp" data-p="lava"></canvas></div><div class="lavalake"></div><div class="ground"></div>' + lavaCracks() + '<div class="lavaline"></div><canvas class="rp" data-p="embers"></canvas></div>';
  if (st === 'buehne') return '<div class="room buehne"><div class="wall"></div><div class="stagefloor"></div><div class="spot a"></div><div class="spot b"></div><div class="spot c"></div><div class="curtain l"></div><div class="curtain r"></div><div class="valance"></div><div class="truss"></div><div class="lamps"></div><div class="shine"></div><div class="podium"></div><svg class="rimlights" viewBox="0 0 320 64"><ellipse class="glow" cx="160" cy="31" rx="155" ry="28"/><ellipse class="bulbs" cx="160" cy="31" rx="155" ry="28"/></svg><canvas class="rp" data-p="dust"></canvas></div>';
  return '';
}

// Horizont des Raums genau auf Fusshoehe der Figur legen (sonst ueberlappt es je nach Fenstergroesse)
let roomRO = null;
function placeRoom() {
  const room = document.querySelector('.home-l .room'), hl = document.querySelector('.home-l');
  if (!room || !hl) return;
  const sk = $('#hSkin');
  const useSkin = sk && sk.style.display !== 'none' && sk.getBoundingClientRect().height > 80;
  const ref = useSkin ? sk : document.querySelector('.home-l .launch');
  if (!ref) return;
  const r = ref.getBoundingClientRect(), h = hl.getBoundingClientRect();
  const y = useSkin ? r.bottom - h.top + hl.scrollTop - 60 : r.top - h.top + hl.scrollTop - 26;
  room.style.setProperty('--hz', Math.round(y) + 'px');
}
function watchRoom() {
  if (roomRO) roomRO.disconnect();
  const hl = document.querySelector('.home-l'); if (!hl) return;
  roomRO = new ResizeObserver(() => placeRoom()); roomRO.observe(hl);
  placeRoom();
}

// Weihnachts-Lichterkette unter der Titelleiste
function lights() {
  let el = $('#lights');
  if (!S.xmas) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'lights'; $('#titlebar').appendChild(el); window.addEventListener('resize', () => S.xmas && lights()); }
  el.innerHTML = '';
  const n = Math.ceil(innerWidth / 38);
  for (let k = 0; k < n; k++) { const b = document.createElement('i'); b.className = 'c' + (k % 4); b.style.left = (k * 38 + 15) + 'px'; b.style.animationDelay = ((k % 4) * 0.4) + 's'; el.appendChild(b); }
}

// Themen: mehrere Einstellungen mit einem Klick
const DEFAULT_THEME = 'ozean'; // Thema beim ersten Start und nach „Design zurücksetzen“
const THEMES = {
  standard: ['Standard', { accent: 'neon', base: 'dunkel', fx: 'aurora', roomStyle: 'synth', room: true, xmas: false }],
  weihnachten: ['Weihnachten', { accent: 'weihnachten', base: 'mitternacht', fx: 'snow', roomStyle: 'buehne', room: true, xmas: true }],
  synthwave: ['Synthwave', { accent: 'sunset', base: 'lila', fx: 'grid', roomStyle: 'synth', room: true, xmas: false }],
  frost: ['Frost', { accent: 'frost', base: 'mitternacht', fx: 'snow', roomStyle: 'meer', room: true, xmas: false }],
  nacht: ['Sternennacht', { accent: 'galaxy', base: 'schwarz', fx: 'stars', roomStyle: 'weltraum', room: true, xmas: false }],
  ozean: ['Ozean', { accent: 'ozean', base: 'mitternacht', fx: 'ribbon', roomStyle: 'none', room: true, xmas: false }],
  abendrot: ['Abendrot', { accent: 'sunset', base: 'lila', fx: 'ribbon', roomStyle: 'meer', room: true, xmas: false }],
  polarlicht: ['Polarlicht', { accent: 'aurora', base: 'schwarz', fx: 'ribbon', roomStyle: 'none', room: true, xmas: false }],
  wald: ['Wald', { accent: 'gruen', base: 'wald', fx: 'glow', roomStyle: 'none', room: true, xmas: false }],
  liquid: ['Liquid Glass', { accent: 'ozean', base: 'mitternacht', fx: 'aurora', roomStyle: 'none', room: true, xmas: false, glass: true, glassStyle: 'liquid' }],
};
const themeActive = (k) => Object.entries({ glassStyle: 'classic', ...THEMES[k][1] }).every(([a, b]) => (a === 'roomStyle' ? roomStyle() === b : a === 'xmas' ? !!S.xmas === b : a === 'room' ? true : a === 'glass' ? (S.glass !== false) === b : a === 'glassStyle' ? (S.glassStyle || 'classic') === b : (S[a] || { accent: 'neon', base: 'dunkel', fx: 'aurora' }[a]) === b));

let stopStars = null;
function starfield(cv) {
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, stars = [], raf = 0, shoot = null, last = performance.now();
  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(w * h / 2400);
    stars = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.5 + 0.4, p: Math.random() * 6.3, s: 0.5 + Math.random() * 1.6, c: Math.random() < 0.25 }));
  };
  const cs = getComputedStyle(document.documentElement);
  const c1 = cs.getPropertyValue('--c1').trim() || '#fff', c2 = cs.getPropertyValue('--c2').trim() || '#fff';
  const draw = (now) => {
    const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) {
      st.y -= st.r * dt * 2.2; if (st.y < -2) { st.y = h + 2; st.x = Math.random() * w; }
      const a = 0.25 + 0.75 * Math.abs(Math.sin(t * st.s + st.p));
      ctx.globalAlpha = a; ctx.fillStyle = st.c ? (st.r > 0.9 ? c1 : c2) : '#ffffff';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
    }
    if (!shoot && Math.random() < dt * 0.12) shoot = { x: Math.random() * w * 0.8 + w * 0.2, y: Math.random() * h * 0.4, l: 0 };
    if (shoot) {
      shoot.l += dt * 1.4; const len = 140, x = shoot.x - shoot.l * 600, y = shoot.y + shoot.l * 300;
      const g = ctx.createLinearGradient(x, y, x + len, y - len / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = Math.max(0, 1 - shoot.l); ctx.strokeStyle = g; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len / 2); ctx.stroke();
      if (shoot.l > 1) shoot = null;
    }
    ctx.globalAlpha = 1;
    if (S.animations !== false) raf = requestAnimationFrame(draw);
  };
  resize(); const ro = new ResizeObserver(resize); ro.observe(cv);
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

// Lichtband: weiche, fließende Seidenbänder aus vielen feinen Wellenlinien über einem Farbverlauf
function ribbons(cv) {
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, raf = 0, lastDraw = 0, lastT = 0;
  const cs = getComputedStyle(document.documentElement);
  const read = (k, d) => cs.getPropertyValue(k).trim() || d;
  const c1 = read('--c1', '#22c3ee'), c2 = read('--c2', '#7b5cff'), bg0 = read('--bg0', '#0a0f1e'), bg2 = read('--bg2', '#131a30');
  const sparks = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, p: Math.random() * 6.3, v: 0.004 + Math.random() * 0.01 }));
  // Bänder: Höhe (Anteil), Amplitude, Wellenlänge, Tempo, Linienzahl, Breite, Farbe
  const bands = [
    { y: 0.56, a: 0.09, k: 1.6, s: 0.075, n: 44, spread: 0.08, color: '#ffffff', alpha: 0.055 },
    { y: 0.61, a: 0.07, k: 2.3, s: -0.055, n: 36, spread: 0.065, color: c1, alpha: 0.065 },
    { y: 0.66, a: 0.11, k: 1.2, s: 0.04, n: 30, spread: 0.1, color: c2, alpha: 0.05 },
  ];
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const draw = (now) => {
    raf = S.animations !== false ? requestAnimationFrame(draw) : 0;
    if (raf && now - lastDraw < 1000 / (document.hasFocus() ? 50 : 10) - 2) return;
    lastDraw = now;
    const t = now / 1000, dt = lastT ? Math.min(0.1, t - lastT) : 0; lastT = t;
    // Grundverlauf: oben dunkel, unten leicht in der Akzentfarbe
    const sky = ctx.createLinearGradient(0, 0, w * 0.3, h);
    sky.addColorStop(0, bg0); sky.addColorStop(0.55, bg2); sky.addColorStop(1, c1);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    const veil = ctx.createRadialGradient(w * 0.75, h * 0.2, 0, w * 0.75, h * 0.2, Math.max(w, h) * 0.8);
    veil.addColorStop(0, 'rgba(255,255,255,0.06)'); veil.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = veil; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, 0, w, h); // etwas abdunkeln, damit Text lesbar bleibt
    // Seidenbänder
    ctx.globalCompositeOperation = 'lighter';
    const step = Math.max(4, w / 220);
    const curve = (b, f, i, x, u) => h * (b.y + b.a * Math.sin(u * 6.283 * b.k / 2 + t * b.s * 6.283)
      + b.spread * f * Math.sin(u * 3.1 + t * b.s * 2.2 + i * 0.05) + 0.025 * Math.sin(u * 9 + t * 0.4 + i * 0.12));
    for (const b of bands) {
      // weicher Lichtschein in der Bandmitte
      ctx.save(); ctx.globalAlpha = 0.18; ctx.strokeStyle = b.color; ctx.lineWidth = h * 0.035; ctx.shadowColor = b.color; ctx.shadowBlur = 40; ctx.filter = 'blur(14px)';
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step * 2) { const y = curve(b, 0, b.n / 2, x, x / w); if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke(); ctx.restore();
      // weicher Stoffkörper zwischen oberer und unterer Kante
      ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = b.color; ctx.filter = 'blur(8px)';
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step * 2) { const y = curve(b, -0.5, 0, x, x / w); if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      for (let x = w + step; x >= -step; x -= step * 2) ctx.lineTo(x, curve(b, 0.5, b.n - 1, x, x / w));
      ctx.closePath(); ctx.fill(); ctx.restore();
      // feine Fäden, zu den Rändern hin ausgeblendet
      ctx.strokeStyle = b.color; ctx.lineWidth = 1.2;
      for (let i = 0; i < b.n; i++) {
        const f = i / (b.n - 1) - 0.5;              // Position im Band
        const fade = Math.max(0, 1 - Math.abs(f) * 2) ** 1.5; // Mitte hell, Ränder weich
        ctx.globalAlpha = b.alpha * (0.25 + fade);
        ctx.beginPath();
        for (let x = -step; x <= w + step; x += step) {
          const u = x / w;
          const y = curve(b, f, i, x, u);   // Band dreht sich wie Stoff
          if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    // Glitzernde Lichtpunkte, die langsam nach oben treiben
    for (const sp of sparks) {
      sp.y -= sp.v * dt * 1.5; if (sp.y < -0.02) { sp.y = 1.02; sp.x = Math.random(); }
      ctx.globalAlpha = 0.15 + 0.35 * Math.abs(Math.sin(t * 0.8 + sp.p));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sp.x * w, sp.y * h, sp.r, 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  };
  resize(); const ro = new ResizeObserver(resize); ro.observe(cv);
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

async function renderBg() {
  const bg = $('#bg');
  if (stopStars) { stopStars(); stopStars = null; }
  const fx = S.fx || 'aurora';
  bg.className = 'fx-' + fx; bg.innerHTML = '';
  bg.style.opacity = Math.max(0.1, (S.fxStrength ?? 100) / 100);
  if (fx === 'aurora') bg.innerHTML = '<div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>';
  else if (fx === 'snow') { bg.innerHTML = '<div class="blob b1" style="opacity:.16"></div><div class="blob b2" style="opacity:.12"></div>'; const cv = document.createElement('canvas'); bg.appendChild(cv); snowfall(cv, { density: 7000 }); }
  else if (fx === 'ribbon') { const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%'; bg.appendChild(cv); stopStars = ribbons(cv); }
  else if (fx === 'waves') bg.innerHTML = '<div class="wave w1"></div><div class="wave w2"></div><div class="wave w3"></div>';
  else if (fx === 'stars') { const cv = document.createElement('canvas'); bg.appendChild(cv); stopStars = starfield(cv); bg.insertAdjacentHTML('afterbegin', '<div class="blob b1" style="opacity:.18"></div><div class="blob b2" style="opacity:.14"></div>'); }
  else if (fx === 'image') {
    let url = null; try { url = await call('bg:get', undefined, true); } catch {}
    if ((S.fx || 'aurora') !== 'image') return;
    if (url) { const d = document.createElement('div'); d.className = 'img'; d.style.backgroundImage = `url("${url}")`; d.style.filter = `blur(${S.bgBlur ?? 6}px)`; bg.appendChild(d); }
  }
}

let lastBgKey = '';
// Fensterart vom Hauptprozess: 'native', 'acrylic' (Windows 11) oder 'transparent' (rahmenlos, eigene Knöpfe)
async function setupWindowLook() {
  const look = await call('win:look', undefined, true).catch(() => 'native');
  document.body.dataset.look = look;
  if (look !== 'transparent' || $('#titlebar .wctl')) return;
  const box = document.createElement('div'); box.className = 'wctl';
  const icons = { min: '<path d="M2 6h8"/>', max: '<rect x="2" y="2" width="8" height="8" rx="1.5"/>', close: '<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>' };
  for (const [key, label, action] of [['min', 'Minimieren', 'win:minimize'], ['max', 'Maximieren', 'win:maximize'], ['close', 'Schließen', 'win:close']]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wc-' + key; b.title = label; b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">' + icons[key] + '</svg>';
    b.onclick = async () => { const r = await call(action, undefined, true).catch(() => null); if (key === 'max') document.body.classList.toggle('maxed', !!r); };
    box.append(b);
  }
  $('#titlebar').append(box);
  $('#titlebar').ondblclick = (e) => { if (!e.target.closest('button, #menubar')) box.querySelector('.wc-max').click(); };
}

// SVG-Filter für die Lichtbrechung von Liquid Glass (wird über backdrop-filter benutzt)
function ensureLiquidFilter() {
  if (document.getElementById('liquidRefract')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
  svg.innerHTML = '<filter id="liquidRefract" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="2" seed="7" result="noise"/>' +
    '<feGaussianBlur in="noise" stdDeviation="2" result="soft"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="soft" scale="38" xChannelSelector="R" yChannelSelector="G"/></filter>';
  document.body.appendChild(svg);
}
function applySettings() {
  const r = document.documentElement.style;
  const a = accentOf(S.accent || 'neon');
  r.setProperty('--accent', a.c1); r.setProperty('--accent2', a.c2);
  r.setProperty('--c1', a.c1); r.setProperty('--c2', a.c2);
  r.setProperty('--grad', `linear-gradient(135deg, ${a.c1}, ${a.c2})`);
  const b = (BASES[S.base] || BASES.dunkel)[1];
  for (const k in b) r.setProperty('--' + k, b[k]);
  r.setProperty('--font', (FONTS[S.font] || FONTS.system)[1]);
  document.body.classList.toggle('noanim', S.animations === false);
  document.body.classList.toggle('nolabels', S.railLabels === false);
  document.body.classList.toggle('glass', S.glass !== false);
  const liquid = S.glass !== false && S.glassStyle === 'liquid';
  document.body.classList.toggle('liquid', liquid);
  document.body.classList.toggle('refract', liquid && S.liquidRefract !== false);
  if (liquid) ensureLiquidFilter();
  document.body.classList.toggle('compact', !!S.compact);
  r.setProperty('--fs', (S.fontSize || 13) + 'px');
  $('#main').className = '';
  lights();
  const key = [S.fx, S.accent, S.animations, S.bgBlur, S.bgVer].join('|');
  if (key !== lastBgKey) { lastBgKey = key; renderBg(); }
  $('#bg').style.opacity = Math.max(0.1, (S.fxStrength ?? 100) / 100);
  call('win:overlay', { color: b.bg0 }, true).catch(() => {});
}
async function setS(patch) { S = await call('settings:set', patch); applySettings(); renderSettingsBody(); if (view === 'home' && ('playerName' in patch || 'showSkin' in patch || 'nameTag' in patch || 'showCape' in patch || 'animations' in patch || 'room' in patch || 'showDetails' in patch || 'roomStyle' in patch || 'showCards' in patch || 'skinActions' in patch)) renderHome(); }

let setSec = 'design', setQuery = '';
const SET_GROUPS = [
  ['Modstack', [['general', 'Allgemein'], ['design', 'Oberfläche & Design']]],
  ['Minecraft', [['defaults', 'Modpack-Standards'], ['play', 'Spielstart'], ['keybinds', 'Tastenbelegung']]],
  ['Verwaltung', [['updates', 'Updates'], ['downloads', 'Downloads'], ['data', 'Daten & Speicher'], ['about', 'Über Modstack']]],
];
const SECS = SET_GROUPS.flatMap(([group, sections]) => sections.map(([key, label]) => [key, label, group]));
function selectSetting(key) {
  setSec = key;
  setQuery = $('#snav .setsearch').value = '';
  renderSettingsBody(true);
}
function openSettings(section) {
  if (document.querySelector('dialog[open]')) return;
  if (['look', 'ui', 'home'].includes(section)) section = 'design'; // alte Namen
  if (SECS.some(([key]) => key === section)) { setSec = section; setQuery = ''; }
  const nav = $('#snav'); nav.innerHTML = '';
  const q = document.createElement('input'); q.type = 'search'; q.className = 'setsearch'; q.placeholder = 'Einstellungen suchen'; q.value = setQuery;
  q.setAttribute('aria-label', q.placeholder);
  q.oninput = () => { setQuery = q.value; renderSettingsBody(true); };
  nav.appendChild(q);
  for (const [group, sections] of SET_GROUPS) {
    const block = document.createElement('section');
    const title = document.createElement('h3'); title.textContent = group;
    block.append(title);
    for (const [key, label] of sections) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.k = key; button.textContent = label;
      if (key === 'updates') {
        const count = document.createElement('span'); count.className = 'n'; count.id = 'snavUpd';
        button.append(count);
      }
      button.onclick = () => selectSetting(key);
      block.append(button);
    }
    nav.append(block);
  }
  renderSettingsBody(true); $('#setDlg').showModal();
  (nav.querySelector('[aria-current="page"]') || q).focus();
}
$('#railSet').onclick = () => openSettings();
$('#setClose').onclick = () => $('#setDlg').close();
$('#setDir').onclick = () => call('app:openRoot');

function optRow(cur0, entries, onPick, deco) {
  const w = document.createElement('div'); w.className = 'opts';
  for (const [k, label] of entries) {
    const o = document.createElement('div'); o.className = 'opt' + (k === cur0 ? ' on' : '');
    if (deco) o.appendChild(deco(k));
    o.appendChild(document.createTextNode(label));
    o.onclick = () => onPick(k); w.appendChild(o);
  }
  return w;
}
function sec(title, text, el) {
  const s = document.createElement('div'); s.className = 'sec';
  s.innerHTML = '<h4></h4><p></p>'; s.firstChild.textContent = title; s.children[1].textContent = text || '';
  if (!text) s.children[1].style.display = 'none';
  if (el) s.appendChild(el); return s;
}
function toggleLine(label, hint, on, fn) {
  const d = document.createElement('div'); d.className = 'tline';
  d.innerHTML = '<div><span></span><small></small></div><div class="sw"></div>';
  d.querySelector('span').textContent = label; d.querySelector('small').textContent = hint || '';
  const sw = d.querySelector('.sw'); sw.classList.toggle('on', on); sw.onclick = () => fn(!on);
  return d;
}
function toggles(list) { const t = document.createElement('div'); for (const x of list) t.appendChild(toggleLine(...x)); return t; }
function slider(label, min, max, step, value, fmt, onInput, onChange) {
  const d = document.createElement('div'); d.className = 'line'; d.style.cssText = 'display:flex;gap:10px;align-items:center;margin:4px 0';
  d.innerHTML = '<span style="width:120px;color:var(--muted)"></span><input type="range"><b style="width:70px;text-align:right"></b>';
  d.firstChild.textContent = label;
  const r = d.querySelector('input'), v = d.querySelector('b');
  Object.assign(r, { min, max, step }); r.value = value; v.textContent = fmt(+r.value);
  r.oninput = () => { v.textContent = fmt(+r.value); onInput && onInput(+r.value); };
  r.onchange = () => onChange(+r.value);
  return d;
}
function btns(list) { const d = document.createElement('div'); d.className = 'opts'; for (const [l, fn, cls] of list) { const b = document.createElement('button'); b.className = cls || 'ghost'; b.textContent = l; b.onclick = () => fn(b); d.appendChild(b); } return d; }
const saveQuiet = (patch) => call('settings:set', patch).then((s) => { S = s; return s; });
const dot = (bg, extra) => Object.assign(document.createElement('span'), { className: 'sw-dot', style: `background:${bg};${extra || ''}` });
const fmtBytes = (b) => b > 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b > 1048576 ? (b / 1048576).toFixed(0) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';


// ---------- Oberfläche & Design ----------
const designOpen = new Set(['theme']);
const DESIGN_KEYS = ['accent', 'base', 'fx', 'fxStrength', 'bgBlur', 'glass', 'glassStyle', 'liquidRefract', 'windowTransparent', 'xmas', 'font', 'fontSize', 'uiScale', 'animations', 'compact', 'autoIcons',
  'railLabels', 'showBadges', 'showSkin', 'skinActions', 'nameTag', 'showCape', 'room', 'roomStyle', 'showDetails', 'showCards', 'showFriendsSkins', 'showOfflineFriends'];
async function resetDesign() {
  if (!await ask({ title: 'Design zurücksetzen?', text: 'Farben, Hintergrund, Schrift, Größe, Startseite und 3D-Figur gehen auf Standard (Thema Ozean). Alles andere bleibt.', okText: 'Zurücksetzen' })) return;
  await setS({ ...Object.fromEntries(DESIGN_KEYS.map((key) => [key, undefined])), ...THEMES[DEFAULT_THEME][1], glassStyle: 'classic', bgVer: Date.now() });
  call('win:zoomSet', 1, true).catch(() => {});
  if (view === 'home') renderHome();
  toast('Design zurückgesetzt');
}
// Mini-Vorschau der App: nutzt dieselben Farben und Schrift, ändert sich also sofort mit
function designPreview() {
  const box = document.createElement('div'); box.className = 'design-preview'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="dp-bar"><i></i><span>Modstack</span></div><div class="dp-main"><div class="dp-side"><b></b><b></b><b></b></div>' +
    '<div class="dp-body"><div class="dp-card"><span class="dp-icon"></span><div><strong>Mein Modpack</strong><small>1.21.1 · Fabric · 42 Mods</small></div><button class="primary" type="button" tabindex="-1">Spielen</button></div>' +
    '<div class="dp-card"><span class="dp-icon alt"></span><div><strong>Sodium</strong><small>Schneller rendern</small></div><button class="ghost" type="button" tabindex="-1">Details</button></div></div></div>';
  return box;
}
const DESIGN_PARTS = [
  ['theme', 'Thema', 'Fertige Looks mit einem Klick', (c) => {
    const th = document.createElement('div'); th.className = 'themes';
    for (const [k, [label, set]] of Object.entries(THEMES)) {
      const a = accentOf(set.accent), b = BASES[set.base][1];
      const d = document.createElement('div'); d.className = 'theme' + (themeActive(k) ? ' on' : '');
      const ribbonPv = set.fx === 'ribbon' ? `<svg viewBox="0 0 200 70" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:screen">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M0 ${44 + i * 1.6} C 50 ${22 + i * 3}, 110 ${66 - i * 2}, 200 ${34 + i * 2.4}" stroke="${i % 3 ? a.c1 : '#fff'}" stroke-opacity="${0.18 + (3 - Math.abs(i - 3)) * 0.08}" fill="none" stroke-width="1"/>`).join('')}</svg>` : '';
      d.innerHTML = `<div class="pv" style="background:${set.fx === 'ribbon' ? `linear-gradient(160deg, ${b.bg0}, ${b.bg2} 55%, ${a.c1})` : `radial-gradient(ellipse at 30% 30%, ${a.c1}55, transparent 60%), radial-gradient(ellipse at 80% 90%, ${a.c2}55, transparent 60%), ${b.bg1}`}">${ribbonPv}<span style="position:absolute;left:10px;bottom:9px;width:42px;height:12px;border-radius:6px;background:linear-gradient(135deg, ${a.c1}, ${a.c2})"></span>${set.xmas ? '<span style="position:absolute;right:10px;top:8px;font-size:15px">❄</span>' : ''}</div><b></b>`;
      d.querySelector('b').textContent = label;
      d.onclick = () => setS({ glassStyle: 'classic', ...set, bgVer: Date.now() });
      th.appendChild(d);
    }
    c.appendChild(sec('Themen', 'Stellt Farben, Hintergrund und 3D-Raum mit einem Klick passend ein. Danach kannst du alles einzeln anpassen.', th));
  }],
  ['colors', 'Farben & Hintergrund', 'Akzentfarbe, Grundfarbe, Hintergrund-Effekt, Glas', (c) => {
    const curA = S.accent || 'neon';
    c.appendChild(sec('Farbverlauf', 'Verlauf für Knöpfe, Markierungen und Hintergrund-Effekte.',
      optRow(curA, Object.entries(GRADS).map(([k, v]) => [k, v[0]]), (k) => setS({ accent: k }), (k) => dot(`linear-gradient(135deg, ${GRADS[k][1]}, ${GRADS[k][2]})`))));
    c.appendChild(sec('Einfarbig', 'Oder lieber eine einzelne Farbe.',
      optRow(curA, Object.entries(ACCENTS).map(([k, v]) => [k, v[0]]), (k) => setS({ accent: k }), (k) => dot(ACCENTS[k][1]))));
    c.appendChild(sec('Grundfarbe', 'Farbe der Flächen und Leisten.',
      optRow(S.base || 'dunkel', Object.entries(BASES).map(([k, v]) => [k, v[0]]), (k) => setS({ base: k }), (k) => dot(BASES[k][1].bg2, 'border:1px solid #444'))));
    const fxBox = document.createElement('div');
    fxBox.appendChild(optRow(S.fx || 'aurora', Object.entries(FX), async (k) => {
      if (k === 'image') {
        let have = null; try { have = await call('bg:get', undefined, true); } catch {}
        if (!have && !await chooseBackground()) return;
      }
      setS({ fx: k, bgVer: Date.now() });
    }));
    const sl = document.createElement('div'); sl.style.marginTop = '12px';
    sl.appendChild(slider('Stärke', 10, 100, 5, S.fxStrength ?? 100, (v) => v + ' %', (v) => { $('#bg').style.opacity = v / 100; }, (v) => saveQuiet({ fxStrength: v })));
    if (S.fx === 'image') {
      sl.appendChild(slider('Unschärfe', 0, 30, 1, S.bgBlur ?? 6, (v) => v + ' px', (v) => { const im = $('#bg .img'); if (im) im.style.filter = `blur(${v}px)`; },
        (v) => saveQuiet({ bgBlur: v }).then(() => { lastBgKey = [S.fx, S.accent, S.animations, S.bgBlur, S.bgVer].join('|'); })));
      sl.appendChild(btns([['Anderes Bild ...', async () => { if (await chooseBackground()) setS({ bgVer: Date.now() }); }], ['Bild entfernen', async () => { await call('bg:clear'); setS({ fx: 'aurora' }); }]]));
    }
    fxBox.appendChild(sl);
    c.appendChild(sec('Hintergrund-Effekt', 'Animierter Hintergrund hinter der ganzen App, in deinen Akzentfarben.', fxBox));
    const glassMode = S.glass === false ? 'off' : S.glassStyle === 'liquid' ? 'liquid' : 'classic';
    const glassBox = document.createElement('div');
    glassBox.appendChild(optRow(glassMode, [['off', 'Aus'], ['classic', 'Glas'], ['liquid', 'Liquid Glass']],
      (k) => setS(k === 'off' ? { glass: false } : { glass: true, glassStyle: k })));
    if (glassMode === 'liquid') glassBox.appendChild(toggles([
      ['Lichtbrechung', 'Der Hintergrund wirkt durch das Glas leicht verzerrt. Braucht etwas mehr Grafikleistung.', S.liquidRefract !== false, (v) => setS({ liquidRefract: v })],
      ['Durchsichtiges Fenster', 'Der Desktop scheint durch Modstack, das Fenster bekommt runde Ecken. Wird nach einem Neustart aktiv.', S.windowTransparent === true, async (v) => {
        await setS({ windowTransparent: v });
        if (await ask({ title: 'Modstack neu starten?', text: 'Das Fenster wird erst nach einem Neustart umgestellt.', okText: 'Jetzt neu starten' })) call('app:relaunch');
      }],
    ]));
    c.appendChild(sec('Glas', 'Durchsichtige Leisten, Karten und Fenster. Liquid Glass: schwebende Flächen mit Lichtkanten und Lichtbrechung.', glassBox));
  }],
  ['text', 'Schrift & Größe', 'Schriftart, Schriftgröße, Größe der Oberfläche', (c) => {
    c.appendChild(sec('Schrift', 'Schriftart in der ganzen App.',
      optRow(S.font || 'system', Object.entries(FONTS).map(([k, v]) => [k, v[0]]), (k) => setS({ font: k }), (k) => Object.assign(document.createElement('b'), { textContent: 'Aa', style: `font-family:${FONTS[k][1]}` }))));
    const g = document.createElement('div');
    g.appendChild(slider('Schriftgröße', 11, 16, 0.5, S.fontSize ?? 13, (v) => v + ' px', (v) => document.documentElement.style.setProperty('--fs', v + 'px'), (v) => saveQuiet({ fontSize: v })));
    g.appendChild(slider('Oberfläche', 80, 140, 5, Math.round((S.uiScale ?? 1) * 100), (v) => v + ' %', null, (v) => { call('win:zoomSet', v / 100); saveQuiet({ uiScale: v / 100 }); }));
    c.appendChild(sec('Größe', 'Schrift und gesamte Oberfläche vergrößern oder verkleinern.', g));
  }],
  ['start', 'Startseite', 'Was beim Öffnen erscheint und was die Startseite zeigt', (c) => {
    c.appendChild(sec('Startansicht', 'Was beim Öffnen von Modstack angezeigt wird.',
      optRow(S.startView || 'home', [['home', 'Start'], ['inst', 'Instanzen'], ['packs', 'Modpacks']], (k) => setS({ startView: k }))));
    c.appendChild(sec('Inhalte', '', toggles([
      ['Instanz-Details', 'Spalte rechts mit Spielzeit, Welten und Mods', S.showDetails !== false, (v) => setS({ showDetails: v })],
      ['Instanz-Karten', 'Alle Instanzen als Karten unter dem Spielen-Knopf', S.showCards !== false, (v) => setS({ showCards: v })],
    ])));
  }],
  ['figure', 'Spielfigur & 3D-Raum', 'Dein Skin, Namensschild, Raum und Animationen', (c) => {
    c.appendChild(sec('Spielfigur', '', toggles([
      ['Skin anzeigen', 'Deine Spielfigur in 3D', S.showSkin !== false, (v) => setS({ showSkin: v })],
      ['Zufällige Aktionen', 'Kopf kratzen, winken, strecken und mehr', S.skinActions !== false, (v) => setS({ skinActions: v })],
      ['Namensschild', 'Name über dem Kopf', S.nameTag !== false, (v) => setS({ nameTag: v })],
      ['Umhang', 'Falls dein Konto einen hat', S.showCape !== false, (v) => setS({ showCape: v })],
      ['Animationen', 'Übergänge, bewegte Hintergründe, Skin-Animationen', S.animations !== false, (v) => setS({ animations: v })],
    ])));
    c.appendChild(sec('3D-Raum', 'Szene hinter deiner Spielfigur. Auch direkt auf der Startseite oben rechts umschaltbar.',
      optRow(roomStyle(), Object.entries(ROOMS), (k) => setS({ roomStyle: k, room: true }))));
  }],
  ['friends', 'Freunde auf der Startseite', 'Online- und Offline-Freunde neben deinem Skin', (c) => {
    c.appendChild(sec('Freunde', '', toggles([
      ['Online-Freunde als 3D-Skins', 'Zeigt die Minecraft-Figuren deiner Online-Freunde hinter deinem Skin.', S.showFriendsSkins !== false, (v) => setS({ showFriendsSkins: v }).then(() => { if (view === 'home') renderHome(); })],
      ['Offline-Freunde ausgegraut zeigen', 'Freie Plätze neben deinem Skin mit Freunden füllen, die gerade nicht online sind.', S.showOfflineFriends !== false, (v) => setS({ showOfflineFriends: v }).then(() => { if (view === 'home') renderHome(); })],
    ])));
  }],
  ['lists', 'Listen & Bedienung', 'Kompakte Listen, Instanz-Bilder, Seitenleiste, Zähler', (c) => {
    c.appendChild(sec('Bedienung', '', toggles([
      ['Kompakte Listen', 'Mehr Einträge auf einmal sehen', !!S.compact, (v) => setS({ compact: v })],
      ['Automatische Instanz-Bilder', 'Instanzen ohne eigenes Bild bekommen ein gezeichnetes Motiv', S.autoIcons !== false, (v) => setS({ autoIcons: v }).then(() => { renderList(); renderHead(); if (view === 'home') renderHome(); })],
      ['Beschriftung in der Seitenleiste', 'Text unter den Symbolen links', S.railLabels !== false, (v) => setS({ railLabels: v })],
      ['Update-Zähler anzeigen', 'Zahl der Updates an Instanzen und in der Seitenleiste', S.showBadges !== false, (v) => setS({ showBadges: v }).then(refreshUpdBadges)],
      ['Vor dem Löschen nachfragen', 'Bei Mods und Instanzen', S.confirmDelete !== false, (v) => setS({ confirmDelete: v })],
    ])));
  }],
  ['extras', 'Extras', 'Weihnachts-Lichterkette', (c) => {
    c.appendChild(sec('Extras', '', toggles([['Weihnachts-Lichterkette', 'Blinkende Lichter unter der Titelleiste', !!S.xmas, (v) => setS({ xmas: v })]])));
  }],
];

const SET_BUILD = {
  // Alles rund ums Aussehen auf einer Seite, in aufklappbaren Abschnitten
  design(c, flat) {
    if (!flat) c.append(designPreview(), btns([['Design auf Standard zurücksetzen', resetDesign]]));
    for (const [key, title, hint, build] of DESIGN_PARTS) {
      if (flat) { build(c); continue; }
      const fold = document.createElement('details'); fold.className = 'set-fold'; fold.open = designOpen.has(key);
      fold.ontoggle = () => { if (fold.open) designOpen.add(key); else designOpen.delete(key); };
      const summary = document.createElement('summary');
      const name = document.createElement('b'); name.textContent = title;
      const small = document.createElement('small'); small.textContent = hint;
      summary.append(name, small);
      fold.append(summary);
      build(fold);
      c.append(fold);
    }
  },
  general(c) {
    const inp = document.createElement('input'); inp.style.width = '320px'; inp.placeholder = account ? account.name + ' (aus dem Launcher)' : 'Spielername';
    inp.value = S.playerName || ''; inp.spellcheck = false;
    inp.onchange = () => setS({ playerName: inp.value.trim() });
    c.appendChild(sec('Spielername', account ? 'Wird automatisch aus dem Minecraft-Launcher gelesen. Nur ausfüllen, wenn ein anderer Name angezeigt werden soll.' : 'Kein Konto im Minecraft-Launcher gefunden. Trag deinen Namen ein, um deinen Skin zu sehen.', inp));
  },
  updates(c) {
    const info = appUpdateInfo;
    const controls = btns([
      ['Nach App-Updates suchen', () => checkAppUpdate(true)],
      ...(info?.version ? [[info.prepared ? 'Jetzt neu starten' : 'Update installieren', installAppUpdate, 'primary']] : []),
    ]);
    controls.firstElementChild.id = 'appUpdateCheck';
    c.appendChild(sec('Modstack', info?.version
      ? info.prepared ? `Version ${info.version} ist bereit.${S.autoAppUpdate !== false ? ' Sie wird beim Beenden installiert.' : ''}`
        : `Version ${info.version} verfügbar · ${Math.ceil(info.bytes / 1000000)} MB`
      : info?.supported === false ? 'App-Updates sind im portablen Windows-Build verfügbar.'
        : `Installierte Version ${info?.current || window.__ver || '–'}`, controls));
    c.appendChild(toggles([['Modstack automatisch aktualisieren', 'Updates werden beim Start gesucht und beim Start oder Beenden installiert.', S.autoAppUpdate !== false, (v) => setS({ autoAppUpdate: v }).then(() => { if (v) checkAppUpdate(false); })]]));
    const n = updTotal();
    const st = document.createElement('div');
    st.innerHTML = `<div class="kv"><span>Gefundene Updates</span><b>${n}</b></div><div class="kv"><span>Zuletzt geprüft</span><b>${lastCheck ? lastCheck.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr' : 'noch nicht'}</b></div>`;
    const modControls = btns([['Nach Mod-Updates suchen', () => autoCheck(true), 'primary']]);
    modControls.firstElementChild.id = 'allModUpdateCheck';
    modControls.style.marginTop = '12px';
    st.appendChild(modControls);
    c.appendChild(sec('Mod-Updates', 'Prüft alle Instanzen auf neuere Versionen von Mods, Ressourcenpaketen und Shadern (Modrinth).', st));
    c.appendChild(sec('Automatisch suchen', '', toggles([
      ['Im Hintergrund nach Updates suchen', 'Beim Start und danach regelmäßig', S.autoCheck !== false, (v) => setS({ autoCheck: v }).then(scheduleChecks)],
      ['Windows-Benachrichtigung', 'Meldung, wenn neue Updates gefunden wurden', S.notify !== false, (v) => setS({ notify: v })],
    ])));
    c.appendChild(sec('Wie oft', 'Zusätzlich zur Prüfung beim Start.',
      optRow(String(S.checkEvery ?? 6), [['0', 'Nur beim Start'], ['1', 'Stündlich'], ['6', 'Alle 6 Stunden'], ['24', 'Täglich']], (k) => setS({ checkEvery: +k }).then(scheduleChecks))));
    syncUpdateSearchButtons();
    c.appendChild(sec('Installieren', '', toggles([
      ['Updates automatisch installieren', 'Ohne Nachfrage. Kann Modpacks durcheinanderbringen, darum standardmäßig aus.', !!S.autoUpdate, (v) => setS({ autoUpdate: v })],
      ['Beta- und Alpha-Versionen erlauben', 'Sonst werden nur stabile Versionen angeboten', !!S.allowBeta, (v) => setS({ allowBeta: v })],
    ])));
  },
  downloads(c) {
    const g = document.createElement('div');
    g.appendChild(slider('Gleichzeitig', 1, 12, 1, S.downloads ?? 6, (v) => v + (v === 1 ? ' Datei' : ' Dateien'), null, (v) => saveQuiet({ downloads: v })));
    c.appendChild(sec('Parallele Downloads', 'Mehr ist schneller, braucht aber mehr Bandbreite. Bei Fehlern niedriger stellen.', g));
    c.appendChild(sec('Minecraft', '', toggles([
      ['Minecraft im Hintergrund vorbereiten', 'Lädt Spieldateien, Bibliotheken und Ressourcen beim Erstellen oder Öffnen eines Modpacks vorab.', S.prepareMinecraft !== false, (v) => setS({ prepareMinecraft: v }).then(renderHead)],
    ])));
    c.appendChild(sec('Abhängigkeiten', '', toggles([
      ['Benötigte Mods automatisch mitinstallieren', 'Zum Beispiel Fabric API, wenn ein Mod sie braucht', S.autoDeps !== false, (v) => setS({ autoDeps: v })],
    ])));
  },
  defaults: renderMinecraftDefaults,
  play(c) {
    c.appendChild(sec('Beim Spielen', '', toggles([
      ['Modstack minimieren', 'Nach dem Klick auf Spielen', !!S.minimizeOnPlay, (v) => setS({ minimizeOnPlay: v })],
      ['Spielzeit messen', 'Zählt, wie lange du jedes Modpack spielst.', S.trackPlaytime !== false, (v) => setS({ trackPlaytime: v })],
      ['Beim Spielen in den Infobereich', 'Sobald Minecraft läuft, verschwindet Modstack neben die Uhr und misst weiter. Nach dem Spielen kommt es zurück.', S.hideWhilePlaying !== false, (v) => setS({ hideWhilePlaying: v })],
      ['Beim Schließen nachfragen', 'Fragt, ob Modstack weiterlaufen soll, wenn du es schließt, während Minecraft läuft. Sonst läuft es automatisch im Infobereich weiter.', S.askOnClose === true, (v) => setS({ askOnClose: v })],
      ['Absturzdiagnose', 'Nach dem Spielen nach Crash-Reports und auffälligen Fehlern suchen.', S.crashDiagnostics !== false, (v) => setS({ crashDiagnostics: v }).then(() => { renderHead(); if (view === 'inst' && tab === 'settings') renderSettings(); })],
      ['Pack-Synchronisierung', 'Gemeinsame Packs mit Freunden und Gruppen verwalten.', S.packSync !== false, (v) => setS({ packSync: v }).then(() => { renderHead(); if (tab === 'settings') renderSettings(); if (v) updatePackSyncStatus(); })],
      ['Pack-Änderungen automatisch teilen', 'Neue Pack-Versionen erscheinen nach Änderungen direkt im verknüpften Chat.', autoSharePackChanges(), (v) => setS({ packSyncAuto: v }).then(sendPendingSync)],
      ['Screenshot-Galerie und Chatbilder', 'Screenshots pro Instanz ansehen und mit Freunden teilen.', S.screenshotsEnabled !== false, (v) => setS({ screenshotsEnabled: v }).then(() => {
        if (view !== 'friends') { renderHead(); render(); }
      })],
    ])));
    c.appendChild(sec('Discord Rich Presence', '', toggles([
      ['Discord-Aktivität anzeigen', 'Zeigt Modstack in deiner geöffneten Discord-Desktop-App.', S.discordEnabled !== false, (v) => setS({ discordEnabled: v })],
      ['Namen des laufenden Modpacks anzeigen', 'Zeigt den Pack-Namen als Teil deiner Discord-Aktivität.', S.discordShowPack === true, (v) => setS({ discordShowPack: v })],
    ])));
    c.appendChild(sec('So funktioniert Spielen', 'Modstack startet Minecraft über den offiziellen Launcher. Dort wählst du das Profil „[Modstack] Name“ und klickst auf Spielen. Der Mojang-Launcher muss vorher geschlossen sein.'));
  },
  data(c) {
    const saving = toggles([
      ['Backups vor Änderungen', 'Welten vor Mod-Updates automatisch sichern.', S.backupsEnabled !== false, (v) => setS({ backupsEnabled: v })],
      ['Tägliches Backup', 'Beim ersten Spielstart der Instanz an diesem Tag.', !!S.backupDaily, (v) => setS({ backupDaily: v })],
      ['Konfiguration mitsichern', 'Config-Ordner und options.txt zusätzlich zu den Welten sichern.', !!S.backupConfig, (v) => setS({ backupConfig: v })],
    ]);
    saving.append(slider('Backups je Instanz', 1, 50, 1, S.backupLimit ?? 10, String, null, (v) => saveQuiet({ backupLimit: v })));
    c.append(sec('Welt-Backups', 'Manuelle Backups und Wiederherstellung findest du in den Instanz-Einstellungen.', saving));
    const log = toggles([['Mod-Verlauf speichern', 'Dateien vor einem Update oder Entfernen archivieren.', S.historyEnabled !== false, (v) => setS({ historyEnabled: v })]]);
    log.append(slider('Versionen je Mod', 1, 30, 1, S.historyLimit ?? 5, String, null, (v) => saveQuiet({ historyLimit: v })));
    log.append(btns([['Speicher anzeigen', async (button) => { button.textContent = 'Mod-Verlauf · ' + fmtBytes(await call('history:disk')); }], ['Verlauf leeren', async () => {
      if (!await ask({ title: 'Mod-Verlauf leeren?', text: 'Alle archivierten Mod-Versionen endgültig löschen?', okText: 'Verlauf leeren', danger: true })) return;
      await call('history:clearAll');
      toast('Mod-Verlauf geleert');
    }]]));
    c.append(sec('Mod-Verlauf', '', log));
    c.appendChild(sec('Ordner', 'Hier liegen alle Instanzen mit Mods, Welten und Einstellungen.', btns([['Instanzen-Ordner öffnen', () => call('app:openRoot')]])));
    const du = document.createElement('div');
    du.appendChild(btns([['Speicherplatz berechnen', async (b) => {
      b.disabled = true; b.innerHTML = '<span class="spin"></span> Berechne ...';
      let list = []; try { list = await call('app:diskUsage'); } catch {}
      const tot = list.reduce((s, x) => s + x.bytes, 0);
      du.innerHTML = `<div class="kv"><span><b style="color:var(--text)">Gesamt</b></span><b>${fmtBytes(tot)}</b></div>`;
      for (const x of list) { const r = document.createElement('div'); r.className = 'kv'; r.innerHTML = '<span></span><b></b>'; r.firstChild.textContent = x.name; r.lastChild.textContent = fmtBytes(x.bytes); du.appendChild(r); }
    }]]));
    c.appendChild(sec('Speicherplatz', 'Wie viel Platz jede Instanz belegt.', du));
    c.appendChild(sec('Aufräumen', 'Löscht zwischengespeicherte News, Skins und alte Loader-Installer. Deine Instanzen bleiben unberührt.', btns([['Cache leeren', async (b) => { const n = await call('app:clearCache'); news = null; b.textContent = 'Geleert' + (n ? ` (${n} Installer)` : ''); }]])));
    c.appendChild(sec('Zurücksetzen', 'Setzt alle Einstellungen auf Standard. Instanzen und Mods bleiben erhalten.', btns([['Einstellungen zurücksetzen', async () => {
      if (!(await ask({ title: 'Einstellungen zurücksetzen', text: 'Alle Einstellungen auf Standard setzen? Instanzen und Mods bleiben erhalten.', okText: 'Zurücksetzen', danger: true }))) return;
      S = await call('settings:reset'); await call('bg:clear'); applySettings(); call('win:zoomSet', 1); renderSettingsBody(); toast('Einstellungen zurückgesetzt');
    }, 'danger']])));
  },
  about(c) {
    c.appendChild(sec('Modstack ' + (window.__ver || ''), 'Schlanker Minecraft-Mod-Manager. Persönliches, nicht-kommerzielles Projekt. Mods kommen von Modrinth, CurseForge-Profile können importiert werden.',
      btns([['Quellcode auf GitHub', () => call('app:openUrl', 'https://github.com/Michi3445/modstack')], ['Modrinth', () => call('app:openUrl', 'https://modrinth.com')]])));
    const k = document.createElement('div');
    for (const [a, b] of [['Strg+N', 'Neue Instanz'], ['Strg+I', 'CurseForge-Profil importieren'], ['Strg+M', 'Modpacks'], ['Strg+H', 'Start'], ['Strg+L', 'Instanzen'], ['Strg+,', 'Einstellungen'], ['Strg+U', 'Updates prüfen'], ['Strg+Enter', 'Spielen'], ['F2', 'Umbenennen'], ['Entf', 'Löschen'], ['Strg+1 bis 4', 'Tabs wechseln'], ['F11', 'Vollbild']]) {
      const r = document.createElement('div'); r.className = 'kv'; r.innerHTML = '<span></span><b></b>'; r.firstChild.textContent = b; r.lastChild.textContent = a; k.appendChild(r);
    }
    c.appendChild(sec('Tastenkürzel', '', k));
    c.appendChild(sec('Verwendete Bibliotheken', 'Electron (MIT), skinview3d (MIT), three.js (MIT). Minecraft ist eine Marke von Mojang/Microsoft; Modstack ist nicht offiziell.'));
  },
};

function renderSettingsBody(resetScroll = false) {
  if (!$('#snav').children.length) return;
  const q = setQuery.trim().toLowerCase();
  for (const button of document.querySelectorAll('#snav button[data-k]')) {
    if (!q && button.dataset.k === setSec) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  const nu = $('#snavUpd'); if (nu) nu.textContent = updTotal() ? updTotal() : '';
  const c = $('#scont'); const keep = resetScroll ? 0 : c.scrollTop; c.replaceChildren();
  function heading(group, label) {
    const header = document.createElement('header'); header.className = 'set-heading';
    const category = document.createElement('p'); category.textContent = group;
    const title = document.createElement('h2'); title.textContent = label;
    header.append(category, title);
    return header;
  }
  if (!q) {
    const [, label, group] = SECS.find(([key]) => key === setSec);
    c.append(heading(group, label));
    if (setSec === 'keybinds') renderKeybinds(c);
    else SET_BUILD[setSec](c);
    c.scrollTop = keep;
    return;
  }
  let hits = 0;
  for (const [key, label, group] of SECS) {
    const box = document.createElement('div');
    if (key === 'keybinds') box.append(sec(label, 'Minecraft-Tastatur, Maus und Keybinds pro Instanz', btns([['Tasten bearbeiten', () => selectSetting(key)]])));
    else SET_BUILD[key](box, true);
    const secs = [...box.children].filter((s) => s.classList.contains('sec'));
    let any = false;
    const sectionMatch = label.toLowerCase().includes(q) || group.toLowerCase() === q;
    for (const s of secs) { const m = sectionMatch || s.textContent.toLowerCase().includes(q); s.classList.toggle('hide', !m); any = any || m; }
    if (!any) continue;
    hits++;
    c.append(heading(group, label), box);
  }
  if (!hits) c.innerHTML = '<div class="empty">Keine Einstellung gefunden.</div>';
  c.scrollTop = keep;
}
