# 🃏 CardBluff — The Ultimate Card Showdown

A fast, polished, **browser-based** competitive card game in the classic
colour-and-number "shedding" genre. You play against **three AI opponents**
around a beautifully rendered table — match colours, numbers and symbols, drop
wilds, weaponise +2 / +4, and empty your hand first. Don't forget to call
**BLUFF!** when you're down to your last card… or get caught and pay the price.

Built from scratch with a custom HTML5 Canvas engine — no game frameworks — and
designed to look and feel like a finished commercial product.

---

## ▶ Play it

Just open **`index.html`** in any modern browser. No build step, no install.

For the smoothest experience (and so audio can autoplay correctly), you can also
serve it locally:

```bash
# from the project root
python3 -m http.server 8000
# then open http://localhost:8000
```

Play on desktop (mouse) or mobile/tablet (touch). Landscape is recommended on
phones.

---

## 🎮 How to play

- **Goal:** be the first to empty your hand.
- **Match** the top card by **colour**, **number**, or **symbol**.
- **Wild / +4:** play any time and choose the next colour.
- **+2 / +4:** the next player draws cards and is skipped (or *stacks* back, if
  that house rule is enabled).
- **Skip:** the next player loses their turn. **Reverse:** flips play direction.
- **Draw:** no legal card? Draw one — if it's playable you may use it.
- **BLUFF!:** when you reach **one card**, hit the glowing **BLUFF!** button in
  time. Forget, and an opponent can catch you for a **+2** penalty.
- **Catch:** the instant a rival drops to one card without calling it, **tap
  their avatar** to punish them.

You only ever see **your** hand; the other three seats are AI players whose
strength scales with the chosen difficulty.

---

## ✨ Features

- **Custom canvas engine** — fixed game loop, HiDPI scaling, tween system with
  10+ easing curves, particle systems, screen shake, scene manager.
- **Hand-crafted graphics** — procedurally rendered felt table with wood rim,
  vignette and lighting; an original **CardBluff** card back; dynamic card
  glow / lift / shadow; animated direction ring and live colour indicator.
- **Juicy animation** — arcing card throws with mid-air 3D flips, staggered
  dealing, draw-pile pulls, impact dust, confetti, colour bursts, floating
  action text (SKIP! / REVERSE! / +2 / CAUGHT! …).
- **Fully synthesized audio** — every sound effect and the ambient music track
  are generated live with the Web Audio API (zero audio files, works offline).
- **Smart AI** — three difficulty levels with heuristic play: saving wilds,
  targeting vulnerable opponents, strategic colour choice, and a human-catchable
  bluff mechanic.
- **Options** — avatar picker, Easy/Normal/Hard difficulty, +2/+4 stacking
  house rule, sound & music toggles, all persisted via `localStorage`.
- **Responsive** — adapts to any screen size; touch and mouse supported.

---

## 🗂 Project structure

```
index.html              # shell + loading screen + script order
css/style.css           # page shell, loader, portrait hint
assets/
  cards/<colour>/*.png   # CC0 card faces
  cards/wild/*.png       # wild & +4
  avatars/char_*.png     # CC0 character avatars
  CREDITS.txt
js/
  core/util.js          # math, easing, RNG, colour, tweens, particles
  core/audio.js         # Web Audio synthesised SFX + music
  core/engine.js        # canvas, loop, input, scenes, asset loader
  game/game-core.js     # pure rules / deck / AI / state machine (DOM-free)
  render/draw.js        # table, card back, card/avatar/button/wheel drawing
  render/scenes.js      # menu + gameplay scenes & animation orchestration
  main.js               # settings, asset manifest, bootstrap
```

The game logic in `game/game-core.js` is deliberately DOM-free and dual-exported
so it can be unit-tested under Node.

---

## 🧪 Tested

- **Rules engine:** 108-card deck composition, card conservation and clean
  termination verified across 400 simulated games (mixed rule sets).
- **Render/scene layer:** headless smoke runs that drive full rounds through the
  real menu → game → result flow, exercising bluff, catch, colour-pick, restart
  and resize paths.

---

## 📜 Credits & licence

Card faces and avatars: free **CC0** "Card Asset Pack" by *natomarcacini*
(see `assets/CREDITS.txt`). All other art, code, sound and branding are original
to CardBluff. CardBluff is an independent original game and is not affiliated
with or endorsed by any other card-game brand.
