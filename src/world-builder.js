// Converts extracted landgreen/n-gon 2D maps into rich, expanded 3D WebGL worlds
// with architectural depth, flanking catwalks, procedural textures, interactive mechanisms,
// and signature per-map quirks.
import * as THREE from 'three';
import extractedMaps from './data/extracted-maps.json';
import { getMapMeta } from './map-metadata.js';
import {
  getWallTexture,
  getFloorGridTexture,
  getBlockTexture,
  getHazardStripeTexture,
  getFluidTexture,
} from './textures.js';

export const SCALE = 1 / 42; // 42 n-gon px = 1m

// Helper: compute centroid & signed area of 2D polygon (in 3D XY coords)
function polyArea2D(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

// Normalize giant n-gon background boundary slabs so they frame cleanly without insane 3D overdraw
function clampDim(v, max = 95) {
  return Math.max(-max, Math.min(max, v));
}

function makeEdgeLines(geometry, color = 0x222831, opacity = 0.42, threshold = 22) {
  const edges = new THREE.EdgesGeometry(geometry, threshold);
  const mat = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  return new THREE.LineSegments(edges, mat);
}

function tileTex(baseTex, repX, repY) {
  const t = baseTex.clone();
  t.needsUpdate = true;
  t.repeat.set(Math.max(1, Math.round(repX)), Math.max(1, Math.round(repY)));
  return t;
}

// Extract normalized Subway station layout (original subway dynamically swaps rooms during train rides)
function buildSubwayLayout() {
  return {
    rects: [
      // Main central platform
      { x: -1600, y: 0, w: 3200, h: 240, angle: 0 },
      // Left station wing
      { x: -5600, y: 0, w: 3000, h: 240, angle: 0 },
      // Right station wing (exit station)
      { x: 2600, y: 0, w: 3000, h: 240, angle: 0 },
      // Deep rail bed
      { x: -6200, y: 260, w: 12400, h: 200, angle: 0 },
      // Tunnel roof
      { x: -6200, y: -1100, w: 12400, h: 280, angle: 0 },
      // End caps
      { x: -6200, y: -1100, w: 350, h: 1560, angle: 0 },
      { x: 5850, y: -1100, w: 350, h: 1560, angle: 0 },
      // Overhead mezzanine walkways
      { x: -900, y: -420, w: 1800, h: 65, angle: 0 },
      { x: -4500, y: -420, w: 1100, h: 65, angle: 0 },
      { x: 3400, y: -420, w: 1100, h: 65, angle: 0 },
      // Support pillars
      { x: -1200, y: -820, w: 130, h: 820, angle: 0 },
      { x: 1070, y: -820, w: 130, h: 820, angle: 0 },
      { x: -3800, y: -820, w: 130, h: 820, angle: 0 },
      { x: 3700, y: -820, w: 130, h: 820, angle: 0 },
      // Boarding steps
      { x: -2450, y: -20, w: 240, h: 45, angle: 0 },
      { x: 2210, y: -20, w: 240, h: 45, angle: 0 },
    ],
    polys: [],
    bodies: [
      { x: -300, y: -110, w: 90, h: 90 },
      { x: 250, y: -110, w: 80, h: 75 },
      { x: -4100, y: -120, w: 95, h: 95 },
      { x: 3900, y: -120, w: 95, h: 95 },
      { x: 0, y: -520, w: 85, h: 85 },
    ],
    buttons: [{ x: -4200, y: -25, w: 120, color: 'hsl(38, 100%, 60%)' }],
    doors: [{ x: 4650, y: -320, w: 70, h: 320, distance: 320, speed: 6 }],
    boosts: [
      { x: -1500, y: -15, launchHeight: 750, angle: Math.PI / 2 },
      { x: 1500, y: -15, launchHeight: 750, angle: Math.PI / 2 },
    ],
    winds: [],
    rotors: [],
    spinners: [],
    movers: [
      { x: -2500, y: 120, w: 620, h: 55, vx: 18, isTransport: true },
      { x: 1880, y: 120, w: 620, h: 55, vx: -18, isTransport: true },
    ],
    elevators: [],
    lasers: [],
    hazards: [],
    portals: [],
    mirrors: [],
    vanishes: [],
    fizzlers: [],
    drips: [
      { x: -600, yMin: -820, yMax: 0, period: 95, color: 'hsla(175, 80%, 40%, 0.6)' },
      { x: 3100, yMin: -820, yMax: 0, period: 110, color: 'hsla(175, 80%, 40%, 0.6)' },
    ],
    mobSpawns: [
      { x: -900, y: -160, kind: 'group' },
      { x: 900, y: -160, kind: 'group' },
      { x: -3500, y: -160, kind: 'mob' },
      { x: -4800, y: -160, kind: 'elite' },
      { x: 3500, y: -160, kind: 'mob' },
      { x: 4300, y: -160, kind: 'elite' },
      { x: 0, y: -560, kind: 'mob' },
    ],
    spawn: { x: 0, y: -110 },
    enter: { x: 0, y: -110 },
    exit: { x: 5150, y: -120 },
    bounds: { minX: -5850, minY: -860, maxX: 5850, maxY: 260 },
  };
}

export function buildWorld(name, scene, expansion = true) {
  const rawBase = extractedMaps[name];
  if (!rawBase) throw new Error(`Unknown map: ${name}`);
  const meta = getMapMeta(name);
  const pal = meta.palette;

  // Use curated expanded layout for subway (original swaps stations dynamically)
  const raw = name === 'subway' ? { ...rawBase, ...buildSubwayLayout() } : rawBase;

  const group = new THREE.Group();
  group.name = `world-${name}`;
  scene.add(group);

  // Environment atmosphere
  scene.background = new THREE.Color(pal.sky);
  scene.fog = new THREE.FogExp2(pal.fog, pal.fogDensity);

  // Lights
  const hemi = new THREE.HemisphereLight(pal.ambient, pal.outdoor ? 0x5c6675 : 0x6b7280, pal.outdoor ? 0.95 : 0.85);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(pal.sun, pal.sunInt);
  sun.position.set(35, 65, 42);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -75;
  sun.shadow.camera.right = 75;
  sun.shadow.camera.top = 60;
  sun.shadow.camera.bottom = -60;
  sun.shadow.bias = -0.0005;
  group.add(sun);

  const rim = new THREE.DirectionalLight(pal.accent, 0.28);
  rim.position.set(-40, 20, -35);
  group.add(rim);

  // Shared materials
  const wallBaseTex = getWallTexture(pal.wall, pal.seam);
  const floorBaseTex = getFloorGridTexture(pal.floor, pal.seam);
  const blockTex = getBlockTexture(pal.block, pal.seam);
  const stripeTex = getHazardStripeTexture();
  const fluidTex = getFluidTexture(pal.fluidA, pal.fluidB);

  const makeSolidMat = (isFloorLike, w, h, colorOverride = null) => {
    const t = tileTex(isFloorLike ? floorBaseTex : wallBaseTex, w / 6, h / 6);
    return new THREE.MeshStandardMaterial({
      color: colorOverride || 0xffffff,
      map: t,
      roughness: 0.82,
      metalness: 0.08,
    });
  };

  const depth = meta.depth;
  const halfZ = depth / 2;

  // World data arrays returned to physics & simulation
  const world = {
    name,
    meta,
    group,
    depth,
    halfZ,
    gravityBase: 26 * meta.gravity,
    gravityDir: 1, // +1 normal down, -1 inverted (gravitron)
    solids: [], // AABBs: { x, y, z, w, h, d, isMover?, ... }
    polys: [], // 2D XY extruded polygon prisms: { pts, minX, maxX, minY, maxY, zMin, zMax }
    bodies: [], // Dynamic physics blocks
    buttons: [],
    doors: [],
    boosts: [],
    winds: [],
    rotors: [],
    movers: [],
    elevators: [],
    lasers: [],
    hazards: [],
    portals: [],
    mirrors: [],
    vanishes: [],
    fizzlers: [],
    drips: [],
    gravColumns: [],
    trains: [],
    powerUps: [],
    mobSpawns: [],
    animatedProps: [],
    darkWingLight: null,
    darkWingCover: null,
    powerRestored: name !== 'factory',
    risingFluid: null,
    spawnPos: new THREE.Vector3(raw.spawn.x * SCALE, -raw.spawn.y * SCALE + 1.2, 0),
    exitPos: new THREE.Vector3(raw.exit.x * SCALE, -raw.exit.y * SCALE, 0),
    enterPos: new THREE.Vector3(raw.enter.x * SCALE, -raw.enter.y * SCALE, 0),
    bounds: {
      minX: (raw.bounds?.minX ?? -1200) * SCALE,
      maxX: (raw.bounds?.maxX ?? 2800) * SCALE,
      minY: -(raw.bounds?.maxY ?? 400) * SCALE,
      maxY: -(raw.bounds?.minY ?? -1400) * SCALE,
    },
    fallMode: raw.fallMode || '',
    windFlipped: false,
    updateCallbacks: [],
  };

  // Clamp absurdly huge exit coords (e.g. if a map hid exit)
  if (!Number.isFinite(world.exitPos.x) || Math.abs(world.exitPos.x) > 400) {
    world.exitPos.set(world.bounds.maxX - 3, world.spawnPos.y, 0);
  }
  if (!Number.isFinite(world.exitPos.y) || Math.abs(world.exitPos.y) > 400) {
    world.exitPos.set(world.exitPos.x, world.spawnPos.y, 0);
  }

  // Helper to add a solid 3D box with architectural edge lines
  function addBox(cx, cy, cz, w, h, d, opts = {}) {
    if (w < 0.05 || h < 0.05 || d < 0.05) return null;
    const mat = opts.material || makeSolidMat(w > h * 1.4, w, Math.max(h, d), opts.color);
    const geom = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = opts.castShadow ?? (w < 55 && h < 55);
    mesh.receiveShadow = true;
    if (!opts.noEdges) {
      mesh.add(makeEdgeLines(geom, opts.edgeColor ?? 0x1f252e, opts.edgeOpacity ?? 0.36));
    }
    group.add(mesh);
    const solid = {
      x: cx, y: cy, z: cz, w, h, d,
      vx: 0, vy: 0, vz: 0,
      mesh,
      isStatic: !opts.dynamic,
      isMirror: !!opts.isMirror,
      isVanish: !!opts.isVanish,
      active: true,
      noCollide: !!opts.noCollide,
    };
    if (!opts.noCollide) world.solids.push(solid);
    return solid;
  }

  // Helper: add static rect from n-gon coordinates
  const rectCount = raw.rects.length;
  for (let i = 0; i < rectCount; i++) {
    const r = raw.rects[i];
    if (Math.abs(r.x) > 40000 || Math.abs(r.y) > 40000) continue;
    const w = Math.max(0.2, Math.min(180, r.w * SCALE));
    const h = Math.max(0.2, Math.min(120, r.h * SCALE));
    const cx = (r.x + r.w / 2) * SCALE;
    const cy = -(r.y + r.h / 2) * SCALE;

    // Decide depth: structural floors/walls span full arenaDepth; compact interior blocks get
    // sculpted 3D depth so players can flank around them along Z!
    const isMassiveWall = w > 28 || h > 22;
    const isSmallProp = w < 6 && h < 6;
    const d = isMassiveWall
      ? depth + 2.4
      : (expansion && isSmallProp ? depth * 0.56 : depth * 0.88);

    // Handle rotated rects via prism polygon so collisions match visual angle accurately!
    if (r.angle && Math.abs(r.angle) > 0.03) {
      const ca = Math.cos(-r.angle);
      const sa = Math.sin(-r.angle);
      const hw = w / 2, hh = h / 2;
      const pts = [
        [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh],
      ].map(([px, py]) => [cx + px * ca - py * sa, cy + px * sa + py * ca]);
      addPolyPrism(pts, -d / 2, d / 2);
      continue;
    }

    addBox(cx, cy, 0, w, h, d, {
      color: isSmallProp ? 0xd2d8e2 : null,
      castShadow: !isMassiveWall || h < 20,
    });
  }

  // Extrude 2D n-gon polygon vertices (`mapVertex`) into true 3D sloped prisms with accurate XY collision!
  function addPolyPrism(pts, zMin, zMax, colorOverride = null) {
    if (!pts || pts.length < 3) return;
    // Ensure CCW winding for Three.js Shape
    const ordered = polyArea2D(pts) < 0 ? pts.slice().reverse() : pts.slice();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [px, py] of ordered) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    if (!Number.isFinite(minX) || maxX - minX > 180 || maxY - minY > 140) return;

    const shape = new THREE.Shape();
    shape.moveTo(ordered[0][0], ordered[0][1]);
    for (let i = 1; i < ordered.length; i++) shape.lineTo(ordered[i][0], ordered[i][1]);
    shape.closePath();

    const extrudeDepth = Math.max(0.4, zMax - zMin);
    const geom = new THREE.ExtrudeGeometry(shape, { depth: extrudeDepth, bevelEnabled: false });
    geom.translate(0, 0, zMin);

    // Fix UVs softly so procedural texture looks crisp
    const mat = new THREE.MeshStandardMaterial({
      color: colorOverride || 0xd8dee8,
      map: tileTex(wallBaseTex, 0.25, 0.25),
      roughness: 0.8,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(makeEdgeLines(geom, 0x1e242c, 0.42, 20));
    group.add(mesh);

    world.polys.push({
      pts: ordered,
      minX, maxX, minY, maxY,
      zMin, zMax,
      mesh,
    });
  }

  for (const p of raw.polys) {
    const pts = p.pts.map(([px, py]) => [px * SCALE, -py * SCALE]);
    // Apply angle around centroid if specified
    let finalPts = pts;
    if (p.angle && Math.abs(p.angle) > 0.02) {
      const cx = p.x * SCALE;
      const cy = -p.y * SCALE;
      const ca = Math.cos(-p.angle);
      const sa = Math.sin(-p.angle);
      finalPts = pts.map(([px, py]) => {
        const dx = px - cx, dy = py - cy;
        return [cx + dx * ca - dy * sa, cy + dx * sa + dy * ca];
      });
    }
    const w = (p.maxX - p.minX) * SCALE;
    const h = (p.maxY - p.minY) * SCALE;
    const d = (w > 20 || h > 16) ? depth + 1.8 : depth * 0.72;
    addPolyPrism(finalPts, -d / 2, d / 2);
  }

  // ---- 3D Z-EXPANSION ARCHITECTURE ----
  const spanX = Math.max(24, world.bounds.maxX - world.bounds.minX);
  const centerX = (world.bounds.minX + world.bounds.maxX) / 2;
  const centerY = (world.bounds.minY + world.bounds.maxY) / 2;
  const spanY = Math.max(18, world.bounds.maxY - world.bounds.minY);

  // Invisible Z-axis side safety walls so player & blocks stay in the 3D arena
  const guardMat = new THREE.MeshStandardMaterial({
    color: pal.outdoor ? 0x94a3b8 : 0x5f6875,
    transparent: true,
    opacity: pal.outdoor ? 0.0 : 0.16,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });

  if (pal.outdoor) {
    // Open-air architectural glass guardrail rim at Z edges (visual subtlety)
    const backGuard = { x: centerX, y: centerY, z: -halfZ - 0.5, w: spanX + 90, h: spanY + 90, d: 1, noMesh: true, active: true };
    const frontGuard = { x: centerX, y: centerY, z: halfZ + 0.5, w: spanX + 90, h: spanY + 90, d: 1, noMesh: true, active: true };
    world.solids.push(backGuard, frontGuard);
    buildOutdoorBackdrop(group, pal, centerX, centerY, spanX, halfZ);
  } else {
    // Enclosed brutalist architectural shell along Z with recessed trusses & overhead skylight strips
    const wallW = Math.min(260, spanX + 60);
    const wallH = Math.min(130, spanY + 46);
    const backWall = addBox(centerX, centerY, -halfZ - 1.2, wallW, wallH, 2.2, {
      color: name === 'subway' ? 0x3b424c : 0xc5ccd6,
      edgeOpacity: 0.14,
      castShadow: false,
    });
    if (backWall) backWall.mesh.receiveShadow = true;

    // Front transparent glass cutaway (so 2.5D & 3P camera views look cleanly inside!)
    const frontGuard = { x: centerX, y: centerY, z: halfZ + 0.8, w: wallW, h: wallH, d: 1.4, active: true };
    world.solids.push(frontGuard);

    // Subtle interior glass/steel mullions along the front boundary
    const mullionGeo = new THREE.BoxGeometry(0.35, wallH * 0.7, 0.35);
    const mullionMat = new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.25 });
    const step = 16;
    for (let x = world.bounds.minX - 6; x <= world.bounds.maxX + 6; x += step) {
      const m = new THREE.Mesh(mullionGeo, mullionMat);
      m.position.set(x, centerY, halfZ + 0.2);
      group.add(m);
    }

    // Back wall architectural pilasters & overhead steel ceiling light beams for huge 3D depth perception!
    const pilasterGeo = new THREE.BoxGeometry(1.4, Math.min(60, spanY + 18), 1.8);
    const pilasterMat = new THREE.MeshStandardMaterial({ color: name === 'subway' ? 0x2f353d : 0x9aa4b2, roughness: 0.75 });
    const lightStripGeo = new THREE.BoxGeometry(5.5, 0.25, depth * 0.55);
    const lightStripMat = new THREE.MeshBasicMaterial({ color: name === 'furnace' ? 0xffbb66 : name === 'subway' ? 0xfff0c2 : 0xffffff });
    for (let x = world.bounds.minX + 6; x <= world.bounds.maxX - 4; x += 14) {
      const p = new THREE.Mesh(pilasterGeo, pilasterMat);
      p.position.set(x, centerY, -halfZ - 0.15);
      p.receiveShadow = true;
      group.add(p);

      if (Math.abs(x - centerX) < 90) {
        const l = new THREE.Mesh(lightStripGeo, lightStripMat);
        l.position.set(x, world.bounds.maxY - 0.8, 0);
        group.add(l);
      }
    }
    void guardMat;
  }

  // Flanking 3D Z-catwalks & cross-bridges (true 3D expansion!)
  if (expansion) {
    const catY = world.spawnPos.y + 3.2;
    const catW = Math.min(18, Math.max(8, spanX * 0.26));
    const numCatwalks = Math.min(4, Math.max(1, Math.floor(spanX / 24)));
    for (let i = 0; i < numCatwalks; i++) {
      const frac = (i + 0.5) / numCatwalks;
      const x = world.bounds.minX + frac * spanX;
      const zSide = i % 2 === 0 ? -halfZ + 2.4 : halfZ - 2.4;
      const yOff = (i % 3 === 1 ? 3.4 : 0);
      addBox(x, Math.min(world.bounds.maxY - 5, catY + yOff), zSide, catW, 0.65, 3.6, {
        color: 0xb6beca,
        edgeColor: 0x262d36,
        edgeOpacity: 0.55,
      });
      // Vertical support struts down to floor feel
      const strutH = 12;
      const strutGeo = new THREE.BoxGeometry(0.28, strutH, 0.28);
      const strutMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.45, roughness: 0.5 });
      for (const sx of [-catW * 0.42, catW * 0.42]) {
        const st = new THREE.Mesh(strutGeo, strutMat);
        st.position.set(x + sx, catY + yOff - strutH / 2, zSide);
        group.add(st);
      }
      // Subtle accent rail
      const railGeo = new THREE.BoxGeometry(catW, 0.14, 0.14);
      const railMat = new THREE.MeshStandardMaterial({ color: pal.accent, emissive: pal.accent, emissiveIntensity: 0.35 });
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(x, catY + yOff + 0.85, zSide + (zSide < 0 ? 1.6 : -1.6));
      group.add(rail);
    }
  }

  // ---- DYNAMIC PHYSICS BLOCKS (`spawn.bodyRect`) ----
  function addDynamicBlock(x, y, w, h, d, z = 0) {
    const geom = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe6e8ec,
      map: blockTex,
      roughness: 0.65,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(makeEdgeLines(geom, 0x1a202c, 0.62));
    group.add(mesh);

    const b = {
      x, y, z, w, h, d,
      vx: 0, vy: 0, vz: 0,
      mass: Math.max(0.6, Math.min(18, w * h * d * 0.65)),
      mesh,
      active: true,
      held: false,
      home: new THREE.Vector3(x, y, z),
      spawnTime: 0,
    };
    world.bodies.push(b);
    return b;
  }

  for (let i = 0; i < Math.min(raw.bodies.length, 40); i++) {
    const b = raw.bodies[i];
    if (Math.abs(b.x) > 30000 || Math.abs(b.y) > 30000) continue;
    const w = clampDim(Math.max(0.65, b.w * SCALE), 8);
    const h = clampDim(Math.max(0.65, b.h * SCALE), 8);
    const d = Math.max(1.0, Math.min(4.2, (w + h) * 0.55));
    const cx = (b.x + b.w / 2) * SCALE;
    const cy = -(b.y + b.h / 2) * SCALE;
    // Gently stagger some blocks across Z so arenas have 3D cover & flanking depth!
    const zOffset = expansion ? ((i % 3) - 1) * Math.min(4.5, halfZ * 0.42) : 0;
    addDynamicBlock(cx, cy, w, h, d, zOffset);
  }

  // ---- BUTTONS (`level.button`) ----
  for (let i = 0; i < raw.buttons.length; i++) {
    const bt = raw.buttons[i];
    const w = Math.max(1.6, bt.w * SCALE);
    const cx = (bt.x + bt.w / 2) * SCALE;
    const cy = -bt.y * SCALE + (bt.isInvertedVertical ? -0.25 : 0.25);
    const d = Math.max(2.2, Math.min(5.0, depth * 0.35));

    const baseGeo = new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.55, metalness: 0.4 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(cx, cy - (bt.isInvertedVertical ? -0.15 : 0.15), 0);
    group.add(baseMesh);

    const plateColor = new THREE.Color().setStyle(bt.color && bt.color.includes('hsl') ? bt.color : '#ff6b6b');
    const plateGeo = new THREE.BoxGeometry(w, 0.28, d);
    const plateMat = new THREE.MeshStandardMaterial({
      color: plateColor,
      emissive: plateColor,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.position.set(cx, cy, 0);
    plateMesh.add(makeEdgeLines(plateGeo, 0x1a1f26, 0.5));
    group.add(plateMesh);

    world.buttons.push({
      id: i,
      x: cx, y: cy, z: 0, w, d,
      baseY: cy,
      inverted: !!bt.isInvertedVertical,
      pressed: false,
      wasPressed: false,
      mesh: plateMesh,
      mat: plateMat,
      origColor: plateColor.clone(),
      cooldown: 0,
    });
  }

  // ---- DOORS (`level.door` / `level.doorMap`) ----
  for (let i = 0; i < raw.doors.length; i++) {
    const dr = raw.doors[i];
    const w = Math.max(0.5, dr.w * SCALE);
    const h = Math.max(1.2, dr.h * SCALE);
    const cx = (dr.x + dr.w / 2) * SCALE;
    const cy = -(dr.y + dr.h / 2) * SCALE;
    const d = depth * 0.92;
    const solid = addBox(cx, cy, 0, w, h, d, {
      color: 0x3b4252,
      edgeColor: 0x0ea5e9,
      edgeOpacity: 0.65,
    });
    // Add hazard stripe strip on doors so players recognize movable blast doors immediately
    const stripGeo = new THREE.BoxGeometry(w + 0.08, 0.55, d + 0.08);
    const stripMesh = new THREE.Mesh(stripGeo, new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 }));
    solid.mesh.add(stripMesh);

    world.doors.push({
      solid,
      closedY: cy,
      openY: cy + Math.max(3.5, Math.abs(dr.distance || h * 42) * SCALE),
      progress: 0,
      isOpen: false,
      linkedButton: world.buttons.length ? world.buttons[i % world.buttons.length].id : -1,
    });
  }

  // ---- BOOST PADS (`level.boost`) ----
  for (const bs of raw.boosts) {
    const x = bs.x * SCALE;
    const y = -bs.y * SCALE + 0.2;
    const power = Math.max(15, Math.min(34, Math.sqrt(Math.max(200, bs.launchHeight)) * 0.72));
    const ang = Number.isFinite(bs.angle) ? bs.angle : Math.PI / 2;

    const padGeo = new THREE.BoxGeometry(3.2, 0.35, 3.8);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, y, 0);
    pad.add(makeEdgeLines(padGeo, 0xe0f2fe, 0.8));
    group.add(pad);

    // Floating animated chevron ring
    const ringGeo = new THREE.TorusGeometry(1.15, 0.1, 8, 4);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = Math.PI / 4;
    ring.position.set(x, y + 0.9, 0);
    group.add(ring);

    world.boosts.push({
      x, y, z: 0, r: 2.3,
      vx: Math.cos(ang) * power * 0.55,
      vy: Math.max(13, Math.abs(Math.sin(ang)) * power),
      ring,
      baseY: y,
      cooldown: 0,
    });
  }

  // ---- WIND / HVAC ZONES (`level.wind`) ----
  for (const wd of raw.winds) {
    const w = Math.max(1.5, wd.w * SCALE);
    const h = Math.max(1.5, wd.h * SCALE);
    const cx = (wd.x + wd.w / 2) * SCALE;
    const cy = -(wd.y + wd.h / 2) * SCALE;
    const d = depth * 0.85;

    const windGeo = new THREE.BoxGeometry(w, h, d);
    const windMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(windGeo, windMat);
    mesh.position.set(cx, cy, 0);
    group.add(mesh);

    // Wind streak bars
    const streaks = [];
    const sGeo = new THREE.BoxGeometry(0.18, 2.2, 0.18);
    const sMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55 });
    const numStreaks = Math.min(8, Math.max(3, Math.floor((w + h) / 4)));
    for (let s = 0; s < numStreaks; s++) {
      const sm = new THREE.Mesh(sGeo, sMat);
      sm.position.set(
        cx + (Math.random() - 0.5) * w * 0.8,
        cy + (Math.random() - 0.5) * h * 0.8,
        (Math.random() - 0.5) * d * 0.7
      );
      group.add(sm);
      streaks.push(sm);
    }

    world.winds.push({
      x: cx, y: cy, z: 0, w, h, d,
      vx: (wd.vx || 0) * 1.4,
      vy: -(wd.vy || 0) * 1.4, // flip Y for 3D up!
      isFloat: !!wd.isFloat,
      streaks,
    });
  }

  // ---- ROTORS & SPINNERS (`level.rotor` / `level.spinner`) ----
  const allRotors = [...raw.rotors, ...raw.spinners];
  for (const rt of allRotors) {
    const w = Math.max(1.2, rt.w * SCALE);
    const h = Math.max(0.45, rt.h * SCALE);
    const cx = rt.x * SCALE;
    const cy = -rt.y * SCALE;
    const d = depth * 0.78;
    const geom = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.55 });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(cx, cy, 0);
    mesh.castShadow = true;
    mesh.add(makeEdgeLines(geom, 0xf59e0b, 0.55));
    group.add(mesh);

    // Center hub axle
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, d + 0.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.8, roughness: 0.3 })
    );
    hub.rotation.x = Math.PI / 2;
    mesh.add(hub);

    world.rotors.push({
      x: cx, y: cy, z: 0, w, h, d,
      angle: rt.angle || 0,
      av: (rt.av || 0.025) * 42,
      mesh,
    });
  }

  // ---- MOVERS & SUBWAY TRAINS (`level.mover`) ----
  for (const mv of raw.movers) {
    const w = Math.max(1.8, mv.w * SCALE);
    const h = Math.max(0.55, mv.h * SCALE);
    const cx = (mv.x + mv.w / 2) * SCALE;
    const cy = -(mv.y + mv.h / 2) * SCALE;
    const d = mv.isTransport ? depth * 0.55 : depth * 0.68;

    const solid = addBox(cx, cy, mv.isTransport ? -halfZ * 0.2 : 0, w, h, d, {
      color: mv.isTransport ? 0xf59e0b : 0x64748b,
      edgeColor: 0x0f172a,
      edgeOpacity: 0.65,
      dynamic: true,
    });

    if (mv.isTransport) {
      // Clean minimalist n-gon metro train carriage
      const carGeo = new THREE.BoxGeometry(w, 2.9, d - 0.5);
      const carMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.72, metalness: 0.05 });
      const car = new THREE.Mesh(carGeo, carMat);
      car.position.set(0, 1.75, 0);
      car.castShadow = true;
      car.add(makeEdgeLines(carGeo, 0x2c3036, 0.82));

      // Simple warm window band
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.84, 0.78, d - 0.42),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
      );
      win.position.set(0, 0.35, 0);
      car.add(win);

      // Minimal dark wheel discs
      const wheelMat = new THREE.MeshBasicMaterial({ color: 0x2c3036 });
      for (const bx of [-w * 0.32, w * 0.32]) {
        for (const bz of [-d * 0.3, d * 0.3]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 12), wheelMat);
          wh.rotation.x = Math.PI / 2;
          wh.position.set(bx, -0.4, bz);
          solid.mesh.add(wh);
        }
      }

      solid.mesh.add(car);
      world.trains.push(solid);
    }

    const travel = mv.isTransport ? 36 : Math.max(6, Math.min(18, Math.abs(mv.vx || 6) * 1.4));
    const speed = mv.isTransport ? Math.abs(mv.vx || 16) * 0.72 : Math.max(2.5, Math.abs(mv.vx || 5) * 0.68);
    world.movers.push({
      solid,
      baseX: cx,
      travel,
      speed,
      dir: (mv.vx || 1) >= 0 ? 1 : -1,
      phase: Math.random() * Math.PI * 2,
      isTrain: !!mv.isTransport,
    });
  }

  // ---- ELEVATORS (`level.elevator`) ----
  for (const el of raw.elevators) {
    const w = Math.max(2.0, el.w * SCALE);
    const h = Math.max(0.55, el.h * SCALE);
    const cx = (el.x + el.w / 2) * SCALE;
    const cy = -(el.y + el.h / 2) * SCALE;
    const d = depth * 0.72;
    const travelH = Math.max(5, Math.min(26, Math.abs(el.maxHeight || 400) * SCALE));

    // Vertical steel rail track behind elevator
    const trackGeo = new THREE.BoxGeometry(0.45, travelH + 3, 0.45);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(cx, cy + travelH / 2, -d / 2 - 0.35);
    group.add(track);

    const solid = addBox(cx, cy, 0, w, h, d, {
      color: 0x94a3b8,
      edgeColor: 0x0ea5e9,
      edgeOpacity: 0.7,
      dynamic: true,
    });

    world.elevators.push({
      solid,
      minY: el.isAtTop ? cy - travelH : cy,
      maxY: el.isAtTop ? cy : cy + travelH,
      phase: el.isAtTop ? Math.PI : 0,
      speed: 0.75,
    });
  }

  // ---- MIRRORS (`level.mirror`) ----
  for (const mr of raw.mirrors) {
    const w = Math.max(0.35, mr.w * SCALE);
    const h = Math.max(1.2, mr.h * SCALE);
    const cx = (mr.x + mr.w / 2) * SCALE;
    const cy = -(mr.y + mr.h / 2) * SCALE;
    const d = depth * 0.72;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd9f9ff,
      emissive: 0x0891b2,
      emissiveIntensity: 0.22,
      metalness: 0.92,
      roughness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    const solid = addBox(cx, cy, 0, w, h, d, {
      material: mat,
      edgeColor: 0x67e8f9,
      edgeOpacity: 0.9,
      isMirror: true,
    });
    world.mirrors.push({
      solid,
      x: cx, y: cy, w, h, d,
      normal: new THREE.Vector3(w < h ? 1 : 0, w >= h ? 1 : 0, 0),
    });
  }

  // ---- LASERS (`level.laser`) ----
  for (const ls of raw.lasers) {
    const p1 = new THREE.Vector3(ls.x1 * SCALE, -ls.y1 * SCALE, 0);
    const p2 = new THREE.Vector3(ls.x2 * SCALE, -ls.y2 * SCALE, 0);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.4) continue;
    const color = new THREE.Color(ls.color || '#ff2244');
    const beamGeo = new THREE.CylinderGeometry(0.11, 0.11, len, 8);
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(beamGeo, beamMat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    group.add(mesh);

    // Outer glow sheath
    const haloGeo = new THREE.CylinderGeometry(0.28, 0.28, len, 8);
    const haloMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false });
    mesh.add(new THREE.Mesh(haloGeo, haloMat));

    // Emitter cap
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: color, emissiveIntensity: 0.5 })
    );
    cap.position.copy(p1);
    group.add(cap);

    world.lasers.push({ p1, p2, mesh, damage: Math.max(0.18, (ls.damage || 0.12) * 1.4), isOn: true });
  }

  // ---- HAZARDS / ACID / LAVA (`level.hazard`) ----
  for (const hz of raw.hazards) {
    const w = Math.max(1.2, hz.w * SCALE);
    const h = Math.max(0.8, hz.h * SCALE);
    const cx = (hz.x + hz.w / 2) * SCALE;
    const cy = -(hz.y + hz.h / 2) * SCALE;
    const d = depth * 0.95;

    const hzTex = tileTex(fluidTex, w / 4, d / 4);
    const isHeat = meta.biome === 'furnace';
    const mat = new THREE.MeshStandardMaterial({
      color: isHeat ? 0xff5a1f : 0x14b8a6,
      emissive: isHeat ? 0xea580c : 0x0d9488,
      emissiveIntensity: isHeat ? 0.85 : 0.45,
      map: hzTex,
      transparent: true,
      opacity: isHeat ? 0.86 : 0.72,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(cx, cy, 0);
    group.add(mesh);

    world.hazards.push({
      x: cx, y: cy, z: 0, w, h, d,
      baseY: cy, baseH: h,
      mesh, mat, tex: hzTex,
      damage: 0.32,
      isCycle: meta.quirk === 'heat-cycle',
      cyclePhase: Math.random() * Math.PI * 2,
      isOn: true,
    });
  }

  // ---- PORTALS (`level.portal`) ----
  for (let i = 0; i < raw.portals.length; i++) {
    const pt = raw.portals[i];
    const posA = new THREE.Vector3(pt.ax * SCALE, -pt.ay * SCALE, 0);
    const posB = new THREE.Vector3(pt.bx * SCALE, -pt.by * SCALE, 0);
    const colors = [0x0ea5e9, 0xf97316];

    const makeRing = (pos, colorHex) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.2, 12, 32),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(1.6, 28),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
      );
      g.add(ring, inner);
      g.position.copy(pos);
      g.rotation.y = Math.PI / 2;
      group.add(g);
      return g;
    };

    const meshA = makeRing(posA, colors[0]);
    const meshB = makeRing(posB, colors[1]);
    world.portals.push({ a: posA, b: posB, meshA, meshB, r: 2.0 });
  }

  // ---- VANISH PLATFORMS (`level.vanish`) ----
  for (const vn of raw.vanishes) {
    const w = Math.max(1.2, vn.w * SCALE);
    const h = Math.max(0.45, vn.h * SCALE);
    const cx = (vn.x + vn.w / 2) * SCALE;
    const cy = -(vn.y + vn.h / 2) * SCALE;
    const d = depth * 0.65;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.88,
      roughness: 0.15,
    });
    const solid = addBox(cx, cy, 0, w, h, d, {
      material: mat,
      edgeColor: 0x0284c7,
      edgeOpacity: 0.75,
      isVanish: true,
    });
    world.vanishes.push({
      solid,
      mat,
      state: 'solid', // solid | fading | gone
      timer: 0,
    });
  }

  // ---- FIZZLERS (`level.fizzler`) ----
  for (const fz of raw.fizzlers) {
    const p1 = new THREE.Vector3(fz.x1 * SCALE, -fz.y1 * SCALE, 0);
    const p2 = new THREE.Vector3(fz.x2 * SCALE, -fz.y2 * SCALE, 0);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.4) continue;
    const mid = p1.clone().addScaledVector(dir, 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(len, depth * 0.85);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    const ang = Math.atan2(dir.y, dir.x);
    mesh.rotation.z = ang;
    mesh.rotation.x = Math.PI / 2;
    group.add(mesh);

    world.fizzlers.push({
      p1, p2, mid, len, mesh, mat,
      r: Math.max(0.8, (fz.width || 25) * SCALE),
    });
  }

  // ---- DRIPS (`level.drip`) ----
  for (const drp of raw.drips) {
    const x = drp.x * SCALE;
    const yMax = -drp.yMin * SCALE;
    const yMin = -drp.yMax * SCALE;
    const drop = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.85 })
    );
    drop.position.set(x, yMax, (Math.random() - 0.5) * 4);
    group.add(drop);
    world.drips.push({
      x, yMax, yMin,
      y: yMax,
      vy: 0,
      mesh: drop,
      delay: Math.random() * 2.5,
      period: Math.max(1.2, (drp.period || 100) / 60),
    });
  }

  // ---- SIGNATURE PER-MAP 3D QUIRKS ----
  applyMapQuirks(name, world, group, pal);

  // ---- ENTRANCE & EXIT PORTALS ----
  buildEnterPortal(group, world.enterPos);
  world.exitVisual = buildExitPortal(group, world.exitPos);

  // ---- MOB SPAWNS & POWERUPS ----
  for (const ms of raw.mobSpawns) {
    if (Math.abs(ms.x) > 30000 || Math.abs(ms.y) > 30000) continue;
    world.mobSpawns.push({
      pos: new THREE.Vector3(ms.x * SCALE, -ms.y * SCALE + 0.8, ((world.mobSpawns.length % 3) - 1) * Math.min(4.2, halfZ * 0.45)),
      kind: ms.kind,
    });
  }
  // Ensure every non-initial map has exciting geometric mobs to fight
  if (world.mobSpawns.length === 0 && name !== 'initial') {
    const count = name === 'final' ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const f = (i + 1) / (count + 1);
      world.mobSpawns.push({
        pos: new THREE.Vector3(
          THREE.MathUtils.lerp(world.spawnPos.x, world.exitPos.x, f),
          Math.max(world.spawnPos.y, world.exitPos.y) + 2.5,
          ((i % 3) - 1) * 3.5
        ),
        kind: i === count - 1 ? 'elite' : 'mob',
      });
    }
  }

  // Heal / ammo pickup nodes placed naturally across arena
  const pickupCount = name === 'initial' ? 2 : 4;
  for (let i = 0; i < pickupCount; i++) {
    const f = (i + 0.6) / (pickupCount + 0.4);
    const px = THREE.MathUtils.lerp(world.spawnPos.x, world.exitPos.x, f);
    const py = THREE.MathUtils.lerp(world.spawnPos.y, world.exitPos.y, f) + 1.1;
    const pz = ((i % 2) * 2 - 1) * Math.min(3.0, halfZ * 0.32);
    const type = i % 2 === 0 ? 'heal' : 'ammo';
    const mesh = buildPickupMesh(type);
    mesh.position.set(px, py, pz);
    group.add(mesh);
    world.powerUps.push({ pos: mesh.position, type, mesh, collected: false, baseY: py });
  }

  return world;
}

function buildOutdoorBackdrop(group, pal, centerX, centerY, spanX, halfZ) {
  if (pal.isSpace) {
    // Deep orbital starfield dome + glowing curved Earth horizon beneath!
    const starCount = 900;
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 130 + Math.random() * 60;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = centerX + r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = centerY + r * Math.cos(ph);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe2f1ff, size: 0.75 }));
    group.add(stars);

    // Earth curve far below
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(140, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.6 })
    );
    earth.position.set(centerX, centerY - 175, -35);
    group.add(earth);
    return;
  }

  // Parallax distant brutalist city skyline towers
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x9aaec4, roughness: 0.88, metalness: 0.05 });
  const farMat = new THREE.MeshStandardMaterial({ color: 0xb5c7db, roughness: 0.92 });
  for (let i = -8; i <= 14; i++) {
    const h = 28 + Math.abs(Math.sin(i * 1.7)) * 55;
    const w = 8 + Math.abs(Math.cos(i * 2.3)) * 10;
    const d = 8 + Math.abs(Math.sin(i * 3.1)) * 9;
    const zBack = -halfZ - 18 - (Math.abs(i) % 3) * 14;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 2 === 0 ? towerMat : farMat);
    mesh.position.set(centerX + i * 16 - spanX * 0.2, centerY - 38 + h / 2, zBack);
    group.add(mesh);
  }
}

function buildEnterPortal(group, pos) {
  const frame = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.72 });
  const pillarGeo = new THREE.BoxGeometry(0.36, 4.0, 0.36);
  const left = new THREE.Mesh(pillarGeo, mat); left.position.set(0, 1.5, -1.7);
  const right = new THREE.Mesh(pillarGeo, mat); right.position.set(0, 1.5, 1.7);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 3.76), mat); top.position.set(0, 3.5, 0);
  frame.add(left, right, top);
  frame.position.copy(pos);
  group.add(frame);
}

function buildExitPortal(group, pos) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.14, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x2e3136 })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x10b981 })
  );
  const field = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 28),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  g.add(outer, ring, field);
  g.position.set(pos.x, pos.y + 1.65, pos.z);
  g.rotation.y = Math.PI / 2;
  group.add(g);

  const beacon = new THREE.PointLight(0x10b981, 16, 22);
  beacon.position.set(pos.x, pos.y + 2.2, pos.z);
  group.add(beacon);

  return { group: g, ring, field, beacon };
}

function buildPickupMesh(type) {
  const isHeal = type === 'heal';
  const g = new THREE.Group();
  const color = isHeal ? 0x10b981 : 0x0ea5e9;
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.05,
  });
  const core = new THREE.Mesh(
    isHeal ? new THREE.OctahedronGeometry(0.42, 0) : new THREE.BoxGeometry(0.54, 0.54, 0.54),
    mat
  );
  core.add(makeEdgeLines(core.geometry, 0x22252a, 0.8));
  g.add(core);
  return g;
}

function applyMapQuirks(name, world, group, pal) {
  if (name === 'initial') {
    // Iconic n-gon hanging power conduits descending to the spawn point!
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const x = -2.2 + i * 0.55;
      const z = -1.6 + (i % 3) * 1.4;
      const h = 15 + (i % 2) * 3;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 6), cableMat);
      tube.position.set(world.spawnPos.x + x, world.spawnPos.y + h / 2 - 1.2, z);
      group.add(tube);
    }
    // Glowing overhead power-up drop tube at x = 2095*SCALE
    const tubeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.7, 26, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    tubeMesh.position.set(2095 * SCALE, 12, 0);
    group.add(tubeMesh);
  }

  if (name === 'gravitron') {
    // Three signature shimmering vertical gravity-reversal columns from n-gon!
    const colXs = [-3288, 212, 3780];
    for (const gx of colXs) {
      const x = gx * SCALE;
      const w = 425 * SCALE;
      const h = 44;
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, world.depth * 0.9), mat);
      mesh.position.set(x, 0, 0);
      group.add(mesh);
      world.gravColumns.push({ x, w, h, mesh, mat });
    }
  }

  if (name === 'reactor') {
    // Pulsing cyan fusion reactor core with orbiting containment rings!
    const corePos = new THREE.Vector3((world.bounds.minX + world.bounds.maxX) * 0.5, (world.bounds.minY + world.bounds.maxY) * 0.5 + 3, -world.halfZ * 0.45);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.2, 2),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.4, roughness: 0.15 })
    );
    core.position.copy(corePos);
    group.add(core);

    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.4 + i * 1.15, 0.22, 10, 48),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.2 })
      );
      ring.position.copy(corePos);
      ring.rotation.x = i * 0.9;
      group.add(ring);
      rings.push(ring);
    }
    const coreLight = new THREE.PointLight(0x22d3ee, 45, 55);
    coreLight.position.copy(corePos);
    group.add(coreLight);

    if (world.doors.length > 0) {
      // Original n-gon opens reactor entrance blast door immediately while button unlocks exit door
      world.doors[0].linkedButton = -1;
      world.doors[0].alwaysOpen = true;
      world.doors[0].progress = 1;
      world.doors[0].isOpen = true;
      world.doors[0].solid.y = world.doors[0].openY;
      world.doors[0].solid.mesh.position.y = world.doors[0].openY;
    }

    world.updateCallbacks.push((dt, t) => {
      core.rotation.y += dt * 0.8;
      core.scale.setScalar(1 + Math.sin(t * 3.5) * 0.08);
      rings[0].rotation.y += dt * 0.9;
      rings[1].rotation.x += dt * 0.65;
      rings[2].rotation.z -= dt * 1.1;
      coreLight.intensity = 38 + Math.sin(t * 4) * 10;
    });
  }

  if (name === 'factory') {
    // Dim eastern wing until player steps on a factory button
    const light = new THREE.PointLight(0xffedd5, 0, 75);
    light.position.set(115, 22, 0);
    group.add(light);
    world.darkWingLight = light;

    const shadeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.42, depthWrite: false });
    const shade = new THREE.Mesh(new THREE.BoxGeometry(90, 42, world.depth), shadeMat);
    shade.position.set(130, 14, 0);
    group.add(shade);
    world.darkWingCover = shade;
  }

  if (name === 'reservoir' || name === 'final') {
    // Signature rising translucent cyan-teal fluid/slime plane!
    const fluidW = Math.max(80, world.bounds.maxX - world.bounds.minX + 60);
    const fluidGeo = new THREE.BoxGeometry(fluidW, 14, world.depth + 2);
    const fluidMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.56,
      roughness: 0.15,
    });
    const baseY = world.bounds.minY - 4;
    const mesh = new THREE.Mesh(fluidGeo, fluidMat);
    mesh.position.set((world.bounds.minX + world.bounds.maxX) * 0.5, baseY, 0);
    group.add(mesh);
    world.risingFluid = {
      mesh,
      baseY,
      maxY: baseY + (name === 'final' ? 8.5 : 7.0),
      speed: name === 'final' ? 0.18 : 0.12,
      surfaceY: baseY + 7,
    };
  }

  if (name === 'subway') {
    // Moody yellow-amber underground station pendant lights + dual steel rail tracks!
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.28 });
    for (const rz of [-4.5, -2.5, 2.5, 4.5]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(280, 0.18, 0.22), railMat);
      rail.position.set(0, -6.1, rz);
      group.add(rail);
    }
    for (let lx = -110; lx <= 110; lx += 28) {
      const lamp = new THREE.PointLight(0xffe7a8, 18, 32);
      lamp.position.set(lx, 11, 0);
      group.add(lamp);
    }
  }

  if (name === 'interferometer') {
    // Signature glowing interference wave rings along the back optical wall!
    const waveRings = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(3 + i * 2.4, 0.08, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.32 })
      );
      r.position.set((world.bounds.minX + world.bounds.maxX) * 0.5, world.spawnPos.y + 6, -world.halfZ + 0.6);
      group.add(r);
      waveRings.push(r);
    }
    world.updateCallbacks.push((_dt, t) => {
      waveRings.forEach((r, i) => {
        r.scale.setScalar(1 + Math.sin(t * 2 + i * 0.8) * 0.12);
      });
    });
  }
  void pal;
}
