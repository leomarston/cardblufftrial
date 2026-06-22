/* ===========================================================================
 * CardBluff — Engine: canvas, HiDPI scaling, fixed-timestep-ish game loop,
 * unified pointer (mouse + touch) input, scene management, image preloader.
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});

  /* ----------------------------- Asset loader ---------------------------- */
  const Assets = {
    images: {},
    _total: 0, _loaded: 0,
    load(manifest, onProgress) {
      const keys = Object.keys(manifest);
      this._total = keys.length; this._loaded = 0;
      if (keys.length === 0) return Promise.resolve();
      return Promise.all(keys.map((key) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.images[key] = img; this._loaded++; if (onProgress) onProgress(this._loaded / this._total, key); resolve(); };
        img.onerror = () => { this._loaded++; if (onProgress) onProgress(this._loaded / this._total, key); resolve(); };
        img.src = manifest[key];
      })));
    },
    get(key) { return this.images[key]; },
  };

  /* ------------------------------- Input --------------------------------- */
  const Input = {
    x: 0, y: 0,
    down: false, justDown: false, justUp: false,
    _scene: null, canvas: null,
    attach(canvas) {
      this.canvas = canvas;
      const rectPt = (e) => {
        const r = canvas.getBoundingClientRect();
        const src = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
        this.x = src.clientX - r.left;
        this.y = src.clientY - r.top;
      };
      const onDown = (e) => {
        rectPt(e); this.down = true; this.justDown = true;
        CB.Audio.init(); CB.Audio.resume(); CB.Audio.startMusic();
        if (this._scene && this._scene.onPointerDown) this._scene.onPointerDown(this.x, this.y);
        if (e.cancelable) e.preventDefault();
      };
      const onMove = (e) => {
        rectPt(e);
        if (this._scene && this._scene.onPointerMove) this._scene.onPointerMove(this.x, this.y);
      };
      const onUp = (e) => {
        rectPt(e); this.down = false; this.justUp = true;
        if (this._scene && this._scene.onPointerUp) this._scene.onPointerUp(this.x, this.y);
        if (e.cancelable) e.preventDefault();
      };
      canvas.addEventListener('mousedown', onDown);
      canvas.addEventListener('mousemove', onMove);
      global.addEventListener('mouseup', onUp);
      canvas.addEventListener('touchstart', onDown, { passive: false });
      canvas.addEventListener('touchmove', onMove, { passive: false });
      canvas.addEventListener('touchend', onUp, { passive: false });
      canvas.addEventListener('touchcancel', onUp, { passive: false });
    },
    setScene(s) { this._scene = s; },
    endFrame() { this.justDown = false; this.justUp = false; },
  };

  /* ------------------------------- Engine -------------------------------- */
  const Engine = {
    canvas: null, ctx: null,
    W: 0, H: 0, dpr: 1,
    scene: null, nextScene: null,
    time: 0, _last: 0, _raf: 0,
    fx: null,            // global particle system (top layer)
    fxBack: null,        // particle system rendered under cards
    paused: false,
    transition: 0,       // 0..1 fade for scene transitions
    _transData: null,

    init(canvasId) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas.getContext('2d');
      this.fx = new CB.ParticleSystem();
      this.fxBack = new CB.ParticleSystem();
      Input.attach(this.canvas);
      this.resize();
      global.addEventListener('resize', () => this.resize());
      global.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
      document.addEventListener('visibilitychange', () => {
        this.paused = document.hidden;
        if (!document.hidden) this._last = performance.now();
      });
    },

    resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2.5);
      this.dpr = dpr;
      const w = this.canvas.clientWidth || global.innerWidth;
      const h = this.canvas.clientHeight || global.innerHeight;
      this.W = w; this.H = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.scene && this.scene.onResize) this.scene.onResize(w, h);
    },

    setScene(scene, instant) {
      if (instant || !this.scene) {
        this._activate(scene);
        return;
      }
      // fade out -> swap -> fade in
      this._transData = { phase: 'out' };
      CB.Tweens.to(this, { transition: 1 }, 0.32, {
        ease: CB.Easing.inOutQuad,
        onComplete: () => {
          this._activate(scene);
          this._transData = { phase: 'in' };
          CB.Tweens.to(this, { transition: 0 }, 0.42, { ease: CB.Easing.inOutQuad, onComplete: () => { this._transData = null; } });
        },
      });
    },
    _activate(scene) {
      if (this.scene && this.scene.exit) this.scene.exit();
      this.scene = scene;
      Input.setScene(scene);
      if (scene.enter) scene.enter(this.W, this.H);
      if (scene.onResize) scene.onResize(this.W, this.H);
    },

    start() {
      this._last = performance.now();
      const loop = (t) => {
        this._raf = requestAnimationFrame(loop);
        let dt = (t - this._last) / 1000;
        this._last = t;
        if (this.paused) return;
        if (dt > 0.05) dt = 0.05; // clamp big frame gaps
        this.time += dt;
        const ts = (this.scene && typeof this.scene.timeScale === 'number') ? this.scene.timeScale : 1;
        CB.Tweens.update(dt * ts);
        this.fxBack.update(dt * ts);
        this.fx.update(dt * ts);
        if (this.scene && this.scene.update) this.scene.update(dt, this.W, this.H);
        this.render();
        Input.endFrame();
      };
      this._raf = requestAnimationFrame(loop);
    },

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.W, this.H);
      if (this.scene && this.scene.render) this.scene.render(ctx, this.W, this.H);
      // scene-transition fade veil
      if (this.transition > 0.001) {
        ctx.save();
        ctx.globalAlpha = this.transition;
        ctx.fillStyle = '#06121f';
        ctx.fillRect(0, 0, this.W, this.H);
        ctx.restore();
      }
    },
  };

  CB.Assets = Assets;
  CB.Input = Input;
  CB.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
