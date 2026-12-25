# n-gon 3D

A 3D WebGL port of [`landgreen/n-gon`](https://github.com/landgreen/n-gon) built with Three.js and Vite, preserving `n-gon`'s clean minimalist geometric aesthetic while expanding all 30 canonical maps into playable 3D arenas.

## Features

- **All 30 Canonical Maps Extracted & Expanded into 3D**:
  - **Unique & Progression (7)**: `initial`, `reservoir`, `factory`, `interferometer`, `reactor`, `subway`, `final`
  - **Core Playable Pool (23)**: `labs`, `rooftops`, `skyscrapers`, `warehouse`, `highrise`, `office`, `aerie`, `satellite`, `sewers`, `testChamber`, `pavilion`, `lock`, `towers`, `flocculation`, `gravitron`, `substructure`, `corridor`, `furnace`, `superstructure`, `HVAC`, `chute`, `refinery`, `vault`
  - Toggle **3D Expansion** on/off from the Maps dialog to compare expanded Z-axis arenas (catwalks, pillars, staggered cover blocks) with classic extruded layouts.
- **Faithful Map Quirks & Mechanisms**:
  - Pressure **buttons** (player or dynamic physics blocks) & sliding **blast doors**
  - Directional **boost pads**, swirling **wind / HVAC zones** (reversible via buttons)
  - Rotating **rotors / spinners**, oscillating **movers**, rideable **elevators**
  - Paired teleporter **portals**, reflective **mirrors**, **vanish** platforms, **fizzlers**, dripping **acid/coolant**, cycling **furnace** hazards, rising **reservoir/final** fluid
  - **`gravitron`** gravity-reversal columns (`+1G` ↔ `-1G` with smooth camera roll)
  - **`satellite`** low gravity (`0.38G`) with starfield dome & Earth horizon
  - **`subway`** dual-track underground hall with moving 3D metro trains
  - **`factory`** dim east wing restored via power button
  - **`reactor`** pulsing containment core & auto-opening entry blast door
  - **`final`** multi-phase geometric boss arena
- **Minimalist `n-gon`-Inspired 3D Models**:
  - Iconic matte white sphere player with hollow charcoal eye ring and sleek 2-segment dark legs
  - Clean geometric silhouettes with thin `#333` ink outlines for all 6 weapons, enemies (Starter, Shooter, Laser, Bomber), and Final Boss
- **Camera Perspectives**:
  - **`V`** toggles directly between **First-Person (`1P`)** and **Third-Person (`3P`)** (with wall-collision avoidance boom)
  - Segmented **`1P | 3P | 2.5D`** HUD switcher includes classic **2.5D side view**
- **6 Weapons & 5 Field Modes**:
  - Guns (`1`–`6`, `Q`/`E`, scroll): **Nail Gun**, **Shotgun**, **Super Balls** (bouncing), **Wave** (piercing ring), **Missiles** (explosive splash), **Laser** (reflects off mirrors)
  - Fields (`RMB` / `F`, switch with `R`): **Field Emitter** (grab & throw physics blocks), **Standing Wave** (reflective barrier), **Time Dilation**, **Negative Mass**, **Grappling Hook**
- **Procedural Web Audio SFX** & **Roguelite Tech Upgrades**

## Controls

| Key | Action |
|---|---|
| `WASD` | Move |
| `Space` | Jump (coyote time & jump buffer) |
| `Shift` | Sprint |
| `C` / `Ctrl` | Crouch |
| `Mouse` / Arrow Keys | Look |
| `LMB` | Fire weapon |
| `RMB` / `F` | Activate field ability |
| `R` | Cycle field mode |
| `1`–`6` / `Q` / `E` / Scroll | Switch weapon |
| `V` | Toggle First-Person (`1P`) ↔ Third-Person (`3P`) |
| `N` | Toggle Free-Fly tour mode |
| `M` / `P` / `Esc` | Open 30-Map Browser & Settings |

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Re-extract canonical map data from a local clone of `landgreen/n-gon`:

```bash
npm run extract
```

## Credits

Original 2D game by Ross Landgreen ([`landgreen/n-gon`](https://github.com/landgreen/n-gon)).
