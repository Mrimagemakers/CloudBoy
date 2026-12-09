# Cloud Boy: The Nine Worlds

A connected browser & VR adventure. Play as Oliver — Cloud Boy — across the Nine Worlds.
Open **index.html** (the hub) and pick a chapter. Progress is saved per-device in the browser.

## Play
Live site (GitHub Pages): enable Pages on the `main` branch, root folder — the hub is `index.html`.

- **Hub** `/index.html` — story launcher + world select + progress.
- **Chapter I — Trotopia** `/trotopia/` — ancient ruins, Cloud Sense, the Faded Guardian. (Three.js + WebXR)
- **Chapter II — Stratopia** `/stratopia/` — waterfall terraces, the three Sigils, the Corrupted Sky Guardian. (Three.js + WebXR)
- **Bonus — Sky Run** `/battle/` — the "Battle for Stratopia" arcade runner (Three.js).

More worlds (Thermesia, Inesia, Magnopia, Mesopia, Extopia, The Core, The Heavens) roll out on the same engine.

## Controls
Keyboard / touch / **Xbox & PlayStation controllers**. On Meta Quest, open a world and tap **Enter VR**.
- Move: WASD / left stick · Jump: Space / A · Storm Strike: J or click / X · Dash: Shift / B
- Cloud Sense (Trotopia): hold C / Y or LT · Restore / Claim: E / LB
- Camera: drag, or the right stick · Pause: P / Start or View

## Assets
- Shared character model: `/battle/assets/oliver.glb` (used by every world).
- The Trotopia & Stratopia worlds are self-contained single-file Three.js (r128) builds.
- The Sky Run bonus loads Three.js and helper modules from mindblown.ai at runtime.

Built for PenGame Publishing.
