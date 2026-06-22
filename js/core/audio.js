/* ===========================================================================
 * CardBluff — Audio engine. All sound effects + ambient music are synthesized
 * with the Web Audio API, so the game needs zero audio asset files and works
 * fully offline. Lazily initialised on first user gesture (autoplay policy).
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.enabled = true;
      this.musicEnabled = true;
      this.started = false;
      this._musicTimer = null;
      this._musicStep = 0;
    }

    init() {
      if (this.started) return;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) { this.enabled = false; return; }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);
      this.started = true;
    }
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

    setSfx(on) { this.enabled = on; }
    setMusic(on) {
      this.musicEnabled = on;
      if (!this.musicGain) return;
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.linearRampToValueAtTime(on ? 0.18 : 0.0, now + 0.6);
    }

    _env(node, t, a, d, peak, sus) {
      const g = node.gain; const now = this.ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(0.0001, now);
      g.exponentialRampToValueAtTime(peak, now + a);
      if (sus != null) {
        g.exponentialRampToValueAtTime(Math.max(0.0001, sus), now + a + d * 0.4);
        g.exponentialRampToValueAtTime(0.0001, now + t);
      } else {
        g.exponentialRampToValueAtTime(0.0001, now + t);
      }
    }

    _tone(freq, dur, type, vol, opt) {
      if (!this.enabled || !this.ctx) return;
      opt = opt || {};
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      if (opt.glideTo) {
        o.frequency.setValueAtTime(freq, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(opt.glideTo, this.ctx.currentTime + dur * (opt.glideT || 0.9));
      }
      let node = o;
      if (opt.filter) {
        const f = this.ctx.createBiquadFilter();
        f.type = opt.filter; f.frequency.value = opt.cutoff || 1200;
        if (opt.q) f.Q.value = opt.q;
        o.connect(f); node = f;
      }
      node.connect(g); g.connect(this.sfxGain);
      this._env(g, dur, opt.attack || 0.005, dur, vol || 0.3, opt.sustain);
      const now = this.ctx.currentTime;
      o.start(now); o.stop(now + dur + 0.05);
    }

    _noise(dur, vol, opt) {
      if (!this.enabled || !this.ctx) return;
      opt = opt || {};
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = opt.filter || 'bandpass';
      f.frequency.value = opt.cutoff || 1800;
      f.Q.value = opt.q || 0.8;
      if (opt.sweepTo) f.frequency.exponentialRampToValueAtTime(opt.sweepTo, this.ctx.currentTime + dur);
      const g = this.ctx.createGain();
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      this._env(g, dur, opt.attack || 0.004, dur, vol || 0.3);
      src.start(); src.stop(this.ctx.currentTime + dur + 0.02);
    }

    /* --------------------------- SFX library --------------------------- */
    play(name) {
      if (!this.enabled || !this.ctx) return;
      this.resume();
      switch (name) {
        case 'deal':   this._noise(0.16, 0.22, { filter: 'highpass', cutoff: 900, sweepTo: 2600 }); break;
        case 'whoosh': this._noise(0.22, 0.18, { filter: 'bandpass', cutoff: 700, q: 0.6, sweepTo: 2400 }); break;
        case 'place':
          this._noise(0.10, 0.30, { filter: 'lowpass', cutoff: 2600 });
          this._tone(180, 0.14, 'sine', 0.28, { glideTo: 90 });
          break;
        case 'draw':   this._tone(520, 0.13, 'triangle', 0.22, { glideTo: 760 }); break;
        case 'hover':  this._tone(880, 0.05, 'sine', 0.07); break;
        case 'click':  this._tone(660, 0.07, 'square', 0.14, { glideTo: 880 }); break;
        case 'error':  this._tone(150, 0.22, 'sawtooth', 0.22, { glideTo: 110, filter: 'lowpass', cutoff: 900 }); break;
        case 'skip':
          this._tone(740, 0.10, 'square', 0.18, { glideTo: 420 });
          this._tone(420, 0.12, 'square', 0.14, { glideTo: 300, attack: 0.08 });
          break;
        case 'reverse':
          this._tone(330, 0.26, 'triangle', 0.20, { glideTo: 880 });
          this._tone(880, 0.26, 'triangle', 0.12, { glideTo: 330, attack: 0.12 });
          break;
        case 'draw2':
          this._tone(300, 0.10, 'square', 0.18, { glideTo: 380 });
          setTimeout(() => this._tone(380, 0.12, 'square', 0.18, { glideTo: 480 }), 90);
          break;
        case 'wild':
          [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this._tone(f, 0.2, 'sine', 0.13, { filter: 'lowpass', cutoff: 4000 }), i * 55));
          break;
        case 'draw4':
          [392, 330, 262].forEach((f, i) => setTimeout(() => this._tone(f, 0.18, 'sawtooth', 0.16, { filter: 'lowpass', cutoff: 1600 }), i * 70));
          this._noise(0.3, 0.18, { filter: 'bandpass', cutoff: 500, sweepTo: 120 });
          break;
        case 'bluff':
          [659, 880, 1175].forEach((f, i) => setTimeout(() => this._tone(f, 0.16, 'square', 0.16), i * 70));
          break;
        case 'turn':   this._tone(660, 0.12, 'sine', 0.10, { glideTo: 990 }); break;
        case 'win': {
          const seq = [523, 659, 784, 1047, 1319];
          seq.forEach((f, i) => setTimeout(() => { this._tone(f, 0.4, 'triangle', 0.22); this._tone(f / 2, 0.4, 'sine', 0.1); }, i * 120));
          break;
        }
        case 'lose':
          [440, 392, 330, 262].forEach((f, i) => setTimeout(() => this._tone(f, 0.35, 'sine', 0.18, { filter: 'lowpass', cutoff: 1400 }), i * 160));
          break;
        case 'catch':
          this._tone(990, 0.08, 'square', 0.18);
          setTimeout(() => this._tone(1320, 0.12, 'square', 0.16), 70);
          break;
        default: break;
      }
    }

    /* ----------------------- Ambient background loop -------------------- */
    startMusic() {
      if (!this.ctx || this._musicTimer) return;
      this.setMusic(this.musicEnabled);
      // Gentle lounge-y arpeggio in A minor pentatonic, low volume.
      const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
      const bass  = [110, 110, 146.83, 130.81];
      const step = () => {
        if (!this.ctx) return;
        const n = this._musicStep++;
        const t = this.ctx.currentTime;
        // arpeggio note
        const f = scale[(Math.floor(n * 1.3) % scale.length)];
        this._mtone(f, 0.9, 'triangle', 0.05);
        if (n % 4 === 0) this._mtone(bass[(n / 4) % bass.length], 1.6, 'sine', 0.06);
        if (n % 8 === 3) this._mtone(scale[(n % scale.length)] * 2, 1.2, 'sine', 0.025);
      };
      this._musicTimer = setInterval(step, 430);
    }
    _mtone(freq, dur, type, vol) {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
      o.connect(f); f.connect(g); g.connect(this.musicGain);
      const now = this.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.start(now); o.stop(now + dur + 0.05);
    }
    stopMusic() { if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; } }
  }

  CB.Audio = new AudioEngine();
})(typeof window !== 'undefined' ? window : globalThis);
