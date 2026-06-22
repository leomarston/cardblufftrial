/* ===========================================================================
 * CardBluff — core utilities: math, easing, RNG, color, tweening, particles
 * No DOM dependencies. Foundation layer of the engine.
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});

  /* ----------------------------- Math helpers ---------------------------- */
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const inverseLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
  const deg = (r) => (r * 180) / Math.PI;
  const rad = (d) => (d * Math.PI) / 180;
  // shortest angular interpolation
  function lerpAngle(a, b, t) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return a + d * t;
  }

  /* ------------------------------- Random -------------------------------- */
  // mulberry32 — small deterministic PRNG (seedable)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const RNG = {
    _r: Math.random,
    seed(s) { this._r = mulberry32(s); },
    useNative() { this._r = Math.random; },
    next() { return this._r(); },
    range(lo, hi) { return lo + this._r() * (hi - lo); },
    int(lo, hi) { return Math.floor(lo + this._r() * (hi - lo + 1)); },
    chance(p) { return this._r() < p; },
    pick(arr) { return arr[Math.floor(this._r() * arr.length)]; },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this._r() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
  };

  /* -------------------------------- Color -------------------------------- */
  // Card palette sampled directly from the provided CC0 art.
  const Colors = {
    red:    '#FC0C18',
    blue:   '#006CB4',
    green:  '#00A830',
    yellow: '#FCD800',
    // brighter glow tints
    glow: {
      red:    'rgba(255,70,80,0.95)',
      blue:   'rgba(60,170,255,0.95)',
      green:  'rgba(60,235,120,0.95)',
      yellow: 'rgba(255,228,70,0.95)',
      wild:   'rgba(255,255,255,0.95)',
    },
    // darker shade for depth
    dark: {
      red:    '#9c0810',
      blue:   '#003a64',
      green:  '#006b1f',
      yellow: '#b09000',
    },
    text:    '#f4f7fb',
    felt:    '#0b6b4f',
    feltDark:'#053a2b',
  };
  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(hex, a) { const c = hexToRgb(hex); return `rgba(${c.r},${c.g},${c.b},${a})`; }
  function mix(h1, h2, t) {
    const a = hexToRgb(h1), b = hexToRgb(h2);
    const r = Math.round(lerp(a.r, b.r, t)), g = Math.round(lerp(a.g, b.g, t)), bl = Math.round(lerp(a.b, b.b, t));
    return `rgb(${r},${g},${bl})`;
  }

  /* ------------------------------- Easing -------------------------------- */
  const Easing = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => t * (2 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outQuart: (t) => 1 - Math.pow(1 - t, 4),
    outQuint: (t) => 1 - Math.pow(1 - t, 5),
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    inBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
    outElastic: (t) => {
      const c4 = (2 * Math.PI) / 3;
      return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    },
    outBounce: (t) => {
      const n1 = 7.5625, d1 = 2.75;
      if (t < 1 / d1) return n1 * t * t;
      if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
      if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
      return n1 * (t -= 2.625 / d1) * t + 0.984375;
    },
  };

  /* -------------------------- Tween / Timeline --------------------------- */
  // Lightweight property tween manager. Tweens mutate target object props.
  class Tween {
    constructor(target, props, dur, opt) {
      opt = opt || {};
      this.target = target;
      this.props = props;
      this.dur = Math.max(0.0001, dur);
      this.ease = opt.ease || Easing.outCubic;
      this.delay = opt.delay || 0;
      this.onComplete = opt.onComplete || null;
      this.onUpdate = opt.onUpdate || null;
      this.angle = opt.angle || null; // array of prop names to interpolate as angles
      this.elapsed = -this.delay;
      this.from = null;
      this.done = false;
    }
    _capture() {
      this.from = {};
      for (const k in this.props) this.from[k] = this.target[k] || 0;
    }
    update(dt) {
      this.elapsed += dt;
      if (this.elapsed < 0) return false;
      if (!this.from) this._capture();
      let t = clamp(this.elapsed / this.dur, 0, 1);
      const e = this.ease(t);
      for (const k in this.props) {
        if (this.angle && this.angle.indexOf(k) >= 0) {
          this.target[k] = lerpAngle(this.from[k], this.props[k], e);
        } else {
          this.target[k] = lerp(this.from[k], this.props[k], e);
        }
      }
      if (this.onUpdate) this.onUpdate(e, this.target);
      if (t >= 1) { this.done = true; if (this.onComplete) this.onComplete(); }
      return this.done;
    }
  }

  const Tweens = {
    list: [],
    to(target, props, dur, opt) { const tw = new Tween(target, props, dur, opt); this.list.push(tw); return tw; },
    // resolves a promise-like via callback after `sec` seconds (uses tween clock)
    delay(sec, cb) { return this.to({ _t: 0 }, { _t: 1 }, sec, { onComplete: cb }); },
    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        if (this.list[i].update(dt)) this.list.splice(i, 1);
      }
    },
    clear() { this.list.length = 0; },
    get count() { return this.list.length; },
  };

  /* ----------------------------- Particles ------------------------------- */
  class Particle {
    constructor(o) { this.reset(o); }
    reset(o) {
      this.x = o.x; this.y = o.y;
      this.vx = o.vx || 0; this.vy = o.vy || 0;
      this.ax = o.ax || 0; this.ay = o.ay || 0; // accel (gravity)
      this.life = 0; this.maxLife = o.life || 1;
      this.size = o.size || 4; this.sizeEnd = (o.sizeEnd != null) ? o.sizeEnd : o.size;
      this.color = o.color || '#fff';
      this.color2 = o.color2 || null;
      this.alpha = (o.alpha != null) ? o.alpha : 1;
      this.fade = (o.fade != null) ? o.fade : true;
      this.rot = o.rot || 0; this.vrot = o.vrot || 0;
      this.shape = o.shape || 'circle'; // circle | rect | spark | ring | star
      this.drag = (o.drag != null) ? o.drag : 1;
      this.glow = o.glow || false;
      this.dead = false;
    }
    update(dt) {
      this.life += dt;
      if (this.life >= this.maxLife) { this.dead = true; return; }
      this.vx += this.ax * dt; this.vy += this.ay * dt;
      this.vx *= Math.pow(this.drag, dt * 60);
      this.vy *= Math.pow(this.drag, dt * 60);
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.rot += this.vrot * dt;
    }
    render(ctx) {
      const t = this.life / this.maxLife;
      const a = this.fade ? this.alpha * (1 - t) : this.alpha;
      if (a <= 0.01) return;
      const sz = lerp(this.size, this.sizeEnd, t);
      ctx.save();
      ctx.globalAlpha = a;
      const col = this.color2 ? mix(this.color, this.color2, t) : this.color;
      if (this.glow) { ctx.shadowColor = col; ctx.shadowBlur = sz * 2.2; }
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rot);
      ctx.fillStyle = col;
      if (this.shape === 'rect') {
        ctx.fillRect(-sz / 2, -sz * 0.7, sz, sz * 1.4);
      } else if (this.shape === 'spark') {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, sz * 0.35); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0); ctx.stroke();
      } else if (this.shape === 'ring') {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, sz * 0.18);
        ctx.beginPath(); ctx.arc(0, 0, sz, 0, TAU); ctx.stroke();
      } else if (this.shape === 'star') {
        drawStar(ctx, 0, 0, 5, sz, sz * 0.45); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, sz, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
  function drawStar(ctx, cx, cy, spikes, outer, inner) {
    let rot = -Math.PI / 2; const step = Math.PI / spikes;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
    for (let i = 0; i < spikes; i++) {
      rot += step; ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner);
      rot += step; ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
    }
    ctx.closePath();
  }

  class ParticleSystem {
    constructor() { this.particles = []; }
    spawn(o) { this.particles.push(new Particle(o)); }
    // helpers ------------------------------------------------------------
    burst(x, y, opt) {
      opt = opt || {};
      const n = opt.count || 18;
      const spd = opt.speed || 220;
      for (let i = 0; i < n; i++) {
        const ang = opt.angle != null ? opt.angle + RNG.range(-opt.spread || -0.6, opt.spread || 0.6)
                                       : RNG.range(0, TAU);
        const s = spd * RNG.range(0.4, 1);
        this.spawn({
          x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s,
          ay: opt.gravity || 0, drag: opt.drag || 0.9,
          life: (opt.life || 0.6) * RNG.range(0.7, 1.2),
          size: (opt.size || 5) * RNG.range(0.6, 1.3),
          sizeEnd: opt.sizeEnd != null ? opt.sizeEnd : 0,
          color: Array.isArray(opt.color) ? RNG.pick(opt.color) : (opt.color || '#fff'),
          color2: opt.color2 || null,
          shape: opt.shape || 'circle', glow: opt.glow || false,
          vrot: RNG.range(-8, 8), rot: RNG.range(0, TAU),
        });
      }
    }
    dust(x, y, color) {
      for (let i = 0; i < 14; i++) {
        const ang = RNG.range(0, TAU); const s = RNG.range(30, 160);
        this.spawn({ x: x + RNG.range(-10, 10), y: y + RNG.range(-6, 6),
          vx: Math.cos(ang) * s, vy: Math.sin(ang) * s - 30, ay: 280, drag: 0.86,
          life: RNG.range(0.4, 0.8), size: RNG.range(3, 8), sizeEnd: 0,
          color: color || 'rgba(255,255,255,0.5)', shape: 'circle' });
      }
    }
    confetti(x, y, w) {
      const cols = ['#FC0C18', '#006CB4', '#00A830', '#FCD800', '#ffffff', '#ff8ad8', '#7cf'];
      for (let i = 0; i < 60; i++) {
        this.spawn({ x: x + RNG.range(-w / 2, w / 2), y: y + RNG.range(-20, 20),
          vx: RNG.range(-120, 120), vy: RNG.range(-460, -160), ay: 620, drag: 0.99,
          life: RNG.range(1.4, 2.6), size: RNG.range(6, 12), sizeEnd: RNG.range(5, 10),
          color: RNG.pick(cols), shape: 'rect', vrot: RNG.range(-12, 12), fade: true });
      }
    }
    update(dt) {
      const p = this.particles;
      for (let i = p.length - 1; i >= 0; i--) { p[i].update(dt); if (p[i].dead) p.splice(i, 1); }
    }
    render(ctx) { for (const pt of this.particles) pt.render(ctx); }
    get count() { return this.particles.length; }
    clear() { this.particles.length = 0; }
  }

  /* ------------------------------ Exports -------------------------------- */
  CB.util = {
    TAU, clamp, lerp, inverseLerp, smoothstep, dist, dist2, lerpAngle, deg, rad,
    mulberry32, drawStar,
  };
  CB.RNG = RNG;
  CB.Colors = Colors;
  CB.hexToRgb = hexToRgb; CB.rgba = rgba; CB.mix = mix;
  CB.Easing = Easing;
  CB.Tween = Tween; CB.Tweens = Tweens;
  CB.Particle = Particle; CB.ParticleSystem = ParticleSystem;
})(typeof window !== 'undefined' ? window : globalThis);
