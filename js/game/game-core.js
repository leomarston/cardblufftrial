/* ===========================================================================
 * CardBluff — Game Core (pure logic, no DOM).
 * Deck construction, rule evaluation, AI opponents, and the authoritative
 * turn state machine. Dual-exported so it can be unit-tested under Node.
 * ========================================================================= */
(function (global) {
  'use strict';

  const COLORS = ['red', 'blue', 'green', 'yellow'];
  const ACTION = ['skip', 'reverse', 'draw2'];

  // Replaceable RNG (browser wires this to the seeded engine RNG).
  let _rnd = Math.random;
  function setRandom(fn) { _rnd = fn || Math.random; }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(_rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ------------------------------- Deck ---------------------------------- */
  let _uid = 1;
  function makeCard(kind, color, value) {
    return { id: _uid++, kind, color: color || null, value: (value == null ? null : value), chosenColor: null };
  }
  // Standard 108-card composition.
  function buildDeck() {
    const deck = [];
    for (const c of COLORS) {
      deck.push(makeCard('number', c, 0));            // one 0
      for (let v = 1; v <= 9; v++) {                  // two each 1-9
        deck.push(makeCard('number', c, v));
        deck.push(makeCard('number', c, v));
      }
      for (const a of ACTION) {                        // two each action
        deck.push(makeCard(a, c, null));
        deck.push(makeCard(a, c, null));
      }
    }
    for (let i = 0; i < 4; i++) {                       // 4 wild + 4 wild4
      deck.push(makeCard('wild', null, null));
      deck.push(makeCard('wild4', null, null));
    }
    return deck;
  }

  // Points value of a card (for scoring / AI weighting).
  function cardPoints(card) {
    if (card.kind === 'number') return card.value;
    if (card.kind === 'wild' || card.kind === 'wild4') return 50;
    return 20; // action cards
  }
  function isWild(card) { return card.kind === 'wild' || card.kind === 'wild4'; }
  function cardLabel(card) {
    if (card.kind === 'number') return String(card.value);
    return { skip: 'Skip', reverse: 'Reverse', draw2: '+2', wild: 'Wild', wild4: '+4' }[card.kind];
  }

  /* ------------------------------- Game ---------------------------------- */
  class Game {
    constructor(opts) {
      opts = opts || {};
      this.numPlayers = opts.numPlayers || 4;
      this.rules = Object.assign({ stacking: false, sevenZero: false }, opts.rules || {});
      this.players = [];
      this.drawPile = [];
      this.discardPile = [];
      this.current = 0;
      this.direction = 1;            // 1 = clockwise (increasing index)
      this.activeColor = null;       // current required color
      this.pendingDraw = 0;          // accumulated +2/+4 to resolve
      this.pendingType = null;       // 'draw2' | 'wild4'
      this.winner = -1;
      this.roundOver = false;
      this.turnCount = 0;
      this.lastAction = null;        // descriptor of the most recent resolved play
      this.log = [];
    }

    setupPlayers(defs) {
      // defs: [{name, isHuman, avatar}]
      this.players = defs.map((d, i) => ({
        id: i, name: d.name, isHuman: !!d.isHuman, avatar: d.avatar || 1,
        hand: [], saidBluff: false, level: d.level != null ? d.level : 1,
      }));
      this.numPlayers = this.players.length;
    }

    deal(handSize) {
      handSize = handSize || 7;
      this.drawPile = shuffle(buildDeck());
      this.discardPile = [];
      for (const p of this.players) p.hand = [];
      for (let r = 0; r < handSize; r++) {
        for (const p of this.players) p.hand.push(this.drawPile.pop());
      }
      // Flip a clean starting card: redraw any non-number to avoid odd starts.
      let start;
      do {
        start = this.drawPile.pop();
        if (start.kind !== 'number') this.drawPile.unshift(start); // bury at bottom
      } while (start.kind !== 'number');
      this.discardPile.push(start);
      this.activeColor = start.color;
      this.current = 0;
      this.direction = 1;
      this.pendingDraw = 0; this.pendingType = null;
      this.winner = -1; this.roundOver = false; this.turnCount = 0;
    }

    /* --------------------------- Queries ------------------------------- */
    topCard() { return this.discardPile[this.discardPile.length - 1]; }
    effectiveColor() { return this.activeColor; }

    nextIndex(from, steps) {
      steps = steps == null ? 1 : steps;
      const n = this.numPlayers;
      return ((from + this.direction * steps) % n + n) % n;
    }

    // Can `card` be legally played right now (ignoring pending-draw forcing)?
    isPlayable(card) {
      const top = this.topCard();
      const color = this.activeColor;
      if (card.kind === 'wild' || card.kind === 'wild4') return true;
      if (card.color === color) return true;
      if (card.kind === 'number' && top.kind === 'number' && card.value === top.value) return true;
      if (card.kind !== 'number' && card.kind === top.kind) return true; // match action symbol
      return false;
    }

    legalMoves(playerIdx) {
      const p = this.players[playerIdx];
      // When a +2/+4 is pending and stacking is on, only matching stack cards count.
      if (this.pendingDraw > 0 && this.rules.stacking) {
        const need = this.pendingType;
        return p.hand.filter((c) => c.kind === need).map((c) => c.id);
      }
      if (this.pendingDraw > 0 && !this.rules.stacking) return []; // forced to draw
      return p.hand.filter((c) => this.isPlayable(c)).map((c) => c.id);
    }
    hasLegalMove(playerIdx) { return this.legalMoves(playerIdx).length > 0; }

    /* --------------------------- Mutations ----------------------------- */
    reshuffleIfNeeded() {
      if (this.drawPile.length > 0) return;
      if (this.discardPile.length <= 1) return; // nothing to recycle
      const top = this.discardPile.pop();
      const recycled = this.discardPile;
      // reset chosen colors on recycled wilds
      for (const c of recycled) { if (isWild(c)) { c.chosenColor = null; c.color = null; } }
      this.drawPile = shuffle(recycled);
      this.discardPile = [top];
    }

    drawForPlayer(playerIdx, n) {
      const p = this.players[playerIdx];
      const drawn = [];
      for (let i = 0; i < n; i++) {
        this.reshuffleIfNeeded();
        if (this.drawPile.length === 0) break;
        const c = this.drawPile.pop();
        p.hand.push(c); drawn.push(c);
      }
      if (p.hand.length !== 1) p.saidBluff = false;
      return drawn;
    }

    advanceTurn(steps) {
      this.current = this.nextIndex(this.current, steps == null ? 1 : steps);
      this.turnCount++;
    }

    /* Play a card. `chosenColor` required for wild/wild4.
     * Returns a descriptor used by the presentation layer to drive animation. */
    playCard(playerIdx, cardId, chosenColor) {
      const p = this.players[playerIdx];
      const idx = p.hand.findIndex((c) => c.id === cardId);
      if (idx < 0) return { ok: false, reason: 'not-in-hand' };
      const card = p.hand[idx];

      const stackResolve = this.pendingDraw > 0 && this.rules.stacking;
      if (!stackResolve && !this.isPlayable(card)) return { ok: false, reason: 'illegal' };
      if (stackResolve && card.kind !== this.pendingType) return { ok: false, reason: 'must-stack' };

      p.hand.splice(idx, 1);
      this.discardPile.push(card);

      const res = { ok: true, card, player: playerIdx, reverse: false, skip: false,
                    draw: 0, drawType: null, wild: false, color: null, won: false, skippedPlayer: -1 };

      // Resolve color
      if (isWild(card)) {
        const col = chosenColor || this._aiBestColor(p) || 'red';
        card.chosenColor = col; card.color = null;
        this.activeColor = col; res.wild = true; res.color = col;
      } else {
        this.activeColor = card.color; res.color = card.color;
      }

      // Win check (going out)
      if (p.hand.length === 0) {
        res.won = true; this.winner = playerIdx; this.roundOver = true;
        this.lastAction = res; this.log.push(res); return res;
      }

      // Effects
      switch (card.kind) {
        case 'reverse':
          this.direction *= -1; res.reverse = true;
          if (this.numPlayers === 2) { res.skip = true; }
          break;
        case 'skip': res.skip = true; break;
        case 'draw2':
          if (this.rules.stacking) { this.pendingDraw += 2; this.pendingType = 'draw2'; }
          else { this.pendingDraw = 2; this.pendingType = 'draw2'; }
          res.draw = 2; res.drawType = 'draw2';
          break;
        case 'wild4':
          if (this.rules.stacking) { this.pendingDraw += 4; this.pendingType = 'wild4'; }
          else { this.pendingDraw = 4; this.pendingType = 'wild4'; }
          res.draw = 4; res.drawType = 'wild4';
          break;
        default: break;
      }

      // Determine who acts next.
      if (res.skip) { res.skippedPlayer = this.nextIndex(playerIdx, 1); this.advanceTurn(2); }
      else this.advanceTurn(1);
      res.next = this.current;

      this.lastAction = res; this.log.push(res);
      return res;
    }

    // Pending-draw resolution when stacking is off OR a player can't stack.
    resolvePendingDraw(playerIdx) {
      const n = this.pendingDraw;
      const drawn = this.drawForPlayer(playerIdx, n);
      this.pendingDraw = 0; this.pendingType = null;
      // drawing because of +2/+4 forfeits the turn
      this.advanceTurn(1);
      return { drawn, count: n, next: this.current };
    }

    _aiBestColor(p) {
      const cnt = { red: 0, blue: 0, green: 0, yellow: 0 };
      for (const c of p.hand) if (c.color && cnt[c.color] != null) cnt[c.color]++;
      let best = null, bestN = -1;
      for (const c of COLORS) if (cnt[c] > bestN) { bestN = cnt[c]; best = c; }
      if (bestN === 0) best = COLORS[Math.floor(_rnd() * 4)];
      return best;
    }
  }

  /* -------------------------------- AI ----------------------------------- */
  const AI = {
    // Decide the move for `playerIdx`. Pending-draw forcing is handled by the
    // caller; this is called only when the player has a genuine choice.
    decide(game, playerIdx) {
      const p = game.players[playerIdx];
      const legalIds = game.legalMoves(playerIdx);
      if (legalIds.length === 0) return { type: 'draw' };
      const legal = legalIds.map((id) => p.hand.find((c) => c.id === id));

      const nextP = game.players[game.nextIndex(playerIdx, 1)];
      const nextLow = nextP.hand.length <= 2;
      const selfLow = p.hand.length <= 3;
      const level = p.level == null ? 1 : p.level;

      // Easy bots sometimes just play a random legal card.
      if (level === 0 && _rnd() < 0.35) {
        const card = legal[Math.floor(_rnd() * legal.length)];
        return this._wrap(game, p, card);
      }

      const colored = legal.filter((c) => !isWild(c));
      const wilds = legal.filter((c) => isWild(c));

      const score = (c) => {
        let s = 0;
        switch (c.kind) {
          case 'number': s = 1 + c.value * 0.06; break;
          case 'reverse': s = 2.2; break;
          case 'skip': s = 3 + (nextLow ? 4 : 0); break;
          case 'draw2': s = 3.5 + (nextLow ? 5 : 0); break;
          case 'wild': s = 0.5; break;
          case 'wild4': s = 1 + (nextLow ? 6 : 0) + (selfLow ? 2 : 0); break;
        }
        // Prefer playing from our most-stocked color to keep options open later.
        if (c.color) {
          const same = p.hand.filter((h) => h.color === c.color).length;
          s += same * 0.12;
        }
        if (level >= 2) { // hard bots value tempo control a bit more
          if (c.kind === 'skip' || c.kind === 'draw2') s += 0.6;
        }
        return s;
      };

      let pool;
      if (colored.length > 0) {
        // Normally save wilds; occasionally unleash a +4 on a vulnerable next player.
        pool = colored.slice();
        if (nextLow && wilds.some((w) => w.kind === 'wild4') && _rnd() < (level >= 2 ? 0.8 : 0.4)) {
          pool.push(wilds.find((w) => w.kind === 'wild4'));
        }
      } else {
        pool = wilds.length ? wilds : legal;
      }

      pool.sort((a, b) => score(b) - score(a));
      // a touch of nondeterminism so bots are not perfectly predictable
      let pick = pool[0];
      if (pool.length > 1 && level < 2 && _rnd() < 0.18) pick = pool[1];
      return this._wrap(game, p, pick);
    },

    _wrap(game, p, card) {
      const move = { type: 'play', cardId: card.id };
      if (isWild(card)) move.color = this._bestColor(p, card);
      return move;
    },

    _bestColor(p, exclude) {
      const cnt = { red: 0, blue: 0, green: 0, yellow: 0 };
      for (const c of p.hand) if (c !== exclude && c.color && cnt[c.color] != null) cnt[c.color]++;
      let order = COLORS.slice().sort((a, b) => cnt[b] - cnt[a]);
      if (cnt[order[0]] === 0) return COLORS[Math.floor(_rnd() * 4)];
      return order[0];
    },

    // After drawing a card with no prior move, should/which to play?
    decideAfterDraw(game, playerIdx, drawnCard) {
      if (game.pendingDraw > 0) return { type: 'pass' };
      if (game.isPlayable(drawnCard)) {
        const p = game.players[playerIdx];
        const move = { type: 'play', cardId: drawnCard.id };
        if (isWild(drawnCard)) move.color = this._bestColor(p, drawnCard);
        return move;
      }
      return { type: 'pass' };
    },

    // Probability a bot remembers to call "BLUFF" when down to one card.
    callsBluff(level) { return _rnd() < [0.55, 0.8, 0.97][level == null ? 1 : level]; },
    // Probability a bot catches an opponent who forgot to call.
    catchesBluff(level) { return _rnd() < [0.3, 0.6, 0.92][level == null ? 1 : level]; },
  };

  /* ------------------------------ Exports -------------------------------- */
  const api = {
    COLORS, ACTION, buildDeck, makeCard, cardPoints, cardLabel, isWild, Game, AI, setRandom,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const CB = (global.CB = global.CB || {});
  CB.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
