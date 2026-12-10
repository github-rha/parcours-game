// Level map: one character is one tile.  . ground   x rock   _ hole   F finish
const LEVELS = [
  { speed: 320, map: '..........x.......x.......x......_.......x......_.......x.......F' },
  { speed: 370, map: '.........x......_......x.....x......__......x......_......x.....__.......F' },
  { speed: 430, map: '.........x......__.....x......x.....__......x......x......__.....x......__......x.......F' },
];

const TILE = 100;
const TIGER_X = 200;
const GRAVITY = 2200;
const JUMP = 900;
const STEP = 1 / 120;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let level = 0;
let state = 'ready'; // ready, run, crash, win
let x, height, vy, stateTime, jumpWanted;

function setState(next) {
  state = next;
  stateTime = 0;
}

function startLevel() {
  x = 0;
  height = 0;
  vy = 0;
  jumpWanted = 0;
  setState('ready');
}

function tileAt(pos) {
  return LEVELS[level].map[Math.floor(pos / TILE)] || '.';
}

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

  if (height === 0 && jumpWanted > 0) {
    vy = JUMP;
    jumpWanted = 0;
  }
  vy -= GRAVITY * dt;
  height += vy * dt;
  if (height <= 0 && tileAt(x) !== '_') {
    height = 0;
    vy = 0;
  }

  if (height < 0) {
    setState('crash');
  } else if (hitsRock()) {
    vy = 600;
    setState('crash');
  } else if (tileAt(x) === 'F' && height === 0) {
    setState('win');
  }
}

function emoji(char, px, py, size, { flip = false, angle = 0 } = {}) {
  ctx.save();
  ctx.translate(px, py - size / 2);
  ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);
  ctx.font = `${size}px "Apple Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(char, 0, 0);
  ctx.restore();
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const scale = Math.min(w / 960, h / 540);
  const viewW = w / scale;
  const viewH = h / scale;
  const ground = viewH * 0.72;
  const camera = x - TIGER_X;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.fillStyle = '#8fd3ff';
  ctx.fillRect(0, 0, viewW, viewH);
  emoji('☀️', viewW - 90, 130, 90);

  ctx.fillStyle = '#b5e3a1';
  for (let i = Math.floor(camera * 0.3 / 400) - 1; i * 400 - camera * 0.3 < viewW + 400; i++) {
    ctx.beginPath();
    ctx.arc(i * 400 - camera * 0.3, ground + 120, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  const first = Math.floor(camera / TILE);
  for (let i = first; i * TILE - camera < viewW; i++) {
    const left = i * TILE - camera;
    const tile = tileAt(i * TILE);
    if (tile === '_') {
      ctx.fillStyle = '#274b6d';
      ctx.fillRect(left, ground, TILE + 1, viewH - ground);
      continue;
    }
    ctx.fillStyle = '#a8703a';
    ctx.fillRect(left, ground, TILE + 1, viewH - ground);
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(left, ground, TILE + 1, 22);
  }
  for (let i = first; i * TILE - camera < viewW + TILE; i++) {
    const middle = (i + 0.5) * TILE - camera;
    if (tileAt(i * TILE) === 'x') emoji('🪨', middle, ground + 8, 75);
    if (tileAt(i * TILE) === 'F') emoji('🏁', middle + 40, ground + 5, 150);
  }

  let bob = 0;
  let angle = 0;
  if (state === 'run' && height === 0) {
    bob = Math.abs(Math.sin(stateTime * 14)) * 8;
    angle = Math.sin(stateTime * 14) * 0.07;
  } else if (state === 'run') {
    angle = -vy / 3000;
  } else if (state === 'crash') {
    angle = stateTime * 6;
  } else if (state === 'win') {
    bob = Math.abs(Math.sin(stateTime * 7)) * 60;
  }
  emoji('🐅', TIGER_X, ground + 12 - height - bob, 110, { flip: true, angle });

  // Level progress: one paw per level.
  for (let i = 0; i < LEVELS.length; i++) {
    ctx.globalAlpha = i <= level ? 1 : 0.25;
    emoji('🐾', 60 + i * 55, 90, 42);
  }
  ctx.globalAlpha = 1;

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
  tap();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat) tap();
});

startLevel();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
