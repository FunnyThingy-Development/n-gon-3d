# n-gon 3D

A **100% gameplay-parity** 3D WebGL port of [`landgreen/n-gon`](https://github.com/landgreen/n-gon) (GPLv3).

Instead of re-implementing `n-gon`, this app runs the **actual unmodified `landgreen/n-gon` engine** (Matter.js physics + all original `js/*.js` modules) and mirrors every live body, slope, door, enemy, boss, projectile, drone, bot, constraint/rope, power-up orb, field aura, and player leg-IK animation into a real-time **Three.js WebGL 3D world**.

Live site: [https://funnythingy-development.github.io/n-gon-3d/](https://funnythingy-development.github.io/n-gon-3d/)

## What You Get (True 100% Original Parity)

- **All 611 Original Tech Entries** — exact `effect()`, `remove()`, `allowed()`, `descriptionFunction()`, synergies, skins (`tungsten carbide`, `nitinol`, `adhesion`, etc.), bots, lore, and junk tech.
- **All 12 Original Guns** — `nail gun`, `shotgun`, `super balls`, `wave`, `missiles`, `grenades`, `spores`, `drones`, `foam`, `harpoon`, `mine`, `laser` with every tech interaction intact.
- **All 12 Original Fields** — `field emitter`, `standing wave`, `perfect diamagnetism`, `negative mass`, `molecular assembler`, `plasma torch`, `time dilation`, `metamaterial cloaking`, `pilot wave`, `wormhole`, `grappling hook`, `portal`.
- **All Original Maps, Quirks & Modes** — all 7 unique maps (`initial`, `reservoir`, `factory`, `interferometer`, `reactor`, `subway`, `final`), all 22 playable maps, all community maps (`level2.js`), tutorial levels, level editor, deterministic run seeds, checkpoint save/load, difficulty modes, constraints, pacifist/secret runs, and lore.
- **4 Live Camera Modes**:
  - **`2.5D`** *(default)* — pixel-locked perspective 3D world with shadows + translucent original 2D FX layer (`FX` toggle) so custom 2D beams, wires, headlights, wind arrows, and hints line up 1:1.
  - **`3P`** — angled third-person 3D view showcasing the minimalist white sphere player, hollow eye ring, and real `m.calcLeg()` animated legs.
  - **`1P`** — first-person 3D mode with minimalist drafting-outline weapon viewmodels synced live to your active gun; camera look feeds directly into `simulation.mouseInGame`.
  - **`2D`** — classic pure original 2D `n-gon`.
- **Quick Controls**: Press **`V`** to toggle **`1P` ↔ `3P`**, **`B`** to toggle **`2.5D` ↔ `2D`**, **`FX`** to toggle the 2D custom-effects overlay, and **`Depth`** to toggle deep 3D architectural extrusion. All original `n-gon` controls (`WASD`, `Space`, `Q`/`E`, `LMB`, `RMB`, `P`, `O`) work natively.

## Development

```bash
npm install
npm run dev
npm run build
```

## License

Original game by Ross Landgreen ([`landgreen/n-gon`](https://github.com/landgreen/n-gon)), licensed under **GPL-3.0** — see [`LICENSE`](LICENSE). This 3D WebGL port preserves the GPL-3.0 license.
