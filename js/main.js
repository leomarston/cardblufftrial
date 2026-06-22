/* ===========================================================================
 * CardBluff — Bootstrap. Persistent settings, asset manifest, loading screen,
 * engine start.
 * ========================================================================= */
(function (global) {
  'use strict';
  const CB = (global.CB = global.CB || {});

  /* --------------------------- persistent settings ---------------------- */
  const App = {
    sound: true, music: true, avatar: 1, difficulty: 1, stacking: false, theme: 0, fast: false,
    load() {
      try {
        const s = JSON.parse(localStorage.getItem('cardbluff') || '{}');
        Object.assign(this, s);
      } catch (e) { /* ignore */ }
      this.difficulty = Math.max(0, Math.min(2, this.difficulty | 0));
      this.avatar = Math.max(1, Math.min(13, this.avatar | 0));
    },
    save() {
      try {
        localStorage.setItem('cardbluff', JSON.stringify({
          sound: this.sound, music: this.music, avatar: this.avatar,
          difficulty: this.difficulty, stacking: this.stacking, theme: this.theme,
        }));
      } catch (e) { /* ignore */ }
    },
  };
  CB.App = App;

  /* ------------------------------- manifest ----------------------------- */
  function buildManifest() {
    const m = {};
    const colors = ['red', 'blue', 'green', 'yellow'];
    const vals = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'draw2', 'skip', 'reverse'];
    for (const c of colors) for (const v of vals) m['card_' + c + '_' + v] = 'assets/cards/' + c + '/' + v + '.png';
    m['card_wild_wild'] = 'assets/cards/wild/wild.png';
    m['card_wild_wild4'] = 'assets/cards/wild/wild4.png';
    for (let i = 1; i <= 13; i++) m['avatar_' + i] = 'assets/avatars/char_' + i + '.png';
    return m;
  }

  /* ------------------------------- boot --------------------------------- */
  function boot() {
    App.load();
    CB.Audio.setSfx(App.sound);
    CB.Audio.setMusic(App.music);

    const loader = document.getElementById('loader');
    const bar = document.getElementById('loaderBar');
    const pct = document.getElementById('loaderPct');

    const start = () => {
      CB.Engine.init('game');
      CB.Draw.buildBack();
      CB.Engine.setScene(CB.MenuScene, true);
      CB.Engine.start();
      if (loader) { loader.style.opacity = '0'; setTimeout(() => loader.remove(), 600); }
    };

    CB.Assets.load(buildManifest(), (p) => {
      if (bar) bar.style.width = Math.round(p * 100) + '%';
      if (pct) pct.textContent = Math.round(p * 100) + '%';
    }).then(() => {
      // give the web font a beat to settle, then start
      if (document.fonts && document.fonts.ready) {
        Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]).then(start);
      } else { setTimeout(start, 50); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
