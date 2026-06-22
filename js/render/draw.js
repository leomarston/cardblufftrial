/* ===========================================================================
 * CardBluff — Drawing layer. Procedural premium table & background, the custom
 * (original, non-trademarked) CardBluff card back, card face compositing with
 * dynamic glow/shadow/lift, avatar pods, buttons, panels and the wild colour
 * wheel. Heavy art (card back, felt table) is pre-rendered to offscreen
 * canvases and blitted, so the per-frame cost stays tiny.
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});
  const { TAU, clamp, lerp } = CB.util;
  const Colors = CB.Colors;
  const CARD_AR = 164 / 255; // width / height

  /* --------------------------- Path primitives --------------------------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ----------------------- Offscreen helper ------------------------------ */
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }

  /* --------------------- Procedural CardBluff card back ------------------ */
  let _backCache = null;
  function buildBack() {
    const W = 280, H = Math.round(280 / CARD_AR); // hi-res master
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const r = W * 0.10;
    // outer white rim
    ctx.fillStyle = '#f6f8fc';
    roundRectPath(ctx, 0, 0, W, H, r); ctx.fill();
    // inner deep-navy body
    const inset = W * 0.055;
    const g = ctx.createLinearGradient(0, inset, 0, H - inset);
    g.addColorStop(0, '#1b3766'); g.addColorStop(0.5, '#102347'); g.addColorStop(1, '#0a1830');
    ctx.fillStyle = g;
    roundRectPath(ctx, inset, inset, W - inset * 2, H - inset * 2, r * 0.8); ctx.fill();
    // faint diagonal weave
    ctx.save();
    roundRectPath(ctx, inset, inset, W - inset * 2, H - inset * 2, r * 0.8); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 3;
    for (let i = -H; i < W; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); }
    ctx.restore();
    // central tilted red oval (brand mark)
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.rotate(-0.5);
    const og = ctx.createLinearGradient(0, -H * 0.32, 0, H * 0.32);
    og.addColorStop(0, '#ef4b56'); og.addColorStop(1, '#c4222d');
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.ellipse(0, 0, W * 0.30, H * 0.40, 0, 0, TAU); ctx.fill();
    ctx.lineWidth = W * 0.022; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.restore();
    // four-colour diamond emblem (CardBluff's four suits)
    ctx.save();
    ctx.translate(W / 2, H / 2);
    const d = W * 0.14;
    const quad = [[Colors.red, -1, -1], [Colors.blue, 1, -1], [Colors.yellow, -1, 1], [Colors.green, 1, 1]];
    ctx.rotate(0.0);
    for (const [col, sx, sy] of quad) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx * d, 0);
      ctx.lineTo(0, sy * d);
      ctx.closePath(); ctx.fill();
    }
    ctx.lineWidth = W * 0.012; ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -d * 1.0); ctx.lineTo(d * 1.0, 0); ctx.lineTo(0, d * 1.0); ctx.lineTo(-d * 1.0, 0); ctx.closePath();
    ctx.stroke();
    ctx.restore();
    _backCache = c;
  }
  function drawBack(ctx, w, h) {
    if (!_backCache) buildBack();
    ctx.drawImage(_backCache, -w / 2, -h / 2, w, h);
  }

  /* ----------------------------- Card faces ------------------------------ */
  // sprite: { card, x, y, rot, scale, faceUp, glow(0..1), glowColor, lift }
  function cardImageKey(card) {
    if (card.kind === 'wild') return 'card_wild_wild';
    if (card.kind === 'wild4') return 'card_wild_wild4';
    const v = card.kind === 'number' ? String(card.value)
      : (card.kind === 'draw2' ? 'draw2' : card.kind === 'skip' ? 'skip' : 'reverse');
    return 'card_' + card.color + '_' + v;
  }

  function drawCardSprite(ctx, sp, w, h) {
    const card = sp.card;
    ctx.save();
    ctx.translate(sp.x, sp.y - (sp.lift || 0));
    ctx.rotate(sp.rot || 0);
    if (sp.sx != null || sp.sy != null) ctx.scale(sp.sx == null ? 1 : sp.sx, sp.sy == null ? 1 : sp.sy);
    const s = sp.scale || 1;
    const cw = w * s, ch = h * s;

    // drop shadow (lifted cards cast a larger softer shadow)
    const lift = sp.lift || 0;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,' + (0.32 + Math.min(0.22, lift / 240)) + ')';
    ctx.shadowBlur = 12 + lift * 0.18 + (sp.hover ? 8 : 0);
    ctx.shadowOffsetY = 6 + lift * 0.10;
    ctx.fillStyle = '#0b1830';
    roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, cw * 0.12);
    ctx.fill();
    ctx.restore();

    // playable / selection glow
    if (sp.glow && sp.glow > 0.01) {
      ctx.save();
      ctx.shadowColor = sp.glowColor || Colors.glow.wild;
      ctx.shadowBlur = 24 * sp.glow + 8;
      ctx.lineWidth = 4 * sp.glow + 1.5;
      ctx.strokeStyle = sp.glowColor || 'rgba(255,255,255,0.95)';
      roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, cw * 0.12);
      ctx.stroke();
      ctx.restore();
    }

    if (sp.faceUp) {
      const img = CB.Assets.get(cardImageKey(card));
      if (img && img.width) {
        ctx.drawImage(img, -cw / 2, -ch / 2, cw, ch);
      } else {
        // fallback vector face if an image failed to load
        drawFallbackFace(ctx, card, cw, ch);
      }
      // chosen-colour tint chip for wilds in the discard pile
      if ((card.kind === 'wild' || card.kind === 'wild4') && card.chosenColor) {
        ctx.fillStyle = Colors[card.chosenColor];
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = cw * 0.02;
        const cr = cw * 0.13;
        roundRectPath(ctx, cw / 2 - cr * 2.1, -ch / 2 + cr * 0.5, cr * 1.6, cr * 1.6, cr * 0.35);
        ctx.fill(); ctx.stroke();
      }
    } else {
      drawBack(ctx, cw, ch);
    }
    ctx.restore();
  }

  function drawFallbackFace(ctx, card, w, h) {
    const col = card.color ? Colors[card.color] : '#111';
    ctx.fillStyle = '#fff';
    roundRectPath(ctx, -w / 2, -h / 2, w, h, w * 0.1); ctx.fill();
    ctx.fillStyle = col;
    roundRectPath(ctx, -w / 2 + w * 0.07, -h / 2 + w * 0.07, w - w * 0.14, h - w * 0.14, w * 0.08); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold ' + (h * 0.4) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(CB.Core.cardLabel(card), 0, 0);
  }

  /* ------------------------------ Avatars -------------------------------- */
  function avatarPod(ctx, opt) {
    // opt: {x, y, r, img, name, count, active, pulse, dir, danger, said}
    const { x, y, r } = opt;
    ctx.save();
    // turn highlight ring
    if (opt.active) {
      const p = 0.5 + 0.5 * Math.sin(opt.pulse * 4);
      ctx.save();
      ctx.shadowColor = 'rgba(255,221,90,0.95)'; ctx.shadowBlur = 22 + p * 16;
      ctx.lineWidth = 5 + p * 2; ctx.strokeStyle = '#ffd75a';
      ctx.beginPath(); ctx.arc(x, y, r + 6, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // base disc
    ctx.fillStyle = '#0d1c33';
    ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU); ctx.fill();
    // avatar image clipped to circle
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    const img = opt.img;
    if (img && img.width) ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    else { ctx.fillStyle = '#27406b'; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.restore();
    // rim
    ctx.lineWidth = 3.5; ctx.strokeStyle = opt.active ? '#ffd75a' : 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();

    // name plate
    ctx.font = '700 ' + Math.round(r * 0.42) + 'px Fredoka, Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const name = opt.name || '';
    const nw = ctx.measureText(name).width + r * 0.6;
    const ny = y + r + r * 0.55;
    ctx.fillStyle = 'rgba(8,18,33,0.85)';
    roundRectPath(ctx, x - nw / 2, ny - r * 0.34, nw, r * 0.68, r * 0.2); ctx.fill();
    ctx.fillStyle = '#eef4ff'; ctx.fillText(name, x, ny + 1);

    // card-count badge
    if (opt.count != null) {
      const bx = x + r * 0.78, by = y - r * 0.78, br = r * 0.42;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 6;
      ctx.fillStyle = opt.danger ? '#e23b3b' : '#1d63b8';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(br * 1.05) + 'px Fredoka, Arial';
      ctx.fillText(String(opt.count), bx, by + 1);
    }
    // "BLUFF!" tag when down to one card
    if (opt.said) {
      const tx = x - r * 0.9, ty = y - r * 0.78;
      ctx.fillStyle = '#ffd75a';
      ctx.font = '800 ' + Math.round(r * 0.34) + 'px Fredoka, Arial';
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 5;
      ctx.fillText('BLUFF!', tx, ty); ctx.restore();
    }
    ctx.restore();
  }

  /* ------------------------------ Buttons -------------------------------- */
  class Button {
    constructor(o) {
      Object.assign(this, { x: 0, y: 0, w: 200, h: 60, label: '', color: '#1d63b8',
        text: '#fff', font: null, radius: null, icon: null, enabled: true, visible: true,
        onClick: null, scale: 1, _press: 0, _hover: 0 });
      Object.assign(this, o);
    }
    hit(px, py) {
      if (!this.visible || !this.enabled) return false;
      return px >= this.x - this.w / 2 && px <= this.x + this.w / 2 &&
             py >= this.y - this.h / 2 && py <= this.y + this.h / 2;
    }
    draw(ctx) {
      if (!this.visible) return;
      const s = this.scale * (1 - this._press * 0.06) * (1 + this._hover * 0.03);
      const w = this.w * s, h = this.h * s;
      const r = this.radius != null ? this.radius : h * 0.32;
      ctx.save();
      ctx.translate(this.x, this.y + this._press * 3);
      ctx.globalAlpha = this.enabled ? 1 : 0.45;
      // shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 14 - this._press * 6; ctx.shadowOffsetY = 7 - this._press * 4;
      ctx.fillStyle = '#000';
      roundRectPath(ctx, -w / 2, -h / 2, w, h, r); ctx.fill();
      ctx.restore();
      // body gradient
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, shade(this.color, 1.18)); g.addColorStop(1, shade(this.color, 0.82));
      ctx.fillStyle = g;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, r); ctx.fill();
      // glossy top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundRectPath(ctx, -w / 2 + w * 0.04, -h / 2 + h * 0.10, w * 0.92, h * 0.4, r * 0.7); ctx.fill();
      // hover sheen
      if (this._hover > 0.01) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * this._hover) + ')'; ctx.lineWidth = 2; roundRectPath(ctx, -w / 2, -h / 2, w, h, r); ctx.stroke(); }
      // label
      ctx.fillStyle = this.text;
      ctx.font = this.font || ('800 ' + Math.round(h * 0.42) + 'px Fredoka, Arial');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 2;
      ctx.fillText(this.label, 0, 1); ctx.restore();
      ctx.restore();
    }
    update(dt, hovering) {
      const hv = hovering && this.enabled ? 1 : 0;
      this._hover += (hv - this._hover) * Math.min(1, dt * 14);
      const pr = this._down ? 1 : 0;
      this._press += (pr - this._press) * Math.min(1, dt * 20);
    }
  }
  function shade(hex, f) {
    const c = CB.hexToRgb(hex);
    const r = clamp(Math.round(c.r * f), 0, 255), g = clamp(Math.round(c.g * f), 0, 255), b = clamp(Math.round(c.b * f), 0, 255);
    return `rgb(${r},${g},${b})`;
  }

  /* ----------------------------- Color wheel ----------------------------- */
  function colorWheel(ctx, cx, cy, R, hoverColor, t) {
    const cols = [['red', -Math.PI, -Math.PI / 2], ['blue', -Math.PI / 2, 0], ['green', 0, Math.PI / 2], ['yellow', Math.PI / 2, Math.PI]];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(t * 0.6) * 0.04);
    for (const [name, a0, a1] of cols) {
      const isH = hoverColor === name;
      ctx.save();
      if (isH) { ctx.shadowColor = Colors.glow[name]; ctx.shadowBlur = 30; }
      const g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
      g.addColorStop(0, shade(Colors[name], 1.25)); g.addColorStop(1, shade(Colors[name], isH ? 1.0 : 0.78));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, R * (isH ? 1.06 : 1), a0, a1); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // separators + hub
    ctx.strokeStyle = 'rgba(10,18,33,0.9)'; ctx.lineWidth = R * 0.05;
    for (const [, a0] of cols) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * R, Math.sin(a0) * R); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#0d1c33'; ctx.beginPath(); ctx.arc(0, 0, R * 0.26, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(R * 0.16) + 'px Fredoka, Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('PICK', 0, 1);
    ctx.restore();
  }
  function colorWheelHit(px, py, cx, cy, R) {
    const dx = px - cx, dy = py - cy;
    if (dx * dx + dy * dy > R * R * 1.13 || dx * dx + dy * dy < (R * 0.26) * (R * 0.26)) return null;
    let a = Math.atan2(dy, dx); // -PI..PI
    if (a >= -Math.PI && a < -Math.PI / 2) return 'red';
    if (a >= -Math.PI / 2 && a < 0) return 'blue';
    if (a >= 0 && a < Math.PI / 2) return 'green';
    return 'yellow';
  }

  /* -------------------------- Panels & text ------------------------------ */
  function panel(ctx, x, y, w, h, r, alpha) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(22,40,70,' + (alpha == null ? 0.96 : alpha) + ')');
    g.addColorStop(1, 'rgba(12,24,46,' + (alpha == null ? 0.98 : alpha) + ')');
    ctx.fillStyle = g;
    roundRectPath(ctx, x, y, w, h, r); ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    roundRectPath(ctx, x, y, w, h, r); ctx.stroke();
  }

  /* -------------------------- Procedural table --------------------------- */
  let _tableCache = null, _tableKey = '';
  function buildTable(W, H, accent) {
    const key = W + 'x' + H + ':' + accent;
    if (_tableKey === key && _tableCache) return _tableCache;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    // deep room background
    const bg = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.1, W / 2, H * 0.5, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#12314a'); bg.addColorStop(0.55, '#0c2236'); bg.addColorStop(1, '#050d18');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // table ellipse geometry
    const cx = W / 2, cy = H * 0.52;
    const rx = Math.min(W * 0.46, 760), ry = Math.min(H * 0.40, 430);

    // table drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 30;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.restore();

    // wooden rim
    const woodOuter = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    woodOuter.addColorStop(0, '#7a4a23'); woodOuter.addColorStop(0.5, '#5a3417'); woodOuter.addColorStop(1, '#3c2110');
    ctx.fillStyle = woodOuter;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    // rim sheen
    ctx.strokeStyle = 'rgba(255,210,150,0.25)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx - 4, ry - 4, 0, 0, TAU); ctx.stroke();

    // felt
    const feltRx = rx * 0.9, feltRy = ry * 0.86;
    const base = Colors[accent] || Colors.green;
    const feltLight = shade(base, 1.15), feltMid = shade(base, 0.62), feltDark = shade(base, 0.34);
    const fg = ctx.createRadialGradient(cx, cy - feltRy * 0.18, feltRy * 0.15, cx, cy, feltRx);
    fg.addColorStop(0, feltLight); fg.addColorStop(0.6, feltMid); fg.addColorStop(1, feltDark);
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(cx, cy, feltRx, feltRy, 0, 0, TAU); ctx.fill();

    // felt noise speckle for texture
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, feltRx, feltRy, 0, 0, TAU); ctx.clip();
    for (let i = 0; i < 1400; i++) {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random());
      const px = cx + Math.cos(a) * feltRx * rr, py = cy + Math.sin(a) * feltRy * rr;
      ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.03) + ')';
      ctx.fillRect(px, py, 2, 2);
    }
    // inner accent ring
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy, feltRx * 0.62, feltRy * 0.62, 0, 0, TAU); ctx.stroke();
    // center brand wordmark, subtle
    ctx.globalAlpha = 0.10; ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(feltRy * 0.26) + 'px Fredoka, Arial Black, Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CARDBLUFF', cx, cy);
    ctx.globalAlpha = 1;
    ctx.restore();

    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    _tableCache = c; _tableKey = key;
    return c;
  }

  CB.Draw = {
    CARD_AR, roundRectPath, makeCanvas,
    buildBack, drawBack, drawCardSprite, cardImageKey,
    avatarPod, Button, shade, colorWheel, colorWheelHit, panel,
    buildTable,
  };
})(typeof window !== 'undefined' ? window : globalThis);
