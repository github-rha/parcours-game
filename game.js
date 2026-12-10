// Level map: one character is one tile.
//   . ground   x rock   _ hole   F finish
//   = platform above ground   # platform above a hole
//   h high platform above ground   H high platform above a hole
const LEVELS = [
  { speed: 320, scene: 'hills', map: '..........x.......x.......====hhhh........x......_.......x.......####.......x.......F' },
  { speed: 370, scene: 'forest', map: '.........x......_......x.....====hhhhh........__......x.......####.......x......#####.......x......__.......F' },
  { speed: 430, scene: 'mountains', map: '.........x......__......x......####HHHH........x......__......x......####__####.......x......__......x......====hhhh........x.......F' },
];

const TILE = 100;
const TIGER_X = 200;
const GRAVITY = 1700;
const JUMP = 900;
const PLATFORMS = { '=': 120, '#': 120, h: 240, H: 240 }; // height above the ground
const STEP = 1 / 120;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let level = 0;
let state = 'ready'; // ready, run, crash, win
let x, height, vy, grounded, stateTime, jumpWanted;
let raining = false;

function setState(next) {
  state = next;
  stateTime = 0;
}

function startLevel() {
  x = 0;
  height = 0;
  vy = 0;
  grounded = true;
  jumpWanted = 0;
  setState('ready');
}

function tileAt(pos) {
  return LEVELS[level].map[Math.floor(pos / TILE)] || '.';
}

const isHole = (tile) => '_#H'.includes(tile);

function tap() {
  if (state === 'run') {
    jumpWanted = 0.12; // a tap just before landing still counts
  } else if (state === 'ready') {
    setState('run');
  } else if (stateTime > 0.6) {
    if (state === 'win') level = (level + 1) % LEVELS.length;
    startLevel();
  }
}

function hitsRock() {
  const i = Math.floor(x / TILE);
  return [i - 1, i, i + 1].some((t) =>
    LEVELS[level].map[t] === 'x' && Math.abs((t + 0.5) * TILE - x) < 55 && height < 50);
}

function update(dt) {
  stateTime += dt;
  if (state === 'crash') {
    vy -= GRAVITY * dt;
    height += vy * dt;
    return;
  }
  if (state !== 'run') return;

  x += LEVELS[level].speed * dt;
  jumpWanted -= dt;

  if (grounded && jumpWanted > 0) {
    vy = JUMP;
    jumpWanted = 0;
  }
  vy -= GRAVITY * dt;
  const before = height;
  height += vy * dt;
  grounded = false;
  // Platforms only catch the tiger from above; the paws may overlap the edge a little.
  const platform = [tileAt(x - 25), tileAt(x + 25)]
    .map((tile) => PLATFORMS[tile])
    .find((top) => before >= top && height <= top);
  if (platform) {
    height = platform;
    grounded = true;
  } else if (height <= 0 && !isHole(tileAt(x))) {
    height = 0;
    grounded = true;
  }
  if (grounded) vy = 0;

  if (height < 0) {
    setState('crash');
  } else if (hitsRock()) {
    vy = 600;
    setState('crash');
  } else if (grounded && x >= LEVELS[level].map.indexOf('F') * TILE) {
    setState('win');
  }
}

function emoji(char, px, py, size) {
  ctx.save();
  ctx.translate(px, py - size / 2);
  ctx.font = `${size}px "Apple Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(char, 0, 0);
  ctx.restore();
}

function viewScale(w, h) {
  return Math.min(w / 960, h / 540);
}

function sunHit(px, py) {
  const scale = viewScale(canvas.clientWidth, canvas.clientHeight);
  const sunX = canvas.clientWidth / scale - 90;
  return Math.hypot(px / scale - sunX, py / scale - 85) < 75;
}

function drawRain(viewW, ground) {
  const time = last / 1000;
  ctx.strokeStyle = 'rgba(45, 95, 160, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const px = (i * 0.7549) % 1 * viewW;
    const py = 90 + (i * 0.5698 * ground + time * 650) % (ground - 110);
    ctx.moveTo(px, py);
    ctx.lineTo(px - 4, py + 20);
  }
  ctx.stroke();
  const span = viewW + 300;
  for (let i = 0; i < 6; i++) {
    emoji('☁️', (i * span / 6 + time * 15) % span - 150, 130 + (i % 2) * 35, 150);
  }
}

const lerp = (a, b, t) => a + (b - a) * t;

// Leg angles in radians: swing > 0 reaches forward, bend folds the paw back.
function tigerPose() {
  const phase = x / 22;
  if (state === 'run' && !grounded) {
    const t = Math.min(1, Math.max(0, (JUMP - vy) / (2 * JUMP))); // 0 take-off, 1 landing
    const front = [lerp(1.25, 0.45, t), lerp(0.9, 0.05, t)];
    const back = [lerp(-1.1, 0.5, t), lerp(0.1, 0.9, t)];
    return { front: [front, [front[0] - 0.25, front[1]]], back: [back, [back[0] - 0.25, back[1]]], tilt: -vy / 2600, tail: lerp(0.5, -0.5, t) };
  }
  if (state === 'run' || state === 'crash') {
    const p = state === 'run' ? phase : stateTime * 18;
    const leg = (offset) => [0.1 + 0.85 * Math.sin(p + offset), 0.15 + 1.1 * Math.max(0, Math.cos(p + offset))];
    return { front: [leg(2.6), leg(3.2)], back: [leg(0), leg(0.6)], tilt: Math.sin(p + 1) * 0.07, tail: Math.sin(p) * 0.35 };
  }
  const still = [[0.06, 0.1], [-0.1, 0.05]];
  return { front: still, back: still, tilt: 0, tail: Math.sin(stateTime * 3) * 0.5 };
}

function drawLeg(hipX, [swing, bend], color) {
  const kneeX = hipX + Math.sin(swing) * 22;
  const kneeY = -46 + Math.cos(swing) * 22;
  const pawX = kneeX + Math.sin(swing - bend) * 19;
  const pawY = kneeY + Math.cos(swing - bend) * 19;
  ctx.strokeStyle = color;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(hipX, -46);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(pawX, pawY);
  ctx.stroke();
  oval(pawX + 3, pawY + 1, 9, 6, '#fff3dc');
}

function oval(cx, cy, rx, ry, color, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function drawTiger(px, py, spin) {
  const { front, back, tilt, tail } = tigerPose();
  const orange = '#f7931e';
  const dark = '#3b2314';
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(0.8, 0.8);
  ctx.translate(0, -48);
  ctx.rotate(tilt + spin);
  ctx.translate(0, 48);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawLeg(-34, back[1], '#cf7212');
  drawLeg(28, front[1], '#cf7212');

  const drawTail = () => {
    ctx.beginPath();
    ctx.moveTo(-44, -60);
    ctx.bezierCurveTo(-66, -58, -72, -74 - tail * 22, -88, -82 - tail * 34);
    ctx.stroke();
  };
  ctx.strokeStyle = orange;
  ctx.lineWidth = 10;
  drawTail();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = dark;
  ctx.setLineDash([5, 9]);
  drawTail();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  oval(-88, -82 - tail * 34, 6, 6, dark);

  // Body, with belly and stripes clipped to its outline.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-4, -55, 50, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = orange;
  ctx.fill();
  ctx.clip();
  oval(-2, -33, 42, 10, '#fff3dc');
  ctx.strokeStyle = dark;
  ctx.lineWidth = 5;
  for (let sx = -42; sx <= 22; sx += 13) {
    ctx.beginPath();
    ctx.moveTo(sx, -80);
    ctx.quadraticCurveTo(sx + 7, -64, sx, -54);
    ctx.stroke();
  }
  ctx.restore();

  drawLeg(-30, back[0], orange);
  drawLeg(32, front[0], orange);

  // Head
  oval(37, -97, 8, 8, orange);
  oval(37, -97, 4, 4, dark);
  oval(59, -98, 8, 8, orange);
  oval(59, -98, 4, 4, '#ffc9b0');
  oval(50, -78, 23, 21, orange);
  oval(61, -69, 14, 10, '#fff3dc');
  oval(73, -74, 5, 4, dark);
  oval(57, -82, 5, 6, '#fff');
  oval(59, -81, 3, 4, dark);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(45, -97); ctx.lineTo(46, -90);
  ctx.moveTo(51, -98); ctx.lineTo(51, -91);
  ctx.moveTo(29, -82); ctx.lineTo(37, -80);
  ctx.moveTo(30, -73); ctx.lineTo(38, -73);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(66, -69, 6, 0.2, 1.9);
  ctx.stroke();
  ctx.restore();
}

// Draws a repeating row of background shapes that scrolls slower than the ground.
function repeat(scroll, gap, viewW, drawOne) {
  for (let i = Math.floor(scroll / gap) - 1; i * gap - scroll < viewW + gap; i++) {
    drawOne(i * gap - scroll, Math.abs(i * 7) % 3);
  }
}

function triangle(cx, base, halfWidth, tall, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, base);
  ctx.lineTo(cx, base - tall);
  ctx.lineTo(cx + halfWidth, base);
  ctx.fill();
}

function fir(cx, ground, tall, color) {
  ctx.fillStyle = '#8a6a4f';
  ctx.fillRect(cx - 7, ground - tall * 0.2, 14, tall * 0.2);
  for (let i = 0; i < 3; i++) {
    triangle(cx, ground - tall * (0.15 + i * 0.22), tall * (0.28 - i * 0.06), tall * 0.4, color);
  }
}

function mountain(cx, ground, tall, color) {
  const half = tall * 0.8;
  triangle(cx, ground, half, tall, color);
  const top = ground - tall;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(cx + half * 0.3, top + tall * 0.3);
  ctx.lineTo(cx + half * 0.12, top + tall * 0.23);
  ctx.lineTo(cx, top + tall * 0.34);
  ctx.lineTo(cx - half * 0.12, top + tall * 0.23);
  ctx.lineTo(cx - half * 0.3, top + tall * 0.3);
  ctx.fill();
}

const SCENES = {
  hills(camera, viewW, ground) {
    repeat(camera * 0.3, 400, viewW, (cx) => oval(cx, ground + 120, 260, 260, '#b5e3a1'));
  },
  forest(camera, viewW, ground) {
    repeat(camera * 0.15, 85, viewW, (cx, kind) => fir(cx, ground, 230 + kind * 30, '#a3d3ae'));
    repeat(camera * 0.3, 150, viewW, (cx, kind) => fir(cx, ground, 170 + kind * 35, '#6fb585'));
  },
  mountains(camera, viewW, ground) {
    repeat(camera * 0.1, 260, viewW, (cx, kind) => mountain(cx, ground, 250 + kind * 30, '#b3bfd6'));
    repeat(camera * 0.25, 330, viewW, (cx, kind) => mountain(cx, ground, 160 + kind * 30, '#8f9fc0'));
  },
};

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const scale = viewScale(w, h);
  const viewW = w / scale;
  const viewH = h / scale;
  const horizon = viewH * 0.72;
  const ground = horizon + Math.max(0, height + 190 - horizon); // follow the tiger when it is high up
  const camera = x - TIGER_X;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.fillStyle = raining ? '#8fa3b5' : '#8fd3ff';
  ctx.fillRect(0, 0, viewW, viewH);
  emoji('☀️', viewW - 90, 130, 90);

  SCENES[LEVELS[level].scene](camera, viewW, ground);

  if (raining) drawRain(viewW, horizon);

  const first = Math.floor(camera / TILE);
  for (let i = first; i * TILE - camera < viewW; i++) {
    const left = i * TILE - camera;
    const tile = tileAt(i * TILE);
    if (isHole(tile)) {
      ctx.fillStyle = '#274b6d';
      ctx.fillRect(left, ground, TILE + 1, viewH - ground);
      continue;
    }
    ctx.fillStyle = '#a8703a';
    ctx.fillRect(left, ground, TILE + 1, viewH - ground);
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(left, ground, TILE + 1, 22);
  }
  for (let i = first; i * TILE - camera < viewW; i++) {
    const top = PLATFORMS[tileAt(i * TILE)];
    if (!top) continue;
    ctx.fillStyle = '#a8703a';
    ctx.fillRect(i * TILE - camera, ground - top, TILE + 1, 28);
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(i * TILE - camera, ground - top, TILE + 1, 12);
  }
  for (let i = first; i * TILE - camera < viewW + TILE; i++) {
    const middle = (i + 0.5) * TILE - camera;
    if (tileAt(i * TILE) === 'x') emoji('🪨', middle, ground + 8, 75);
    if (tileAt(i * TILE) === 'F') emoji('🏁', middle + 40, ground + 5, 150);
  }

  const hop = state === 'win' ? Math.abs(Math.sin(stateTime * 7)) * 60 : 0;
  drawTiger(TIGER_X, ground + 4 - height - hop, state === 'crash' ? stateTime * 6 : 0);

  ctx.font = 'bold 44px -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#d9480f';
  const label = `Level ${level + 1} von ${LEVELS.length}`;
  ctx.strokeText(label, 40, 70);
  ctx.fillText(label, 40, 70);

  const middleY = viewH * 0.4;
  const pulse = 110 + Math.sin(stateTime * 5) * 10;
  if (state === 'ready') emoji('👆', viewW / 2, middleY, pulse);
  if (state === 'crash' && stateTime > 0.6) emoji('🔄', viewW / 2, middleY, pulse);
  if (state === 'win') emoji(level === LEVELS.length - 1 ? '🏆' : '🎉', viewW / 2, middleY, pulse * 1.3);
}

let last = 0;
let pending = 0;
function frame(now) {
  pending += Math.min((now - last) / 1000, 0.1);
  last = now;
  while (pending >= STEP) {
    update(STEP);
    pending -= STEP;
  }
  draw();
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (sunHit(e.offsetX, e.offsetY)) raining = !raining;
  else tap();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat) tap();
});

startLevel();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
