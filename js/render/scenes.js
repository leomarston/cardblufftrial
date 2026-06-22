/* ===========================================================================
 * CardBluff — Scenes: Menu and Game.
 * The Game scene drives an async turn loop, sequencing tween-based animations
 * for dealing, playing, drawing, action effects, the "BLUFF!" call mechanic,
 * particles, screen shake and floating action text.
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});
  const D = CB.Draw, U = CB.util, E = CB.Easing, Colors = CB.Colors;
  const { clamp, lerp, TAU } = U;

  /* small async helpers shared by scenes */
  function wait(s) { return new Promise((res) => CB.Tweens.delay(s, res)); }
  function animate(target, props, dur, opt) {
    return new Promise((res) => {
      opt = opt || {}; const oc = opt.onComplete;
      opt.onComplete = () => { if (oc) oc(); res(); };
      CB.Tweens.to(target, props, dur, opt);
    });
  }

  /* ======================================================================
   *  MENU SCENE
   * ==================================================================== */
  const MenuScene = {
    t: 0, titleS: 0, buttons: {}, avatarHover: -1, showHelp: false,
    deco: [], _helpScroll: 0,

    enter(W, H) {
      this.t = 0; this.titleS = 0; this.showHelp = false;
      CB.Audio.startMusic();
      this.buttons.play = new D.Button({ label: '▶  PLAY', color: '#22a657', w: 300, h: 78, onClick: () => this.startGame() });
      this.buttons.help = new D.Button({ label: 'HOW TO PLAY', color: '#1d63b8', w: 300, h: 60, onClick: () => { this.showHelp = !this.showHelp; this._helpScroll = 0; CB.Audio.play('click'); } });
      this.buttons.sound = new D.Button({ label: CB.App.sound ? '🔊' : '🔈', color: '#244a78', w: 56, h: 56, radius: 28, font: '700 26px Arial', onClick: () => { CB.App.sound = !CB.App.sound; CB.Audio.setSfx(CB.App.sound); this.buttons.sound.label = CB.App.sound ? '🔊' : '🔈'; CB.Audio.play('click'); CB.App.save(); } });
      this.buttons.music = new D.Button({ label: CB.App.music ? '♪' : '♪̸', color: '#244a78', w: 56, h: 56, radius: 28, font: '700 26px Arial', onClick: () => { CB.App.music = !CB.App.music; CB.Audio.setMusic(CB.App.music); this.buttons.music.label = CB.App.music ? '♪' : '♪̸'; CB.Audio.play('click'); CB.App.save(); } });
      // build decorative drifting cards
      this.deco = [];
      const keys = [];
      for (const c of ['red', 'blue', 'green', 'yellow']) for (const v of ['0', '5', 'skip', 'reverse', 'draw2']) keys.push('card_' + c + '_' + v);
      keys.push('card_wild_wild', 'card_wild_wild4');
      for (let i = 0; i < 9; i++) {
        this.deco.push({ key: CB.RNG.pick(keys), x: CB.RNG.range(0, W), y: CB.RNG.range(0, H),
          rot: CB.RNG.range(-0.5, 0.5), vrot: CB.RNG.range(-0.15, 0.15), vy: CB.RNG.range(-18, -6),
          s: CB.RNG.range(0.5, 1.0), a: CB.RNG.range(0.05, 0.16) });
      }
      animate(this, { titleS: 1 }, 0.7, { ease: E.outBack });
      this.onResize(W, H);
    },
    exit() {},

    onResize(W, H) {
      const cx = W / 2;
      this.buttons.play.x = cx; this.buttons.play.y = H * 0.58;
      this.buttons.help.x = cx; this.buttons.help.y = H * 0.58 + 88;
      this.buttons.sound.x = W - 50; this.buttons.sound.y = 50;
      this.buttons.music.x = W - 116; this.buttons.music.y = 50;
    },

    startGame() {
      CB.Audio.play('click');
      CB.Engine.setScene(IntroScene);
    },

    update(dt, W, H) {
      this.t += dt;
      for (const k in this.buttons) {
        const b = this.buttons[k];
        b.update(dt, b.hit(CB.Input.x, CB.Input.y));
      }
      // drift deco cards
      for (const d of this.deco) {
        d.y += d.vy * dt; d.rot += d.vrot * dt;
        if (d.y < -180) { d.y = H + 180; d.x = CB.RNG.range(0, W); }
      }
      // occasional ambient sparkle
      if (CB.RNG.chance(dt * 1.2)) CB.Engine.fxBack.spawn({ x: CB.RNG.range(0, W), y: CB.RNG.range(0, H), vy: -CB.RNG.range(6, 20), life: CB.RNG.range(3, 6), size: CB.RNG.range(1, 3), color: 'rgba(255,255,255,0.5)', fade: true, drag: 1 });
    },

    render(ctx, W, H) {
      // background gradient
      const g = ctx.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H * 0.5, Math.max(W, H) * 0.8);
      g.addColorStop(0, '#143a5a'); g.addColorStop(0.6, '#0c2236'); g.addColorStop(1, '#050d18');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // drifting deco cards
      const ch = clamp(H * 0.22, 90, 200), cw = ch * D.CARD_AR;
      for (const d of this.deco) {
        ctx.save(); ctx.globalAlpha = d.a;
        D.drawCardSprite(ctx, { card: keyToCard(d.key), x: d.x, y: d.y, rot: d.rot, scale: d.s, faceUp: true }, cw, ch);
        ctx.restore();
      }
      CB.Engine.fxBack.render(ctx);

      // title
      ctx.save();
      ctx.translate(W / 2, H * 0.30);
      const bob = Math.sin(this.t * 1.5) * 6;
      ctx.translate(0, bob);
      ctx.scale(this.titleS, this.titleS);
      const big = clamp(W * 0.12, 54, 132);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + big + 'px Fredoka, Arial Black, Arial';
      // "CARD"
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8;
      const cardW = ctx.measureText('CARD').width, bluffW = ctx.measureText('BLUFF').width;
      const gap = big * 0.12; const tot = cardW + gap + bluffW;
      ctx.fillStyle = '#f4f7fb';
      ctx.textAlign = 'left';
      ctx.fillText('CARD', -tot / 2, 0);
      // "BLUFF" with four-color gradient
      const bx = -tot / 2 + cardW + gap;
      const lg = ctx.createLinearGradient(bx, 0, bx + bluffW, 0);
      lg.addColorStop(0, Colors.red); lg.addColorStop(0.34, Colors.yellow); lg.addColorStop(0.67, Colors.green); lg.addColorStop(1, Colors.blue);
      ctx.fillStyle = lg;
      ctx.fillText('BLUFF', bx, 0);
      ctx.restore();
      // tagline
      ctx.fillStyle = 'rgba(230,240,255,0.85)';
      ctx.font = '600 ' + (big * 0.2) + 'px Fredoka, Arial';
      ctx.textAlign = 'center';
      ctx.fillText('The Ultimate Card Showdown', 0, big * 0.62);
      ctx.restore();

      this.buttons.play.draw(ctx);
      this.buttons.help.draw(ctx);
      this.buttons.sound.draw(ctx);
      this.buttons.music.draw(ctx);

      // hint
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '600 14px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('Choose your character & rules on the next screen', W / 2, H * 0.78);
      // footer
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.font = '500 13px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('You vs 3 AI opponents · Match colour or number · Empty your hand to win', W / 2, H - 18);

      if (this.showHelp) this.renderHelp(ctx, W, H);
    },

    renderHelp(ctx, W, H) {
      ctx.fillStyle = 'rgba(4,10,20,0.78)'; ctx.fillRect(0, 0, W, H);
      const pw = clamp(W * 0.8, 320, 680), ph = clamp(H * 0.78, 360, 600);
      const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
      D.panel(ctx, px, py, pw, ph, 22);
      ctx.fillStyle = '#ffd75a'; ctx.font = '800 30px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('How to Play', W / 2, py + 46);
      const lines = [
        ['Goal', 'Be the first to empty your hand.'],
        ['Match', 'Play a card matching the COLOUR, NUMBER or SYMBOL of the top card.'],
        ['Wild', 'Wild cards may be played any time — you choose the next colour.'],
        ['+2 / +4', 'Next player draws 2 or 4 cards and is skipped (or stacks, if enabled).'],
        ['Skip', 'Next player loses their turn.'],
        ['Reverse', 'Reverses the direction of play.'],
        ['Draw', 'No playable card? Draw one. If it plays, you may use it.'],
        ['BLUFF!', 'When you reach ONE card, press BLUFF in time — or get caught for +2!'],
        ['Catch', 'Tap an opponent the moment they reach one card without calling it.'],
      ];
      let yy = py + 86;
      const lh = (ph - 120) / lines.length;
      for (const [k, v] of lines) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#7fd0ff'; ctx.font = '800 17px Fredoka, Arial';
        ctx.fillText(k, px + 30, yy);
        ctx.fillStyle = '#dfe9f7'; ctx.font = '500 15px Fredoka, Arial';
        wrapText(ctx, v, px + 130, yy, pw - 160, 19);
        yy += lh;
      }
      ctx.fillStyle = '#7fd0ff'; ctx.font = '700 16px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('— tap anywhere to close —', W / 2, py + ph - 22);
    },

    onPointerDown(x, y) {
      if (this.showHelp) { this.showHelp = false; CB.Audio.play('click'); return; }
      for (const k in this.buttons) { if (this.buttons[k].hit(x, y)) { this.buttons[k]._down = true; } }
    },
    onPointerMove(x, y) {},
    onPointerUp(x, y) {
      for (const k in this.buttons) { const b = this.buttons[k]; if (b._down) { b._down = false; if (b.hit(x, y) && b.onClick) b.onClick(); } }
    },
  };

  function keyToCard(key) {
    // 'card_red_5' / 'card_wild_wild4'
    const parts = key.split('_');
    const color = parts[1], v = parts.slice(2).join('_');
    if (color === 'wild') return { kind: v === 'wild4' ? 'wild4' : 'wild', color: null, value: null, chosenColor: null };
    if (v === 'skip' || v === 'reverse' || v === 'draw2') return { kind: v, color, value: null };
    return { kind: 'number', color, value: parseInt(v, 10) };
  }
  function wrapText(ctx, text, x, y, maxW, lh) {
    const words = text.split(' '); let line = '', yy = y;
    for (const w of words) {
      const t = line + w + ' ';
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w + ' '; yy += lh; }
      else line = t;
    }
    ctx.fillText(line, x, yy);
  }

  /* ======================================================================
   *  GAME SCENE
   * ==================================================================== */
  const GameScene = {
    game: null, sp: {}, discardSprites: [], geo: null, t: 0,
    alive: false, busy: false, human: null, colorPick: null,
    toasts: [], shake: { x: 0, y: 0, mag: 0 }, buttons: {},
    dirSpin: 0, result: null, hoverCard: null, catchTargets: [],
    dimColor: 0, _colorFlash: { a: 0, c: '#fff' },

    enter(W, H) {
      this.alive = true; this.busy = true; this.t = 0;
      this.sp = {}; this.discardSprites = []; this.toasts = []; this.result = null;
      this.human = null; this.colorPick = null; this.catchTargets = [];
      this.shake = { x: 0, y: 0, mag: 0 }; this.dirSpin = 0;
      CB.Audio.startMusic();
      CB.Core.setRandom(() => CB.RNG.next());
      // use the match prepared by the intro screen, or generate a fresh one
      let defs = CB.App.match; CB.App.match = null;
      if (!defs || defs.length !== 4) defs = buildMatchDefs();
      this.game = new CB.Core.Game({ rules: { stacking: CB.App.stacking } });
      this.game.setupPlayers(defs);
      this.game.deal(7);

      // buttons
      this.timeScale = 1;
      this.pause = { open: false, view: 'main', s: 0 };
      this.buttons.menu = new D.Button({ label: '☰', color: '#1c3b63', w: 50, h: 50, radius: 14, font: '700 24px Arial', onClick: () => this.openPause() });
      this.buttons.draw = new D.Button({ label: 'DRAW', color: '#22a657', w: 150, h: 60, visible: false, onClick: () => this.humanDraw() });
      this.buttons.bluff = new D.Button({ label: 'BLUFF!', color: '#e2a200', w: 150, h: 60, visible: false, onClick: () => this.humanCallBluff() });
      this.buttons.pass = new D.Button({ label: 'PASS', color: '#7a5cff', w: 130, h: 54, visible: false, onClick: () => this.humanPass() });
      this.buttons.again = new D.Button({ label: '▶  PLAY AGAIN', color: '#22a657', w: 280, h: 70, visible: false, onClick: () => this.restart() });
      this.buttons.toMenu = new D.Button({ label: 'MAIN MENU', color: '#1d63b8', w: 280, h: 60, visible: false, onClick: () => { CB.Audio.play('click'); CB.App.match = null; CB.Engine.setScene(MenuScene); } });
      // pause-popup buttons
      this.pauseBtns = {
        cont: new D.Button({ label: '▶  CONTINUE', color: '#22a657', w: 264, h: 60, onClick: () => this.closePause() }),
        settings: new D.Button({ label: '⚙  SETTINGS', color: '#1d63b8', w: 264, h: 60, onClick: () => { this.pause.view = 'settings'; CB.Audio.play('click'); } }),
        quit: new D.Button({ label: 'MAIN MENU', color: '#9c3030', w: 264, h: 60, onClick: () => { CB.Audio.play('click'); CB.App.match = null; CB.Engine.setScene(MenuScene); } }),
        back: new D.Button({ label: '‹ BACK', color: '#1c3b63', w: 170, h: 52, radius: 14, onClick: () => { this.pause.view = 'main'; CB.Audio.play('click'); } }),
      };

      this.onResize(W, H);
      // create sprites for all hands at draw pile and play deal animation
      this.runGame();
    },
    exit() { this.alive = false; },

    onResize(W, H) {
      const cardH = clamp(Math.min(H * 0.205, W * 0.118), 66, 150);
      const cardW = cardH * D.CARD_AR;
      const cx = W / 2, cy = H * 0.52;
      const r = clamp(Math.min(W, H) * 0.044, 22, 44);   // player avatar radius
      const ro = r * 0.86;                                 // opponent avatar radius
      const LC = clamp(W * 0.13, 92, 150);                // left reserve  (player avatar)
      const RC = clamp(W * 0.14, 118, 170);               // right reserve (action buttons)
      const handCenter = (LC + (W - RC)) / 2;
      const handFan = clamp(Math.min(720, (W - RC - LC) - cardW - 24), 170, 1000);
      const oppY = H * 0.255;                             // opponent hand-fan centre
      const oppTop = ro + 14;                             // opponent avatar centre
      const oppFan = Math.min(W * 0.235, 250);
      this.geo = {
        cardH, cardW, cx, cy,
        seats: [
          { cx: handCenter, cy: H - cardH * 0.60 - 10, scale: 1.0, faceUp: true, fanW: handFan,
            av: { x: clamp(LC * 0.5, 52, 92), y: H - r * 1.7 - 12, r } },
          { cx: W * 0.18, cy: oppY, scale: 0.5, faceUp: false, fanW: oppFan, av: { x: W * 0.18, y: oppTop, r: ro } },
          { cx: W * 0.50, cy: oppY, scale: 0.5, faceUp: false, fanW: oppFan, av: { x: W * 0.50, y: oppTop, r: ro } },
          { cx: W * 0.82, cy: oppY, scale: 0.5, faceUp: false, fanW: oppFan, av: { x: W * 0.82, y: oppTop, r: ro } },
        ],
        draw: { x: cx - cardW * 0.80, y: cy },
        discard: { x: cx + cardW * 0.80, y: cy },
      };
      // top-corner HUD buttons
      this.buttons.menu.x = 34; this.buttons.menu.y = 34;
      // right-hand action column
      const colX = W - RC * 0.5;
      const baseY = this.geo.seats[0].cy;
      for (const k of ['draw', 'bluff', 'pass']) this.buttons[k].w = Math.min(140, RC - 16);
      this.buttons.draw.x = colX; this.buttons.draw.y = baseY;
      this.buttons.pass.x = colX; this.buttons.pass.y = baseY;          // shown only when DRAW is hidden
      this.buttons.bluff.x = colX; this.buttons.bluff.y = baseY - 76;   // stacked above
      // result buttons sit below the result panel
      const rph = 300, rpy = H / 2 - rph / 2 - 30;
      this._resultGeo = { ph: rph, py: rpy };
      this.buttons.again.x = cx; this.buttons.again.y = rpy + rph + 46;
      this.buttons.toMenu.x = cx; this.buttons.toMenu.y = rpy + rph + 118;
      if (!this.busy) this.relayout(0);
    },

    /* ---------------------- sprite + layout helpers -------------------- */
    spriteFor(card) {
      if (this.sp[card.id]) return this.sp[card.id];
      const s = { card, x: this.geo.draw.x, y: this.geo.draw.y, rot: 0, scale: 1, faceUp: false, glow: 0, glowColor: null, lift: 0, hover: false, sx: 1, flying: false };
      this.sp[card.id] = s; return s;
    },

    fanSlots(seat, n) {
      const g = this.geo.seats[seat];
      const slots = [];
      if (n === 0) return slots;
      const cardW = this.geo.cardW * g.scale;
      const maxSpacing = cardW * 0.72;
      let spacing = Math.min(maxSpacing, n > 1 ? (g.fanW - cardW) / (n - 1) : 0);
      const totalW = spacing * (n - 1);
      const arcH = cardW * (seat === 0 ? 0.32 : 0.22);
      const tilt = seat === 0 ? 0.10 : 0.07;
      for (let i = 0; i < n; i++) {
        const tnorm = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0; // -1..1
        const x = g.cx - totalW / 2 + spacing * i;
        const y = g.cy - arcH * (1 - tnorm * tnorm);
        const rot = tnorm * tilt;
        slots.push({ x, y, rot, scale: g.scale });
      }
      return slots;
    },

    relayout(dur) {
      dur = dur == null ? 0.35 : dur;
      for (let seat = 0; seat < 4; seat++) {
        const hand = this.game.players[seat].hand;
        const slots = this.fanSlots(seat, hand.length);
        for (let i = 0; i < hand.length; i++) {
          const sp = this.spriteFor(hand[i]);
          sp.owner = seat; sp.faceUp = (seat === 0);
          sp.slotIndex = i;
          const sl = slots[i];
          if (dur <= 0) { sp.x = sl.x; sp.y = sl.y; sp.rot = sl.rot; sp.scale = sl.scale; }
          else {
            sp._r0 = sp.rot; sp._s0 = sp.scale;
            CB.Tweens.to(sp, { x: sl.x, y: sl.y }, dur, { ease: E.outCubic });
            CB.Tweens.to(sp, { rot: sl.rot, scale: sl.scale }, dur, { ease: E.outCubic, angle: ['rot'] });
          }
          sp.home = sl;
        }
      }
    },

    /* ----------------------------- toasts ----------------------------- */
    toast(text, x, y, opt) {
      opt = opt || {};
      this.toasts.push({ text, x, y, vy: opt.vy == null ? -42 : opt.vy, life: 0,
        maxLife: opt.life || 1.4, color: opt.color || '#fff', scale: 0, big: opt.big || false,
        targetScale: opt.scale || 1 });
    },
    addShake(m) { this.shake.mag = Math.max(this.shake.mag, m); },

    /* ------------------------- async animations ----------------------- */
    async flyTo(sp, tx, ty, trot, tscale, dur, opt) {
      opt = opt || {};
      const sx = sp.x, sy = sp.y, sr = sp.rot, ss = sp.scale;
      const arcH = opt.arc || 0;
      const flip = opt.flipTo != null && opt.flipTo !== sp.faceUp;
      const o = { p: 0 };
      sp.flying = true; // render above all other cards while in motion
      await animate(o, { p: 1 }, dur, {
        ease: opt.ease || E.inOutCubic,
        onUpdate: (e) => {
          sp.x = lerp(sx, tx, e);
          sp.y = lerp(sy, ty, e) - Math.sin(Math.PI * e) * arcH;
          sp.rot = U.lerpAngle(sr, trot, e);
          sp.scale = lerp(ss, tscale, e);
          if (flip) { sp.sx = Math.abs(Math.cos(e * Math.PI)); if (e >= 0.5 && sp.faceUp !== opt.flipTo) sp.faceUp = opt.flipTo; }
        },
        onComplete: () => { sp.sx = 1; sp.flying = false; if (flip) sp.faceUp = opt.flipTo; },
      });
    },

    async runGame() {
      try {
        await this.dealAnimation();
        while (this.alive && !this.game.roundOver) {
          await this.playTurn();
        }
        if (this.alive && this.game.roundOver) await this.showResult();
      } catch (err) { console.error('game loop error', err); }
    },

    async dealAnimation() {
      this.busy = true;
      // flip-up start card
      const start = this.game.topCard();
      const ssp = this.spriteFor(start);
      ssp.faceUp = false; ssp.x = this.geo.draw.x; ssp.y = this.geo.draw.y; ssp.scale = 1; ssp.rot = 0;
      // deal 7 rounds x 4 players
      const G = this.geo;
      for (let r = 0; r < 7; r++) {
        for (let seat = 0; seat < 4; seat++) {
          const hand = this.game.players[seat].hand;
          const card = hand[r];
          if (!card) continue;
          const sp = this.spriteFor(card);
          sp.x = G.draw.x; sp.y = G.draw.y; sp.scale = 1; sp.faceUp = false; sp.owner = seat;
          const slots = this.fanSlots(seat, hand.length);
          const sl = slots[r];
          CB.Audio.play('deal');
          this.flyTo(sp, sl.x, sl.y, sl.rot, sl.scale, 0.32, { ease: E.outCubic, flipTo: seat === 0 });
          sp.home = sl;
          await wait(0.075);
        }
      }
      await wait(0.18);
      // reveal start card onto discard
      CB.Audio.play('place');
      await this.flyTo(ssp, G.discard.x, G.discard.y, CB.RNG.range(-0.08, 0.08), 1, 0.32, { flipTo: true, arc: 30 });
      this.discardSprites.push(ssp); ssp.owner = 'discard';
      this.flashColor(this.game.activeColor);
      this.relayout(0.3);
      await wait(0.2);
      this.busy = false;
    },

    async playTurn() {
      const g = this.game;
      const P = g.current;
      // resolve forced draw from a pending +2/+4
      if (g.pendingDraw > 0) {
        const canStack = g.rules.stacking && g.legalMoves(P).length > 0 && (P !== 0 || this._wantsStack());
        if (!canStack) { await this.resolvePending(P); return; }
      }
      if (P === 0 && g.players[0].isHuman) await this.humanTurn();
      else await this.botTurn(P);
    },
    _wantsStack() { return true; }, // human is offered stack cards as legal; handled via UI

    async resolvePending(P) {
      this.busy = true;
      const n = this.game.pendingDraw;
      const before = this.game.players[P].hand.length;
      this.toast(this.game.pendingType === 'wild4' ? 'DRAW 4' : 'DRAW 2', this.geo.seats[P].av.x, this.geo.seats[P].av.y - 30, { color: '#ff7a7a', big: true, life: 1.2 });
      const res = this.game.resolvePendingDraw(P);
      // animate the freshly drawn cards from draw pile to hand
      await this.animateDrawTo(P, res.drawn, before);
      this.relayout(0.3);
      await wait(0.15);
      this.busy = false;
    },

    async animateDrawTo(P, drawn, beforeCount) {
      const G = this.geo;
      const finalN = this.game.players[P].hand.length; // hand already contains the drawn cards
      const slots = this.fanSlots(P, finalN);
      for (let k = 0; k < drawn.length; k++) {
        const card = drawn[k];
        const sp = this.spriteFor(card);
        // if this card object was being shown on the discard pile, reclaim it
        const di = this.discardSprites.indexOf(sp); if (di >= 0) this.discardSprites.splice(di, 1);
        sp.owner = P; sp.x = G.draw.x; sp.y = G.draw.y; sp.scale = 1; sp.faceUp = false;
        const idx = beforeCount + k;
        const sl = slots[idx] || slots[slots.length - 1];
        CB.Audio.play('draw');
        this.flyTo(sp, sl.x, sl.y, sl.rot, sl.scale, 0.3, { flipTo: P === 0, arc: 16 });
        await wait(0.12);
      }
      await wait(0.12);
    },

    async botTurn(P) {
      this.busy = true;
      await wait(CB.RNG.range(0.55, 1.05) * (CB.App.fast ? 0.5 : 1));
      const g = this.game;
      let mv = CB.Core.AI.decide(g, P);
      if (mv.type === 'draw') {
        const before = g.players[P].hand.length;
        const drawn = g.drawForPlayer(P, 1);
        await this.animateDrawTo(P, drawn, before);
        const after = drawn.length ? CB.Core.AI.decideAfterDraw(g, P, drawn[0]) : { type: 'pass' };
        if (after.type === 'play') { await wait(0.2); await this.doPlay(P, after.cardId, after.color); }
        else { this.toast('Pass', this.geo.seats[P].av.x, this.geo.seats[P].av.y - 30, { color: '#cfe', life: 0.9 }); g.advanceTurn(1); }
      } else {
        await this.doPlay(P, mv.cardId, mv.color);
      }
      this.busy = false;
    },

    /* play a card already chosen (color resolved for wild) and run effects */
    async doPlay(P, cardId, color) {
      const g = this.game;
      const card = g.players[P].hand.find((c) => c.id === cardId);
      if (!card) return;
      const sp = this.spriteFor(card);
      const willHaveOne = g.players[P].hand.length === 2; // dropping to a single card
      // bot calls BLUFF as it plays its second-to-last card
      if (willHaveOne && P !== 0) {
        if (CB.Core.AI.callsBluff(g.players[P].level)) { g.players[P].saidBluff = true; this.toast('BLUFF!', this.geo.seats[P].av.x, this.geo.seats[P].av.y - 30, { color: '#ffd75a', big: true }); CB.Audio.play('bluff'); }
      }
      const res = g.playCard(P, cardId, color);
      if (!res.ok) { return; }
      // fly card to discard
      const G = this.geo;
      const dr = CB.RNG.range(-0.12, 0.12);
      CB.Audio.play(card.kind === 'wild' ? 'wild' : card.kind === 'wild4' ? 'draw4' : card.kind === 'draw2' ? 'draw2' : card.kind === 'skip' ? 'skip' : card.kind === 'reverse' ? 'reverse' : 'place');
      await this.flyTo(sp, G.discard.x, G.discard.y, dr, 1, 0.34, { ease: E.outCubic, arc: 46, flipTo: true });
      sp.owner = 'discard';
      this.pushDiscard(sp);
      // impact
      CB.Engine.fx.dust(G.discard.x, G.discard.y + this.geo.cardH * 0.4, 'rgba(255,255,255,0.5)');
      this.addShake(card.kind === 'wild4' ? 10 : card.kind === 'draw2' ? 6 : 4);
      this.relayout(0.32);

      // resolve effect feedback
      if (res.color) this.flashColor(res.color);
      if (res.wild) this.colorBurst(G.discard.x, G.discard.y, res.color);
      if (res.reverse) { await this.spinReverse(); this.toast('REVERSE', G.cx, G.cy - this.geo.cardH * 0.9, { color: '#9ad', big: true }); }
      if (res.skip && res.skippedPlayer >= 0) { this.toast('SKIP', this.geo.seats[res.skippedPlayer].av.x, this.geo.seats[res.skippedPlayer].av.y - 30, { color: '#ff9', big: true }); }

      if (res.won) { this.result = { winner: P }; return; }

      // bluff vulnerability for the player who just reached one card
      if (g.players[P].hand.length === 1 && !g.players[P].saidBluff) {
        if (P === 0) this.startHumanVulnerable();
        else this.startBluffWindow(P);
      }
      await wait(0.12);
    },

    pushDiscard(sp) {
      this.discardSprites.push(sp);
      // cull buried cards to keep things light
      while (this.discardSprites.length > 7) {
        const old = this.discardSprites.shift();
        delete this.sp[old.card.id];
      }
    },

    async spinReverse() {
      this.dirSpinTarget = (this.dirSpin || 0) + TAU * this.game.direction * -1;
      const o = { v: this.dirSpin || 0 };
      await animate(o, { v: this.dirSpinTarget }, 0.5, { ease: E.outCubic, onUpdate: () => { this.dirSpin = o.v; } });
    },

    flashColor(c) {
      this.activeColorView = c;
      this._colorFlash = { a: 1, c: Colors[c] || '#fff' };
      CB.Tweens.to(this._colorFlash, { a: 0 }, 0.6, { ease: E.outCubic });
    },
    colorBurst(x, y, c) {
      CB.Engine.fx.burst(x, y, { count: 30, speed: 320, color: [Colors.red, Colors.blue, Colors.green, Colors.yellow], life: 0.8, size: 7, sizeEnd: 0, glow: true, shape: 'circle', gravity: 120 });
      CB.Engine.fx.spawn({ x, y, life: 0.5, size: this.geo.cardH * 0.5, sizeEnd: this.geo.cardH * 1.6, color: CB.rgba(Colors[c] || '#fff', 0.6), shape: 'ring', fade: true, glow: true });
    },

    /* --------------------------- bluff logic -------------------------- */
    startHumanVulnerable() {
      // The human reached one card without calling BLUFF: a bot may catch them.
      CB.Tweens.delay(CB.RNG.range(1.0, 1.8), () => {
        if (!this.alive || this.game.roundOver) return;
        if (this.game.players[0].saidBluff) return;
        if (this.game.players[0].hand.length !== 1) return;
        if (CB.Core.AI.catchesBluff(CB.App.difficulty)) this.applyCatch(0, 1);
      });
    },
    startBluffWindow(P) {
      // P (a bot) reached 1 card without calling: human may catch by tapping them.
      const t = { player: P, timer: 0, dur: 3.0, av: this.geo.seats[P].av };
      this.catchTargets.push(t);
      // a rival bot might also auto-catch
      CB.Tweens.delay(CB.RNG.range(0.8, 2.4), () => {
        const idx = this.catchTargets.indexOf(t);
        if (idx < 0 || !this.alive) return;
        // some other bot catches with probability
        if (CB.Core.AI.catchesBluff(this.game.players[P].level)) {
          this.catchTargets.splice(idx, 1);
          this.applyCatch(P, -1);
        }
      });
    },
    applyCatch(P, by) {
      if (this.game.players[P].saidBluff || this.game.roundOver) return;
      this.game.players[P].saidBluff = true; // they "remember" now
      const before = this.game.players[P].hand.length;
      const drawn = this.game.drawForPlayer(P, 2);
      CB.Audio.play('catch');
      this.toast('CAUGHT! +2', this.geo.seats[P].av.x, this.geo.seats[P].av.y - 34, { color: '#ff5a5a', big: true, life: 1.5 });
      this.addShake(8);
      this.animateDrawTo(P, drawn, before).then(() => this.relayout(0.3));
    },

    /* ---------------------------- human turn -------------------------- */
    humanTurn() {
      return new Promise((resolve) => {
        this.busy = false;
        this._endHuman = resolve;
        const g = this.game;
        const stackMode = g.pendingDraw > 0 && g.rules.stacking;
        this.human = { phase: stackMode ? 'stack' : 'choose', drawnId: null, stackMode };
        this.refreshPlayable();
        this.updateHumanButtons();
        CB.Audio.play('turn');
      });
    },
    refreshPlayable() {
      const g = this.game;
      const legal = new Set(g.legalMoves(0));
      for (const c of g.players[0].hand) {
        const sp = this.sp[c.id];
        if (!sp) continue;
        const ok = legal.has(c.id);
        sp.playable = ok;
        sp.glowColor = c.color ? Colors.glow[c.color] : Colors.glow.wild;
      }
      this._legal = legal;
    },
    updateHumanButtons() {
      if (!this.game) return;
      const h = this.human;
      const hand = this.game.players[0].hand;
      this.buttons.draw.visible = !!(h && (h.phase === 'choose' || h.phase === 'stack')) && !this.result;
      this.buttons.draw.enabled = true;
      // pass only available after drawing a playable card
      this.buttons.pass.visible = !!(h && h.phase === 'postdraw');
      // bluff button: while it is your turn with two cards, OR you are sitting on
      // a single uncalled card (forgive window so you can still save yourself).
      const showBluff = !this.result && ((h && hand.length === 2) ||
        (hand.length === 1 && !this.game.players[0].saidBluff));
      this.buttons.bluff.visible = !!showBluff;
      this.buttons.draw.label = (this.game.pendingDraw > 0) ? 'DRAW ' + this.game.pendingDraw : 'DRAW';
    },

    async attemptPlayHuman(card) {
      const g = this.game;
      if (!this._legal || !this._legal.has(card.id)) { CB.Audio.play('error'); this.nudge(card); return; }
      this.human = null; // lock input
      this.clearGlows();
      this.buttons.draw.visible = false; this.buttons.pass.visible = false; this.buttons.bluff.visible = false;
      let color = null;
      if (CB.Core.isWild(card)) { color = await this.pickColor(); }
      this.busy = true;
      await this.doPlay(0, card.id, color);
      this.busy = false;
      const end = this._endHuman; this._endHuman = null; if (end) end();
    },

    async humanDraw() {
      if (!this.human || (this.human.phase !== 'choose' && this.human.phase !== 'stack')) return;
      const g = this.game;
      this.human = null;
      this.buttons.draw.visible = false; this.buttons.bluff.visible = false;
      this.clearGlows();
      this.busy = true;
      if (g.pendingDraw > 0) {
        // forced draw resolution
        await this.resolvePending(0);
        this.busy = false;
        const end = this._endHuman; this._endHuman = null; if (end) end();
        return;
      }
      const before = g.players[0].hand.length;
      const drawn = g.drawForPlayer(0, 1);
      await this.animateDrawTo(0, drawn, before);
      this.busy = false;
      // can the drawn card be played?
      const card = drawn[0];
      if (card && g.isPlayable(card)) {
        this.human = { phase: 'postdraw', drawnId: card.id };
        this.refreshPlayable();
        // only the drawn card is highlighted
        for (const c of g.players[0].hand) { const sp = this.sp[c.id]; if (sp) sp.playable = (c.id === card.id); }
        this._legal = new Set([card.id]);
        this.updateHumanButtons();
      } else {
        g.advanceTurn(1);
        const end = this._endHuman; this._endHuman = null; if (end) end();
      }
    },
    humanPass() {
      if (!this.human || this.human.phase !== 'postdraw') return;
      this.human = null; this.clearGlows();
      this.buttons.pass.visible = false; this.buttons.bluff.visible = false;
      this.game.advanceTurn(1);
      CB.Audio.play('click');
      const end = this._endHuman; this._endHuman = null; if (end) end();
    },
    humanCallBluff() {
      this.game.players[0].saidBluff = true;
      this.toast('BLUFF!', this.geo.seats[0].av.x, this.geo.seats[0].av.y - 40, { color: '#ffd75a', big: true });
      CB.Audio.play('bluff');
      this.buttons.bluff.visible = false;
      CB.Engine.fx.burst(this.geo.seats[0].av.x, this.geo.seats[0].av.y, { count: 18, color: '#ffd75a', glow: true, speed: 220, life: 0.7 });
    },

    clearGlows() { for (const id in this.sp) { this.sp[id].playable = false; this.sp[id].glow = 0; } this._legal = null; }
    ,
    nudge(card) { const sp = this.sp[card.id]; if (!sp) return; const x0 = sp.x; CB.Tweens.to(sp, { x: x0 + 8 }, 0.06, { onComplete: () => CB.Tweens.to(sp, { x: x0 }, 0.18, { ease: E.outElastic }) }); },

    /* color picker (returns chosen color) */
    pickColor() {
      return new Promise((resolve) => {
        this.colorPick = { hover: null, t: 0, resolve, s: 0 };
        CB.Tweens.to(this.colorPick, { s: 1 }, 0.3, { ease: E.outBack });
      });
    },

    async restart() {
      CB.Audio.play('click');
      for (const k in this.buttons) this.buttons[k].visible = false;
      await animate({ a: 0 }, { a: 1 }, 0.01);
      CB.Engine.fx.clear(); CB.Engine.fxBack.clear();
      this.enter(CB.Engine.W, CB.Engine.H);
    },

    async showResult() {
      this.busy = true;
      const win = this.result.winner;
      const isYou = win === 0;
      await wait(0.3);
      CB.Audio.play(isYou ? 'win' : 'lose');
      if (isYou) {
        for (let i = 0; i < 5; i++) { CB.Engine.fx.confetti(CB.Engine.W * CB.RNG.range(0.2, 0.8), -20, CB.Engine.W * 0.5); }
      }
      this.addShake(isYou ? 10 : 6);
      this.result.t = 0; this.result.panelS = 0;
      animate(this.result, { panelS: 1 }, 0.6, { ease: E.outBack });
      this.buttons.again.visible = true; this.buttons.toMenu.visible = true;
    },

    /* ----------------------------- update ----------------------------- */
    update(dt, W, H) {
      this.t += dt;
      // pause popup: animate panel, freeze the game (timeScale 0)
      const pt = this.pause.open ? 1 : 0;
      this.pause.s += (pt - this.pause.s) * Math.min(1, dt * 16);
      this.timeScale = this.pause.open ? 0 : 1;
      if (this.pause.open) {
        for (const k in this.pauseBtns) { const b = this.pauseBtns[k]; b.update(dt, b.hit(CB.Input.x, CB.Input.y)); }
        return;
      }
      // shake decay
      if (this.shake.mag > 0.05) {
        this.shake.x = (Math.random() * 2 - 1) * this.shake.mag;
        this.shake.y = (Math.random() * 2 - 1) * this.shake.mag;
        this.shake.mag *= Math.pow(0.001, dt);
      } else { this.shake.x = this.shake.y = 0; this.shake.mag = 0; }
      // glow pulse on playable cards
      const pulse = 0.6 + 0.4 * Math.sin(this.t * 5);
      for (const id in this.sp) {
        const sp = this.sp[id];
        const target = sp.playable ? pulse : 0;
        sp.glow += (target - sp.glow) * Math.min(1, dt * 12);
      }
      // hover lift for human hand
      if (this.human && !this.colorPick && !this.busy) {
        const hc = this.findHandCardAt(CB.Input.x, CB.Input.y);
        this.hoverCard = hc;
      } else this.hoverCard = null;
      for (const c of this.game.players[0].hand) {
        const sp = this.sp[c.id]; if (!sp) continue;
        const lifted = (this.hoverCard === c && sp.playable) ? this.geo.cardH * 0.28 : (this.hoverCard === c ? this.geo.cardH * 0.12 : 0);
        sp.lift += (lifted - sp.lift) * Math.min(1, dt * 16);
        sp.hover = this.hoverCard === c;
      }
      // toasts
      for (let i = this.toasts.length - 1; i >= 0; i--) {
        const t = this.toasts[i]; t.life += dt; t.y += t.vy * dt; t.vy *= Math.pow(0.2, dt);
        t.scale += (t.targetScale - t.scale) * Math.min(1, dt * 14);
        if (t.life >= t.maxLife) this.toasts.splice(i, 1);
      }
      // catch windows
      for (let i = this.catchTargets.length - 1; i >= 0; i--) {
        const c = this.catchTargets[i]; c.timer += dt;
        if (c.timer >= c.dur) { // bot remembers, safe now
          if (!this.game.players[c.player].saidBluff) this.game.players[c.player].saidBluff = true;
          this.catchTargets.splice(i, 1);
        }
      }
      // colorpick timer
      if (this.colorPick) this.colorPick.t += dt;
      // buttons
      this.updateHumanButtons();
      for (const k in this.buttons) { const b = this.buttons[k]; b.update(dt, b.hit(CB.Input.x, CB.Input.y)); }
      // ambient bokeh
      if (CB.RNG.chance(dt * 0.8)) CB.Engine.fxBack.spawn({ x: CB.RNG.range(0, W), y: H + 10, vy: -CB.RNG.range(8, 24), life: CB.RNG.range(4, 8), size: CB.RNG.range(1.5, 4), color: 'rgba(180,220,255,0.25)', fade: true, drag: 1 });
    },

    findHandCardAt(px, py) {
      const hand = this.game.players[0].hand;
      // iterate from topmost (rightmost) to bottom
      for (let i = hand.length - 1; i >= 0; i--) {
        const sp = this.sp[hand[i].id]; if (!sp) continue;
        if (this.pointInCard(sp, px, py)) return hand[i];
      }
      return null;
    },
    pointInCard(sp, px, py) {
      const w = this.geo.cardW * sp.scale, h = this.geo.cardH * sp.scale;
      const dx = px - sp.x, dy = py - (sp.y - (sp.lift || 0));
      const cos = Math.cos(-sp.rot), sin = Math.sin(-sp.rot);
      const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
      return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
    },

    /* ----------------------------- render ----------------------------- */
    render(ctx, W, H) {
      const table = D.buildTable(W, H, ['green', 'blue', 'red', 'yellow'][CB.App.theme] || 'green');
      ctx.drawImage(table, 0, 0, W, H);
      CB.Engine.fxBack.render(ctx);

      ctx.save();
      ctx.translate(this.shake.x, this.shake.y);

      // center: direction ring + active color glow + piles
      this.renderCenter(ctx);

      // draw pile (stack of backs) - render under flying sprites
      this.renderDrawPile(ctx);

      // collect renderable sprites; in-flight cards are drawn last (on top)
      const list = []; const flying = [];
      for (const id in this.sp) { const s = this.sp[id]; if (s.flying) flying.push(s); else list.push(s); }
      // order: hands by seat then discard on top
      list.sort((a, b) => {
        const oa = a.owner === 'discard' ? 100 : a.owner; const ob = b.owner === 'discard' ? 100 : b.owner;
        if (oa !== ob) return oa - ob;
        return (a.slotIndex || 0) - (b.slotIndex || 0);
      });
      const cw = this.geo.cardW, chh = this.geo.cardH;
      for (const sp of list) {
        if (sp.owner === 'discard') continue; // discard drawn separately for proper stacking
        D.drawCardSprite(ctx, sp, cw, chh);
      }
      // discard pile (settled cards)
      for (const sp of this.discardSprites) { if (!sp.flying) D.drawCardSprite(ctx, sp, cw, chh); }
      // any card currently in motion sits above everything on the table
      for (const sp of flying) D.drawCardSprite(ctx, sp, cw, chh);

      // avatars
      this.renderAvatars(ctx);

      // particles (front)
      CB.Engine.fx.render(ctx);

      // floating toasts
      this.renderToasts(ctx);

      ctx.restore();

      // HUD (not shaken)
      this.renderHUD(ctx, W, H);

      // color picker overlay
      if (this.colorPick) this.renderColorPick(ctx, W, H);

      // result overlay
      if (this.result && this.result.panelS != null) this.renderResult(ctx, W, H);

      // pause popup (on top of everything)
      if (this.pause.s > 0.001) this.renderPause(ctx, W, H);
    },

    openPause() { if (this.result) return; this.pause.open = true; this.pause.view = 'main'; CB.Audio.play('click'); },
    closePause() { this.pause.open = false; CB.Audio.play('click'); },

    drawToggle(ctx, label, on, cx, y) {
      const rowW = 260;
      ctx.fillStyle = '#dfe9f7'; ctx.font = '700 18px Fredoka, Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, cx - rowW / 2 + 6, y);
      const tgW = 64, tgH = 32, tgX = cx + rowW / 2 - tgW, tgY = y;
      D.roundRectPath(ctx, tgX, tgY - tgH / 2, tgW, tgH, tgH / 2);
      ctx.fillStyle = on ? Colors.green : 'rgba(255,255,255,0.18)'; ctx.fill();
      ctx.beginPath(); ctx.arc(on ? tgX + tgW - tgH / 2 : tgX + tgH / 2, tgY, tgH / 2 - 3, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.textBaseline = 'alphabetic';
      return { x: cx - rowW / 2, y: y - 24, w: rowW, h: 48 };
    },

    renderPause(ctx, W, H) {
      const s = this.pause.s;
      ctx.fillStyle = 'rgba(4,10,20,' + (0.74 * s) + ')'; ctx.fillRect(0, 0, W, H);
      const settings = this.pause.view === 'settings';
      const pw = clamp(W * 0.62, 300, 430), ph = settings ? 304 : 328;
      const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(s, s); ctx.translate(-W / 2, -H / 2);
      D.panel(ctx, px, py, pw, ph, 24);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      if (settings) {
        ctx.fillStyle = '#ffd75a'; ctx.font = '800 28px Fredoka, Arial';
        ctx.fillText('SETTINGS', W / 2, py + 52);
        this._pauseFxRect = this.drawToggle(ctx, 'FX', CB.App.sound, W / 2, py + 116);
        this._pauseSoundRect = this.drawToggle(ctx, 'SOUND', CB.App.music, W / 2, py + 174);
        this.pauseBtns.back.x = W / 2; this.pauseBtns.back.y = py + ph - 44; this.pauseBtns.back.draw(ctx);
      } else {
        ctx.fillStyle = '#ffd75a'; ctx.font = '800 32px Fredoka, Arial';
        ctx.fillText('PAUSED', W / 2, py + 60);
        let by = py + 116;
        for (const k of ['cont', 'settings', 'quit']) { const b = this.pauseBtns[k]; b.x = W / 2; b.y = by; b.draw(ctx); by += 72; }
      }
      ctx.restore();
    },

    renderCenter(ctx) {
      const G = this.geo; const cx = G.cx, cy = G.cy;
      // active color soft glow behind discard
      const c = this.activeColorView || this.game.activeColor;
      if (c) {
        ctx.save();
        const rad = G.cardH * 1.2;
        const grd = ctx.createRadialGradient(G.discard.x, G.discard.y, 4, G.discard.x, G.discard.y, rad);
        grd.addColorStop(0, CB.rgba(Colors[c], 0.45)); grd.addColorStop(1, CB.rgba(Colors[c], 0));
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(G.discard.x, G.discard.y, rad, 0, TAU); ctx.fill();
        ctx.restore();
        // current-colour chip below the discard pile
        const ly = G.discard.y + G.cardH * 0.66, lh = 26, lw = 96;
        ctx.save();
        ctx.fillStyle = 'rgba(8,18,33,0.8)';
        D.roundRectPath(ctx, G.discard.x - lw / 2, ly - lh / 2, lw, lh, lh / 2); ctx.fill();
        ctx.fillStyle = Colors[c]; ctx.beginPath(); ctx.arc(G.discard.x - lw / 2 + 16, ly, 8, 0, TAU); ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
        ctx.fillStyle = '#eaf2ff'; ctx.font = '700 13px Fredoka, Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(c.toUpperCase(), G.discard.x - lw / 2 + 30, ly + 1);
        ctx.restore();
      }
      // direction ring with arrows
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.dirSpin || 0);
      const R = G.cardH * 0.95;
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let a = 0; a < 4; a++) {
        const a0 = a * Math.PI / 2 + 0.25, a1 = a0 + Math.PI / 2 - 0.5;
        ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.stroke();
        // arrowhead at a1 in direction
        const dir = this.game.direction;
        const ang = dir > 0 ? a1 : a0;
        const hx = Math.cos(ang) * R, hy = Math.sin(ang) * R;
        const tang = ang + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(tang);
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(13, 0); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    },

    renderDrawPile(ctx) {
      const G = this.geo; const n = Math.min(8, Math.ceil(this.game.drawPile.length / 8) + 1);
      for (let i = 0; i < n; i++) {
        const off = i * 1.6;
        D.drawCardSprite(ctx, { card: { kind: 'number', color: 'blue', value: 0 }, x: G.draw.x - off, y: G.draw.y - off, rot: 0, scale: 1, faceUp: false }, G.cardW, G.cardH);
      }
      // count label
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '700 13px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText(this.game.drawPile.length + ' left', G.draw.x, G.draw.y + G.cardH * 0.66);
    },

    renderAvatars(ctx) {
      const g = this.game;
      for (let seat = 0; seat < 4; seat++) {
        const p = g.players[seat]; const av = this.geo.seats[seat].av;
        const active = g.current === seat && !this.result;
        const danger = this.catchTargets.some((c) => c.player === seat);
        D.avatarPod(ctx, { x: av.x, y: av.y, r: av.r, img: CB.Assets.get('avatar_' + p.avatar), name: p.name,
          count: p.hand.length, active, pulse: this.t, danger: danger || p.hand.length === 1, said: p.hand.length === 1 && p.saidBluff });
        // catch hint
        if (danger) {
          ctx.fillStyle = '#ff5a5a'; ctx.font = '800 13px Fredoka, Arial'; ctx.textAlign = 'center';
          const a = 0.5 + 0.5 * Math.sin(this.t * 8);
          ctx.globalAlpha = a; ctx.fillText('TAP TO CATCH!', av.x, av.y - av.r - 14); ctx.globalAlpha = 1;
        }
      }
    },

    renderToasts(ctx) {
      for (const t of this.toasts) {
        const a = t.life < 0.2 ? t.life / 0.2 : (1 - clamp((t.life - (t.maxLife - 0.4)) / 0.4, 0, 1));
        ctx.save(); ctx.globalAlpha = clamp(a, 0, 1);
        ctx.translate(t.x, t.y); ctx.scale(t.scale, t.scale);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 ' + (t.big ? 34 : 22) + 'px Fredoka, Arial Black, Arial';
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    },

    renderHUD(ctx, W, H) {
      this.buttons.menu.draw(ctx);
      // turn banner — centred just above the player's hand
      if (!this.result && !this.busy && this.human) {
        const bx = this.geo.seats[0].cx, by = this.geo.seats[0].cy - this.geo.cardH * 0.96;
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        const a = 0.7 + 0.3 * Math.sin(this.t * 4);
        ctx.save(); ctx.globalAlpha = a;
        ctx.font = '800 18px Fredoka, Arial';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeText('YOUR TURN', bx, by);
        ctx.fillStyle = '#ffe27a'; ctx.fillText('YOUR TURN', bx, by);
        ctx.restore();
      }
      // human action buttons
      this.buttons.draw.draw(ctx);
      this.buttons.bluff.draw(ctx);
      this.buttons.pass.draw(ctx);
      // bluff button glow when relevant
      if (this.buttons.bluff.visible) {
        const b = this.buttons.bluff; const p = 0.5 + 0.5 * Math.sin(this.t * 6);
        ctx.save(); ctx.globalAlpha = 0.5 * p; ctx.strokeStyle = '#ffd75a'; ctx.lineWidth = 3;
        D.roundRectPath(ctx, b.x - b.w / 2 - 4, b.y - b.h / 2 - 4, b.w + 8, b.h + 8, 20); ctx.stroke(); ctx.restore();
      }
    },

    renderColorPick(ctx, W, H) {
      ctx.fillStyle = 'rgba(4,10,20,0.6)'; ctx.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2;
      const R = clamp(Math.min(W, H) * 0.22, 110, 220) * this.colorPick.s;
      ctx.fillStyle = '#fff'; ctx.font = '800 24px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('Choose a colour', cx, cy - R - 30);
      this.colorPick.R = R; this.colorPick.cx = cx; this.colorPick.cy = cy;
      D.colorWheel(ctx, cx, cy, R, this.colorPick.hover, this.colorPick.t);
    },

    renderResult(ctx, W, H) {
      ctx.fillStyle = 'rgba(4,10,20,0.74)'; ctx.fillRect(0, 0, W, H);
      const win = this.result.winner; const isYou = win === 0;
      const s = this.result.panelS;
      const ph = (this._resultGeo && this._resultGeo.ph) || 300;
      const py = (this._resultGeo && this._resultGeo.py) || (H / 2 - ph / 2 - 30);
      const pw = clamp(W * 0.7, 300, 520);
      const px = W / 2 - pw / 2;
      ctx.save(); ctx.translate(W / 2, py + ph / 2); ctx.scale(s, s); ctx.translate(-W / 2, -(py + ph / 2));
      D.panel(ctx, px, py, pw, ph, 24);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#ffd75a'; ctx.font = '700 16px Fredoka, Arial';
      ctx.fillText('🏆  ROUND OVER', W / 2, py + 40);
      const p = this.game.players[win];
      D.avatarPod(ctx, { x: W / 2, y: py + 108, r: 46, img: CB.Assets.get('avatar_' + p.avatar), active: true, pulse: this.t, name: p.name });
      ctx.textAlign = 'center';
      ctx.fillStyle = isYou ? '#ffd75a' : '#ff8f8f';
      ctx.font = '900 40px Fredoka, Arial Black, Arial';
      ctx.fillText(isYou ? 'YOU WIN!' : 'YOU LOSE', W / 2, py + 218);
      ctx.fillStyle = '#dfe9f7'; ctx.font = '600 17px Fredoka, Arial';
      ctx.fillText(isYou ? 'You emptied your hand first!' : (p.name + ' emptied their hand first.'), W / 2, py + 252);
      ctx.restore();
      this.buttons.again.draw(ctx);
      this.buttons.toMenu.draw(ctx);
    },

    /* ----------------------------- input ------------------------------ */
    onPointerDown(x, y) {
      // pause popup takes priority over everything
      if (this.pause.open) {
        if (this.pause.view === 'settings') {
          if (this.pauseBtns.back.hit(x, y)) this.pauseBtns.back._down = true;
          const f = this._pauseFxRect, sd = this._pauseSoundRect;
          if (f && x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) { CB.App.sound = !CB.App.sound; CB.Audio.setSfx(CB.App.sound); CB.App.save(); CB.Audio.play('click'); }
          else if (sd && x >= sd.x && x <= sd.x + sd.w && y >= sd.y && y <= sd.y + sd.h) { CB.App.music = !CB.App.music; CB.Audio.setMusic(CB.App.music); CB.App.save(); CB.Audio.play('click'); }
        } else {
          for (const k of ['cont', 'settings', 'quit']) if (this.pauseBtns[k].hit(x, y)) this.pauseBtns[k]._down = true;
        }
        return;
      }
      // result buttons
      if (this.result && this.result.panelS > 0.5) {
        for (const k of ['again', 'toMenu']) if (this.buttons[k].hit(x, y)) this.buttons[k]._down = true;
        return;
      }
      // color picker
      if (this.colorPick) {
        const cp = this.colorPick; const sel = D.colorWheelHit(x, y, cp.cx, cp.cy, cp.R);
        if (sel) { CB.Audio.play('click'); const res = cp.resolve; this.colorPick = null; res(sel); }
        return;
      }
      // hud buttons
      for (const k of ['menu', 'draw', 'bluff', 'pass']) if (this.buttons[k].visible && this.buttons[k].hit(x, y)) this.buttons[k]._down = true;
      // catch a vulnerable opponent
      for (const c of this.catchTargets.slice()) {
        const av = this.geo.seats[c.player].av;
        if (U.dist(x, y, av.x, av.y) <= av.r + 10) {
          const idx = this.catchTargets.indexOf(c); if (idx >= 0) this.catchTargets.splice(idx, 1);
          this.applyCatch(c.player, 0);
          return;
        }
      }
      // play a hand card
      if (this.human && !this.busy) {
        const card = this.findHandCardAt(x, y);
        if (card) { this.attemptPlayHuman(card); return; }
        // tapping draw pile draws
        const G = this.geo;
        if (this.human.phase === 'choose' && U.dist(x, y, G.draw.x, G.draw.y) <= G.cardH * 0.6) { this.humanDraw(); return; }
      }
    },
    onPointerMove(x, y) {
      if (this.colorPick) { this.colorPick.hover = D.colorWheelHit(x, y, this.colorPick.cx, this.colorPick.cy, this.colorPick.R); }
    },
    onPointerUp(x, y) {
      for (const k in this.pauseBtns) { const b = this.pauseBtns[k]; if (b._down) { b._down = false; if (b.hit(x, y) && b.onClick) b.onClick(); } }
      for (const k in this.buttons) { const b = this.buttons[k]; if (b._down) { b._down = false; if (b.visible && b.hit(x, y) && b.onClick) b.onClick(); } }
    },
  };

  /* ======================================================================
   *  INTRO / MATCH-SETUP SCENE  (shown after PLAY, before the game)
   *  Top half: who is playing (you vs the 3 AI rivals). Bottom half: rules.
   * ==================================================================== */
  const BOT_NAMES = ['Mia', 'Leo', 'Zoe', 'Max', 'Ivy', 'Kai', 'Nia', 'Ace', 'Rex', 'Lux', 'Sky', 'Jet'];
  function buildMatchDefs() {
    const pool = CB.RNG.shuffle(BOT_NAMES.slice());
    const avatars = CB.RNG.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].filter((a) => a !== CB.App.avatar));
    const defs = [{ name: 'You', isHuman: true, avatar: CB.App.avatar, level: CB.App.difficulty }];
    for (let i = 0; i < 3; i++) defs.push({ name: pool[i], avatar: avatars[i], level: CB.App.difficulty });
    return defs;
  }

  const IntroScene = {
    t: 0, s: 0, defs: null, buttons: {},
    enter(W, H) {
      this.t = 0; this.s = 0; this.avatarHover = -1;
      CB.Audio.startMusic();
      this.buttons.start = new D.Button({ label: '▶  START MATCH', color: '#22a657', w: 300, h: 74,
        onClick: () => { CB.Audio.play('click'); CB.App.match = buildMatchDefs(); CB.Engine.setScene(GameScene); } });
      this.buttons.back = new D.Button({ label: '‹ BACK', color: '#1c3b63', w: 120, h: 48, radius: 14,
        onClick: () => { CB.Audio.play('click'); CB.App.match = null; CB.Engine.setScene(MenuScene); } });
      animate(this, { s: 1 }, 0.5, { ease: E.outBack });
      this.onResize(W, H);
    },
    exit() {},
    onResize(W, H) {
      this.buttons.start.x = W / 2; this.buttons.start.y = H - 56;
      this.buttons.back.x = 74; this.buttons.back.y = 42;
    },
    update(dt, W, H) {
      this.t += dt;
      for (const k in this.buttons) { const b = this.buttons[k]; b.update(dt, b.hit(CB.Input.x, CB.Input.y)); }
      if (CB.RNG.chance(dt * 0.7)) CB.Engine.fxBack.spawn({ x: CB.RNG.range(0, W), y: H + 10, vy: -CB.RNG.range(8, 22), life: CB.RNG.range(4, 8), size: CB.RNG.range(1.5, 4), color: 'rgba(180,220,255,0.22)', fade: true, drag: 1 });
    },
    render(ctx, W, H) {
      const g = ctx.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H * 0.5, Math.max(W, H) * 0.85);
      g.addColorStop(0, '#143a5a'); g.addColorStop(0.6, '#0c2236'); g.addColorStop(1, '#050d18');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      CB.Engine.fxBack.render(ctx);

      // ---- title ----
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#ffd75a'; ctx.font = '800 ' + clamp(W * 0.032, 20, 34) + 'px Fredoka, Arial';
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10;
      ctx.fillText('MATCH SETUP', W / 2, H * 0.085); ctx.restore();

      // ===== TOP HALF: character selection =====
      ctx.fillStyle = '#7fd0ff'; ctx.font = '800 ' + clamp(W * 0.024, 16, 24) + 'px Fredoka, Arial';
      ctx.fillText('CHOOSE YOUR CHARACTER', W / 2, H * 0.155);
      // big preview of the currently selected avatar
      const Rp = clamp(Math.min(W, H) * 0.07, 36, 60) * (0.7 + 0.3 * this.s);
      D.avatarPod(ctx, { x: W / 2, y: H * 0.25, r: Rp, img: CB.Assets.get('avatar_' + CB.App.avatar), active: true, pulse: this.t });
      ctx.fillStyle = '#eaf2ff'; ctx.font = '800 ' + clamp(W * 0.016, 13, 18) + 'px Fredoka, Arial';
      ctx.fillText('YOU', W / 2, H * 0.25 + Rp + 22);
      // selectable row of all 13 avatars
      const N = 13, span = Math.min(W * 0.92, 920), step = span / N;
      const ar = clamp(step * 0.4, 12, 26), startX = W / 2 - step * (N - 1) / 2, ry = H * 0.405;
      this._avatarRects = [];
      for (let i = 0; i < N; i++) {
        const ai = i + 1, x = startX + step * i;
        const sel = CB.App.avatar === ai, hov = this.avatarHover === ai;
        const rr = ar * (sel ? 1.22 : hov ? 1.1 : 1);
        D.avatarPod(ctx, { x, y: ry, r: rr, img: CB.Assets.get('avatar_' + ai), active: sel, pulse: this.t });
        this._avatarRects.push({ x, y: ry, r: rr, ai });
      }

      // ===== divider =====
      const dy = H * 0.49;
      const grdL = ctx.createLinearGradient(W * 0.1, 0, W * 0.9, 0);
      grdL.addColorStop(0, 'rgba(255,255,255,0)'); grdL.addColorStop(0.5, 'rgba(255,255,255,0.32)'); grdL.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grdL; ctx.fillRect(W * 0.1, dy, W * 0.8, 2);

      // ===== BOTTOM HALF: settings =====
      ctx.fillStyle = '#7fd0ff'; ctx.font = '800 ' + clamp(W * 0.024, 16, 24) + 'px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('GAME SETTINGS', W / 2, dy + 44);

      // difficulty segmented control
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '600 14px Fredoka, Arial';
      ctx.fillText('DIFFICULTY', W / 2, dy + 82);
      const segs = ['Easy', 'Normal', 'Hard'];
      const segW = clamp(W * 0.13, 96, 160), segH = 48, totW = segW * 3;
      const sx = W / 2 - totW / 2, sy = dy + 96;
      this._diffRects = [];
      for (let i = 0; i < 3; i++) {
        const x = sx + segW * i, on = CB.App.difficulty === i;
        D.roundRectPath(ctx, x + 4, sy, segW - 8, segH, 12);
        ctx.fillStyle = on ? Colors[['green', 'blue', 'red'][i]] : 'rgba(255,255,255,0.10)'; ctx.fill();
        if (on) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); }
        ctx.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.7)'; ctx.font = '700 17px Fredoka, Arial'; ctx.textBaseline = 'middle';
        ctx.fillText(segs[i], x + segW / 2, sy + segH / 2 + 1);
        this._diffRects.push({ x: x + 4, y: sy, w: segW - 8, h: segH, i });
      }
      ctx.textBaseline = 'alphabetic';

      // +2 / +4 stacking toggle
      const stkY = sy + segH + 60;
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '600 14px Fredoka, Arial'; ctx.textAlign = 'center';
      ctx.fillText('STACK +2 / +4 CARDS', W / 2, stkY - 26);
      const tgW = 64, tgH = 32, tgX = W / 2 - tgW / 2, tgY = stkY;
      D.roundRectPath(ctx, tgX, tgY - tgH / 2, tgW, tgH, tgH / 2);
      ctx.fillStyle = CB.App.stacking ? Colors.green : 'rgba(255,255,255,0.18)'; ctx.fill();
      ctx.beginPath(); ctx.arc(CB.App.stacking ? tgX + tgW - tgH / 2 : tgX + tgH / 2, tgY, tgH / 2 - 3, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
      this._stackRect = { x: tgX, y: tgY - tgH / 2, w: tgW, h: tgH };
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '500 12px Fredoka, Arial';
      ctx.fillText(CB.App.stacking ? 'ON — pass the penalty by stacking another draw card' : 'OFF — the next player just draws the penalty', W / 2, stkY + 34);

      // buttons
      this.buttons.start.draw(ctx);
      this.buttons.back.draw(ctx);
      const b = this.buttons.start, pz = 0.5 + 0.5 * Math.sin(this.t * 4);
      ctx.save(); ctx.globalAlpha = 0.35 * pz; ctx.strokeStyle = '#3ee07a'; ctx.lineWidth = 3;
      D.roundRectPath(ctx, b.x - b.w / 2 - 5, b.y - b.h / 2 - 5, b.w + 10, b.h + 10, 22); ctx.stroke(); ctx.restore();
    },
    onPointerDown(x, y) {
      for (const k in this.buttons) if (this.buttons[k].hit(x, y)) this.buttons[k]._down = true;
      if (this._avatarRects) for (const a of this._avatarRects) { if (U.dist(x, y, a.x, a.y) <= a.r + 3) { CB.App.avatar = a.ai; CB.Audio.play('click'); CB.App.save(); } }
      if (this._diffRects) for (const d of this._diffRects) { if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) { CB.App.difficulty = d.i; CB.Audio.play('click'); CB.App.save(); } }
      const s = this._stackRect; if (s && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) { CB.App.stacking = !CB.App.stacking; CB.Audio.play('click'); CB.App.save(); }
    },
    onPointerMove(x, y) {
      this.avatarHover = -1;
      if (this._avatarRects) for (const a of this._avatarRects) { if (U.dist(x, y, a.x, a.y) <= a.r) this.avatarHover = a.ai; }
    },
    onPointerUp(x, y) { for (const k in this.buttons) { const b = this.buttons[k]; if (b._down) { b._down = false; if (b.hit(x, y) && b.onClick) b.onClick(); } } },
  };

  CB.MenuScene = MenuScene;
  CB.IntroScene = IntroScene;
  CB.GameScene = GameScene;
})(typeof window !== 'undefined' ? window : globalThis);
