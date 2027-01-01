# n-gon 3D

A 3D WebGL port of [`landgreen/n-gon`](https://github.com/landgreen/n-gon) built with Three.js and Vite, recreating the original minimalist geometric aesthetic, gameplay loop, all 12 original guns, all 12 original fields, and the real **610-entry original tech catalog** across all 30 canonical maps expanded into 3D.

Live site: [https://funnythingy-development.github.io/n-gon-3d/](https://funnythingy-development.github.io/n-gon-3d/)

## What's Recreated from Original `n-gon`

- **All 610 Original Tech Entries** (`src/data/original-tech.json`, extracted from `n-gon/js/tech.js`): real names, descriptions, categories (`tech`, `gun`, `field`, `bot`, `skin`, `heal`, `junk`), `maxCount`, `frequency`, tag filtering by owned guns/fields, research rerolls, coupling, duplicate chance, and companion bots (`nail-bot`, `laser-bot`, `foam-bot`, `plasma-bot`, `missile-bot`, `orbital`).
- **All 12 Original Guns**: `nail gun`, `shotgun`, `super balls` (3 bouncing kinetic spheres), `wave`, `missiles` (homing + splash), `grenades` (bouncy 1.3s fuse), `spores` (homing swarm), `drones` (autonomous attack + power-up fetching), `foam` (adhesive slow + DoT), `harpoon` (tethered piercing pull), `mine` (proximity mines), and `laser` (reflects off mirrors/walls/blocks).
- **All 12 Original Fields**: `field emitter`, `standing wave` (3 permanent oscillating shields + 150 max energy), `perfect diamagnetism`, `negative mass`, `molecular assembler`, `plasma torch`, `time dilation`, `metamaterial cloaking`, `pilot wave`, `wormhole`, `grappling hook`, and `portal` (paired blue/orange surface portals).
- **Original Power-Up Orbs & Loop**: Bouncy physical orbs (`heal`, `ammo`, `research`, `coupling`, `gun`, `field`, `tech`, `difficulty`) with magnet pull, mob drops, floating damage numbers, classic bottom-left JS console log, `easy` / `normal` / `hard` / `why` difficulty modes, and authentic choice overlays with research rerolls.
- **All 30 Canonical Maps Expanded into 3D**:
  - **Unique & Progression (7)**: `initial`, `reservoir`, `factory`, `interferometer`, `reactor`, `subway`, `final`
  - **Core Playable Pool (23)**: `labs`, `rooftops`, `skyscrapers`, `warehouse`, `highrise`, `office`, `aerie`, `satellite`, `sewers`, `testChamber`, `pavilion`, `lock`, `towers`, `flocculation`, `gravitron`, `substructure`, `corridor`, `furnace`, `superstructure`, `HVAC`, `chute`, `refinery`, `vault`
  - Includes buttons, doors, boost pads, reversible `HVAC` wind zones, rotors/spinners, movers & `subway` trains, rideable elevators, paired portals, reflective mirrors, vanish platforms, fizzlers, drips, cycling `furnace` hazards, rising `reservoir`/`final` fluid, `gravitron` gravity flips, `factory` power switch, and `satellite` `0.38G` orbital sky.
- **Minimalist `n-gon` 3D Models & Cameras**: Matte white sphere player with hollow charcoal eye ring and sleek 2-segment dark legs, clean drafting-outline weapon silhouettes, pure Platonic-solid enemies & Boss, **`V`** toggling directly between **First-Person (`1P`)** and **Third-Person (`3P`)**, plus classic **`2.5D` side view**.

## Controls

| Key | Action |
|---|---|
| `WASD` | Move |
| `Space` | Jump (coyote time & jump buffer) |
| `Shift` / `C` | Sprint / Crouch |
| `Mouse` / Arrows | Look |
| `LMB` | Fire weapon |
| `RMB` / `F` | Activate field ability |
| `R` | Cycle field mode |
| `Q` / `E` / `1`–`=` / Scroll | Switch owned gun |
| `V` | Toggle First-Person (`1P`) ↔ Third-Person (`3P`) |
| `N` | Toggle Free-Fly tour mode |
| `M` / `P` / `Esc` | Open Menu (30 Maps · 12 Guns & 12 Fields · 610 Tech Pool) |

## Development

```bash
npm install
npm run dev
npm run build
```

Re-extract original maps or tech from a local clone of `landgreen/n-gon`:

```bash
npm run extract
node scripts/extract-original-catalog.mjs
```

## Credits

Original 2D game by Ross Landgreen ([`landgreen/n-gon`](https://github.com/landgreen/n-gon)).
