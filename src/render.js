// Dimensionado del canvas y dibujo del tablero/gemas. Verbatim del juego original
// (las referencias a cv/ctx/cell van por el estado compartido S).
import { S, canvas } from './state.js';
import { N, COLORS } from './config.js';
import { drawFx } from './fx.js';

/** @typedef {import('./types.js').Gem} Gem */

/** Ajusta el canvas al hueco disponible y recalcula S.cell. @returns {void} */
export function measure () {
  const { cv } = canvas();
  const wrap = cv.parentElement;
  if (!wrap) throw new Error('diamonds: board canvas is not in the page');
  const rect = wrap.getBoundingClientRect();
  const side = Math.floor(Math.min(rect.width, rect.height));
  if (side <= 0) return;
  S.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.style.width = side + 'px';
  cv.style.height = side + 'px';
  cv.width = Math.floor(side * S.dpr);
  cv.height = Math.floor(side * S.dpr);
  S.cell = (side * S.dpr) / N;
}

/** Dibuja el tablero, las gemas y los efectos. @returns {void} */
export function draw () {
  const { ctx, cv } = canvas(), cell = S.cell;
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if ((r + c) % 2 === 0) { ctx.fillStyle = 'rgba(148,163,184,.04)'; ctx.fillRect(c * cell, r * cell, cell, cell); }
  }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const g = S.grid[r][c];
    if (g && g.type >= 0) drawGem(g, !!S.sel && S.sel.r === r && S.sel.c === c);
  }
  drawFx();
}

/**
 * @param {number} cx
 * @param {number} cy
 * @param {number} half
 */
export function rhombus (cx, cy, half) {
  const { ctx } = canvas();
  ctx.beginPath();
  ctx.moveTo(cx, cy - half); ctx.lineTo(cx + half, cy);
  ctx.lineTo(cx, cy + half); ctx.lineTo(cx - half, cy);
  ctx.closePath();
}

/**
 * @param {Gem} g
 * @param {boolean} selected
 */
export function drawGem (g, selected) {
  const { ctx } = canvas(), cell = S.cell;
  const cx = (g.dc + 0.5) * cell, cy = (g.dr + 0.5) * cell;
  const half = cell * 0.40 * g.scale;
  const isStar = g.power === 'star';

  // Luz palpitante de "carga" justo antes de explotar
  if (g.charge > 0) {
    const pulse = 0.55 + 0.45 * Math.sin(S.nowMs / 45);
    const a = g.charge * pulse;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.62);
    rg.addColorStop(0, 'rgba(255,255,255,' + (0.9 * a) + ')');
    rg.addColorStop(0.5, 'rgba(255,255,255,' + (0.35 * a) + ')');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.62, 0, Math.PI * 2); ctx.fill();
  }

  if (selected) {
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.46, 0, Math.PI * 2); ctx.fill();
  }

  // Base de piedra para diamantes duros
  if (g.hpMax > 1) {
    const tone = g.hpMax >= 3 ? '#57534e' : '#78716c';
    ctx.fillStyle = tone;
    const s = cell * 0.46 * g.scale;
    const rr = cell * 0.12;
    roundRect(cx - s, cy - s, s * 2, s * 2, rr); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = Math.max(1, cell * 0.02);
    roundRect(cx - s, cy - s, s * 2, s * 2, rr); ctx.stroke();
  }

  const [c1, c2] = isStar ? ['#f8fafc', '#cbd5e1'] : COLORS[g.type];
  const grad = ctx.createLinearGradient(cx, cy - half, cx, cy + half);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  rhombus(cx, cy, half); ctx.fillStyle = grad; ctx.fill();

  // Facetas
  rhombus(cx, cy, half * 0.55); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy - half); ctx.lineTo(cx + half * 0.35, cy - half * 0.32); ctx.lineTo(cx - half * 0.35, cy - half * 0.32);
  ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();

  // Borde
  ctx.lineWidth = Math.max(1, cell * 0.02); ctx.strokeStyle = 'rgba(0,0,0,.18)';
  rhombus(cx, cy, half); ctx.stroke();

  // Grietas si está dañado
  if (g.hpMax > 1 && g.hp < g.hpMax) {
    ctx.strokeStyle = 'rgba(15,23,42,.65)'; ctx.lineWidth = Math.max(1, cell * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx - half * 0.5, cy - half * 0.2); ctx.lineTo(cx, cy + half * 0.1); ctx.lineTo(cx + half * 0.45, cy - half * 0.35);
    if (g.hp <= g.hpMax - 2) { ctx.moveTo(cx - half * 0.1, cy + half * 0.5); ctx.lineTo(cx + half * 0.2, cy - half * 0.05); }
    ctx.stroke();
  }

  // Poderes
  if (g.power === 'lineH' || g.power === 'lineV') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    const w = half * 0.85, t = half * 0.16;
    ctx.save(); ctx.translate(cx, cy); if (g.power === 'lineV') ctx.rotate(Math.PI / 2);
    ctx.fillRect(-w, -t * 1.6, w * 2, t); ctx.fillRect(-w, t * 0.6, w * 2, t);
    ctx.restore();
  } else if (g.power === 'bomb') {
    ctx.fillStyle = 'rgba(2,6,15,.55)';
    ctx.beginPath(); ctx.arc(cx, cy, half * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = Math.max(1.5, cell * 0.035);
    ctx.beginPath(); ctx.arc(cx, cy, half * 0.5, 0, Math.PI * 2); ctx.stroke();
  } else if (isStar) {
    star4(cx, cy, half * 0.75, half * 0.28);
  } else if (g.power === 'comet') {
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.arc(cx, cy, half * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1.5, cell * 0.03);
    for (let k = 0; k < 4; k++) {
      const ang = Math.PI / 4 + k * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * half * 0.85, cy + Math.sin(ang) * half * 0.85); ctx.stroke();
    }
  }

  // Pips de HP (diamantes duros)
  if (g.hpMax > 1) {
    const px = cx + half * 0.62, py = cy - half * 0.62, r = Math.max(1.5, cell * 0.035);
    for (let k = 0; k < g.hp; k++) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(px - k * r * 2.6, py, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Anillo de objetivo
  if (g.isTarget) {
    ctx.strokeStyle = 'rgba(252,211,77,.9)'; ctx.lineWidth = Math.max(1.5, cell * 0.03);
    ctx.setLineDash([cell * 0.12, cell * 0.08]);
    ctx.beginPath(); ctx.arc(cx, cy, half * 1.05, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

/**
 * Estrella de 4 puntas.
 * @param {number} cx
 * @param {number} cy
 * @param {number} R radio exterior
 * @param {number} r radio interior
 */
export function star4 (cx, cy, R, r) {
  const { ctx } = canvas();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r radio de las esquinas
 */
export function roundRect (x, y, w, h, r) {
  const { ctx } = canvas();
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
