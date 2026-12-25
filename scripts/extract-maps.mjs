import fs from 'fs';
import vm from 'vm';
import path from 'path';

const NGON_LEVEL_PATH = '/home/antigravity/n-gon/js/level.js';
const OUT_PATH = '/home/antigravity/ngon-3d/src/data/extracted-maps.json';

const source = fs.readFileSync(NGON_LEVEL_PATH, 'utf8');

// Extract the `maps: { ... }` object block cleanly by brace matching starting from `maps: {`
const mapsStart = source.indexOf('    maps: {');
if (mapsStart < 0) throw new Error('Could not find maps: { in level.js');
let depth = 0;
let startBrace = source.indexOf('{', mapsStart);
let endBrace = -1;
let inStr = null;
let inLineComment = false;
let inBlockComment = false;
for (let i = startBrace; i < source.length; i++) {
  const ch = source[i];
  const next = source[i + 1];
  if (inLineComment) {
    if (ch === '\n') inLineComment = false;
    continue;
  }
  if (inBlockComment) {
    if (ch === '*' && next === '/') { inBlockComment = false; i++; }
    continue;
  }
  if (inStr) {
    if (ch === '\\') { i++; continue; }
    if (ch === inStr) inStr = null;
    continue;
  }
  if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
  if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
  if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
  if (ch === '{') depth++;
  else if (ch === '}') {
    depth--;
    if (depth === 0) { endBrace = i; break; }
  }
}
if (endBrace < 0) throw new Error('Could not find closing brace for maps: {');

const mapsObjSrc = source.slice(startBrace, endBrace + 1);

const CANONICAL_MAPS = [
  // Unique / Story progression
  'initial', 'reservoir', 'factory', 'interferometer', 'reactor', 'subway', 'final',
  // Core playable pool
  'labs', 'rooftops', 'skyscrapers', 'warehouse', 'highrise', 'office',
  'aerie', 'satellite', 'sewers', 'testChamber', 'pavilion', 'lock',
  'towers', 'flocculation', 'gravitron', 'substructure', 'corridor',
  'furnace', 'superstructure', 'HVAC', 'chute', 'refinery', 'vault',
];

function parsePath(pathStr) {
  const nums = String(pathStr || '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  if (!nums || nums.length < 6) return [];
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push([Number(nums[i]), Number(nums[i + 1])]);
  }
  return pts;
}

function centerPolygon(pts, targetX, targetY) {
  if (!pts.length) return [];
  // Compute signed area centroid (Matter.js Bodies.fromVertices centers on centroid)
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(area) > 1e-4) {
    area *= 0.5;
    cx /= (6 * area);
    cy /= (6 * area);
  } else {
    cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  }
  return pts.map(([x, y]) => [round(targetX + (x - cx)), round(targetY + (y - cy))]);
}

function round(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function makeSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function extractMap(name) {
  const rec = {
    name,
    rects: [],
    polys: [],
    bodies: [],
    buttons: [],
    doors: [],
    boosts: [],
    winds: [],
    rotors: [],
    spinners: [],
    movers: [],
    elevators: [],
    lasers: [],
    hazards: [],
    portals: [],
    mirrors: [],
    vanishes: [],
    fizzlers: [],
    drips: [],
    mobSpawns: [],
    powerUps: [],
    spawn: { x: 0, y: -100 },
    enter: { x: 0, y: -100 },
    exit: { x: 1000, y: -100 },
    fallMode: '',
    gravityScale: 1,
    hasCustomFlipped: false,
    bgColor: '#e1e1e1',
    defaultZoom: 1400,
    isLineOfSight: false,
    notes: [],
  };

  const rand = makeSeededRandom(name.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const mapArr = [];
  const bodyArr = [];
  const consArr = [];
  const consBBArr = [];
  const compArr = [];
  const mobArr = [];
  const powerUpArr = [];

  const makeBody = (x, y, w, h, props = {}) => {
    const b = {
      position: { x, y },
      positionPrev: { x, y },
      velocity: { x: 0, y: 0 },
      bounds: { min: { x: x - w / 2, y: y - h / 2 }, max: { x: x + w / 2, y: y + h / 2 } },
      width: w,
      height: h,
      angle: props?.angle || 0,
      friction: props?.friction ?? 0.1,
      frictionAir: props?.frictionAir ?? 0.01,
      frictionStatic: props?.frictionStatic ?? 0.5,
      restitution: props?.restitution ?? 0,
      isStatic: !!props?.isStatic,
      collisionFilter: { category: 1, mask: 0xffff, group: 0 },
      render: { fillStyle: '#ccc' },
      mass: Math.max(0.1, w * h * 0.001),
      density: props?.density ?? 0.001,
      label: '',
      vertices: [
        { x: x - w / 2, y: y - h / 2 },
        { x: x + w / 2, y: y - h / 2 },
        { x: x + w / 2, y: y + h / 2 },
        { x: x - w / 2, y: y + h / 2 },
      ],
    };
    return b;
  };

  const noop = () => {};
  const ctxProxy = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop: noop });
      }
      if (prop === 'measureText') return () => ({ width: 0 });
      return noop;
    },
    set: () => true,
  });

  const dummyObj = (extra = {}) => new Proxy({
    position: { x: 0, y: 0 },
    positionPrev: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    bounds: { min: { x: 0, y: 0 }, max: { x: 100, y: 100 } },
    min: { x: 0, y: 0 },
    max: { x: 0, y: 0 },
    width: 100,
    height: 100,
    maxHeight: 100,
    angle: 0,
    isUp: false,
    isOn: true,
    isMoving: false,
    waitForRelease: false,
    collisionFilter: { category: 1, mask: 0xffff, group: 0 },
    query: noop,
    move: noop,
    moveOnTouch: noop,
    rotate: noop,
    push: noop,
    draw: noop,
    do: noop,
    open: noop,
    close: noop,
    set: noop,
    snapBlock: noop,
    reset: noop,
    levelRise: noop,
    ...extra,
  }, {
    get: (t, p) => (p in t ? t[p] : noop),
    set: (t, p, v) => { t[p] = v; return true; },
  });

  const spawn = {
    mapRect(x, y, width, height, properties = {}) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) return;
      const entry = {
        x: round(x), y: round(y), w: round(width), h: round(height),
        angle: round(properties?.angle || 0),
        friction: properties?.friction,
        restitution: properties?.restitution,
      };
      rec.rects.push(entry);
      const b = makeBody(x + width / 2, y + height / 2, width, height, { ...properties, isStatic: true });
      b.__rec = entry;
      mapArr.push(b);
      return b;
    },
    mapVertex(x, y, vector, properties = {}) {
      const raw = parsePath(vector);
      if (raw.length < 3) return;
      const pts = centerPolygon(raw, x, y);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [px, py] of pts) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      const entry = {
        x: round(x), y: round(y),
        pts,
        minX: round(minX), minY: round(minY), maxX: round(maxX), maxY: round(maxY),
        angle: round(properties?.angle || 0),
      };
      rec.polys.push(entry);
      const b = makeBody((minX + maxX) / 2, (minY + maxY) / 2, maxX - minX, maxY - minY, { ...properties, isStatic: true });
      b.__rec = entry;
      mapArr.push(b);
      return b;
    },
    bodyRect(x, y, width, height, chance = 1, properties = {}) {
      if (rand() < chance) {
        const entry = { x: round(x), y: round(y), w: round(width), h: round(height), shape: 'rect' };
        rec.bodies.push(entry);
        const b = makeBody(x + width / 2, y + height / 2, width, height, properties);
        b.__rec = entry;
        bodyArr.push(b);
        return b;
      }
      return makeBody(x, y, width, height, properties);
    },
    bodyRectCorner(x, y, w = 800, h = 400, c = 25) {
      const entry = { x: round(x - w / 2), y: round(y - h / 2), w: round(w), h: round(h), shape: 'rect', bevel: round(c) };
      rec.bodies.push(entry);
      const b = makeBody(x, y, w, h, {});
      bodyArr.push(b);
      return b;
    },
    bodyVertex(x, y, vector, properties = {}) {
      const raw = parsePath(vector);
      if (raw.length < 3) return;
      const pts = centerPolygon(raw, x, y);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [px, py] of pts) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      const entry = { x: round(minX), y: round(minY), w: round(maxX - minX), h: round(maxY - minY), shape: 'poly', pts };
      rec.bodies.push(entry);
      const b = makeBody((minX + maxX) / 2, (minY + maxY) / 2, maxX - minX, maxY - minY, properties);
      bodyArr.push(b);
      return b;
    },
    debris(x, y, width, num = 4) {
      for (let i = 0; i < Math.min(num, 6); i++) {
        const s = 22 + rand() * 28;
        rec.bodies.push({ x: round(x + (rand() - 0.5) * width), y: round(y - s), w: round(s), h: round(s * (0.7 + rand() * 0.5)), shape: 'debris' });
      }
    },
    randomMobPositions: [],
    pickList: ['starter', 'shooter'],
    secondaryBossChance: noop,
    randomLevelBoss: noop,
    randomGroup: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.mobSpawns.push({ x: round(x), y: round(y), kind: 'group' }); },
    randomMob: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.mobSpawns.push({ x: round(x), y: round(y), kind: 'mob' }); },
    randomMobFromArray: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.mobSpawns.push({ x: round(x), y: round(y), kind: 'mob' }); },
    randomHigherTierMob: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.mobSpawns.push({ x: round(x), y: round(y), kind: 'elite' }); },
    nodeGroup: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.mobSpawns.push({ x: round(x), y: round(y), kind: 'group' }); },
  };
  const spawnProxy = new Proxy(spawn, {
    get(t, p) {
      if (p in t) return t[p];
      return (x, y) => {
        if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
          rec.mobSpawns.push({ x: round(x), y: round(y), kind: String(p) });
        }
        return dummyObj();
      };
    },
  });

  const levelObj = {
    fallMode: '',
    defaultZoom: 1400,
    onLevel: 0,
    levelsCleared: 2,
    levels: [name],
    isFlipped: false,
    isFlipping: false,
    keyColors: ['#f44', '#4af', '#4d8', '#fa0'],
    enter: { x: 0, y: -100, draw: noop, drawAndCheck: noop },
    exit: { x: 1000, y: -100, bottomOffset: 0, draw: noop, drawAndCheck: noop },
    setPosToSpawn(x, y) {
      rec.spawn = { x: round(x), y: round(y) };
      rec.enter = { x: round(x), y: round(y) };
    },
    flipHorizontal: noop,
    flipVertical: noop,
    announceText: noop,
    announceMobTypes: noop,
    inGameText: noop,
    initialPowerUps: noop,
    fallModeBounds: noop,
    custom: noop,
    customTopLayer: noop,
    button(x, y, width = 126, isSpawnBase = true, isInvertedVertical = false, color = 'hsl(0, 100%, 70%)') {
      const entry = { x: round(x), y: round(y), w: round(width), isInvertedVertical: !!isInvertedVertical, color: String(color) };
      rec.buttons.push(entry);
      return dummyObj({ min: { x, y }, max: { x: x + width, y: y + 20 }, width });
    },
    door(x, y, width, height, distance = 200, speed = 1) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), distance: round(distance), speed: round(speed) };
      rec.doors.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, min: { x, y }, max: { x: x + width, y: y + height }, width, height });
    },
    doorMap(x, y, width, height, distance = 200, speed = 20) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), distance: round(distance), speed: round(speed), isMap: true };
      rec.doors.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height });
    },
    boost(x, y, launchHeight = 1000, angle = Math.PI / 2) {
      const entry = { x: round(x), y: round(y), launchHeight: round(launchHeight), angle: round(angle) };
      rec.boosts.push(entry);
      return dummyObj({ position: { x, y } });
    },
    wind(x, y, width, height, velocity = { x: 10, y: 0 }, isFloat = false) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), vx: round(velocity?.x || 0), vy: round(velocity?.y || 0), isFloat: !!isFloat };
      rec.winds.push(entry);
      return dummyObj({ x, y, width, height, velocity });
    },
    rotor(x, y, width, height, density = 0.001, angle = 0, frictionAir = 0.001, angularVelocity = 0, rotationForce = 0.0005) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), angle: round(angle), av: round(angularVelocity || rotationForce * 120 || 0.02) };
      rec.rotors.push(entry);
      return dummyObj({ position: { x, y }, width, height });
    },
    spinner(x, y, width, height, density = 0.001, angle = 0, frictionAir = 0.001, angularVelocity = 0) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), angle: round(angle), av: round(angularVelocity || 0.03) };
      rec.spinners.push(entry);
      return dummyObj({ position: { x, y }, width, height });
    },
    mover(x, y, width, height, vxGoal = -6, force = -0.0005) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), vx: round(vxGoal), force: round(force) };
      rec.movers.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height });
    },
    elevator(x, y, width, height, maxHeight = 400, force = 0.003, friction = {}, isAtTop = false) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), maxHeight: round(maxHeight), isAtTop: !!isAtTop };
      rec.elevators.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height, maxHeight });
    },
    laser(p1, p2, damage = 0.12, color = '#f00') {
      if (!p1 || !p2) return dummyObj();
      const entry = { x1: round(p1.x), y1: round(p1.y), x2: round(p2.x), y2: round(p2.y), damage: round(damage), color: String(color) };
      rec.lasers.push(entry);
      return dummyObj({ position: { ...p1 }, look: { ...p2 }, color, isOn: true });
    },
    hazard(x, y, width, height, damage = 0.0025) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), damage: round(damage) };
      rec.hazards.push(entry);
      return dummyObj({ min: { x, y }, max: { x: x + width, y: y + height }, width, height, maxHeight: height, isOn: true });
    },
    portal(centerA, angleA = 0, centerB, angleB = 0, exitA, exitB) {
      if (!centerA || !centerB) return dummyObj();
      const entry = {
        ax: round(centerA.x), ay: round(centerA.y), angleA: round(angleA),
        bx: round(centerB.x), by: round(centerB.y), angleB: round(angleB),
      };
      rec.portals.push(entry);
      return dummyObj();
    },
    portalExit: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.exit = { x: round(x), y: round(y) }; return dummyObj(); },
    mirror(x, y, width, height, direction = 'right', opacity = 1, tintOpacity = 0, tintColor = '#040') {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), direction: String(direction), tintColor: String(tintColor) };
      rec.mirrors.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height });
    },
    vanish(x, y, width, height, isVertical = false) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), isVertical: !!isVertical };
      rec.vanishes.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height });
    },
    fizzler(p1, p2, width = 25) {
      if (!p1 || !p2) return dummyObj();
      const entry = { x1: round(p1.x), y1: round(p1.y), x2: round(p2.x), y2: round(p2.y), width: round(width) };
      rec.fizzlers.push(entry);
      return dummyObj({ position: { ...p1 }, look: { ...p2 }, width, isOn: true });
    },
    drip(x, yMin, yMax, period = 100, color = 'hsla(160, 100%, 35%, 0.5)') {
      const entry = { x: round(x), yMin: round(yMin), yMax: round(yMax), period: round(period), color: String(color) };
      rec.drips.push(entry);
      return dummyObj({ x, y: yMin, period });
    },
    transport(x, y, width, height, vx = 20) {
      const entry = { x: round(x), y: round(y), w: round(width), h: round(height), vx: round(vx), isTransport: true };
      rec.movers.push(entry);
      return dummyObj({ position: { x: x + width / 2, y: y + height / 2 }, width, height, isMoving: false, stops: { left: x, right: x + 2000 } });
    },
    slime: () => dummyObj(),
    surfacePortals: [],
    constraint: [],
  };
  const levelProxy = new Proxy(levelObj, {
    get: (t, p) => (p in t ? t[p] : () => dummyObj()),
    set: (t, p, v) => { t[p] = v; return true; },
  });

  const Matter = {
    Body: {
      rotate(b, angle) {
        if (b && b.__rec) b.__rec.angle = round((b.__rec.angle || 0) + angle);
        if (b) b.angle = (b.angle || 0) + angle;
      },
      setAngle(b, angle) {
        if (b && b.__rec) b.__rec.angle = round(angle);
        if (b) b.angle = angle;
      },
      setPosition(b, pos) {
        if (b && pos) b.position = { ...pos };
      },
      translate(b, v) {
        if (b && v && b.__rec) {
          b.__rec.x = round(b.__rec.x + v.x);
          b.__rec.y = round(b.__rec.y + v.y);
          if (b.__rec.pts) b.__rec.pts = b.__rec.pts.map(([px, py]) => [round(px + v.x), round(py + v.y)]);
        }
      },
      scale: noop,
      setVelocity: noop,
      setStatic: noop,
      setDensity: noop,
      setInertia: noop,
      setMass: noop,
      setAngularVelocity: noop,
      setCentre: noop,
      applyForce: noop,
      update: noop,
    },
    Bodies: {
      rectangle: (x, y, w, h, p) => makeBody(x, y, w, h, p),
      circle: (x, y, r, p) => makeBody(x, y, r * 2, r * 2, p),
      polygon: (x, y, sides, r, p) => makeBody(x, y, r * 2, r * 2, p),
      fromVertices: (x, y, verts, p) => makeBody(x, y, 50, 50, p),
    },
    Vertices: {
      fromPath: (str) => parsePath(str).map(([x, y]) => ({ x, y })),
      scale: (v) => v,
      rotate: (v) => v,
    },
    Constraint: {
      create: (o) => o || {},
    },
    Composite: {
      add: noop,
      remove: noop,
    },
    Vector: {
      sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
      add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
      mult: (a, s) => ({ x: a.x * s, y: a.y * s }),
      normalise: (a) => {
        const l = Math.hypot(a.x, a.y) || 1;
        return { x: a.x / l, y: a.y / l };
      },
      magnitude: (a) => Math.hypot(a.x, a.y),
      dot: (a, b) => a.x * b.x + a.y * b.y,
      perp: (a) => ({ x: -a.y, y: a.x }),
    },
  };

  const styleObj = { backgroundColor: '#e1e1e1' };
  const sandbox = {
    Math: Object.create(Math),
    console: { log: noop, warn: noop, error: noop },
    requestAnimationFrame: noop,
    setTimeout: noop,
    setInterval: noop,
    clearTimeout: noop,
    clearInterval: noop,
    Path2D: class { moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} },
    document: {
      body: { style: styleObj },
      getElementById: () => ({ style: {}, classList: { add: noop, remove: noop }, innerHTML: '' }),
    },
    localStorage: { getItem: () => null, setItem: noop },
    localSettings: { levelsClearedLastGame: 0, isAllowed: false, isHideHUD: false, isHuman: false },
    titlePage: { isSecretRun: false },
    build: { isExperimentRun: false },
    cat: { player: 1, map: 2, body: 4, bullet: 8, mob: 16, mobBullet: 32, mobShield: 64, phalanx: 128, powerUp: 256 },
    engine: { world: {} },
    canvas: { width: 1920, height: 1080 },
    ctx: ctxProxy,
    map: mapArr,
    body: bodyArr,
    cons: consArr,
    consBB: consBBArr,
    composite: compArr,
    mob: mobArr,
    bullet: [],
    powerUp: powerUpArr,
    Matter,
    Bodies: Matter.Bodies,
    Body: Matter.Body,
    Constraint: Matter.Constraint,
    Composite: Matter.Composite,
    Vertices: Matter.Vertices,
    Vector: Matter.Vector,
    seededShuffle: (arr, r = rand) => {
      if (!Array.isArray(arr)) return [];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    mobs: dummyObj({ mobDeaths: 0, startCount: 0, count: 0 }),
    lore: dummyObj({ techCount: 0 }),
    spawn: spawnProxy,
    level: levelProxy,
    player: { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } },
    m: dummyObj({
      pos: { x: 0, y: 0 },
      cycle: 0,
      health: 1,
      maxHealth: 1,
      isTimeDilated: false,
      isShipMode: false,
      defaultMass: 5,
      mass: 5,
      g: 0.015,
      history: [],
    }),
    b: dummyObj({ guns: [] }),
    tech: dummyObj({ isSwitchReality: false }),
    simulation: dummyObj({
      isHorizontalFlipped: false,
      isCheating: false,
      isTraining: false,
      difficultyMode: 1,
      difficulty: 2,
      cycle: 0,
      g: 0.0024,
      zoomScale: 1400,
      ephemera: [],
      draw: dummyObj({
        mapColor: (c) => c,
        font: { drawString: noop, word: null },
        isLineOfSight: false,
      }),
      zoomTransition: noop,
      inGameConsole: noop,
      trails: noop,
    }),
    powerUps: dummyObj({
      chooseRandomPowerUp: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.powerUps.push({ x: round(x), y: round(y), type: 'random' }); },
      spawn: (x, y, type) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.powerUps.push({ x: round(x), y: round(y), type: String(type || 'heal') }); },
      directSpawn: (x, y, type) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.powerUps.push({ x: round(x), y: round(y), type: String(type || 'heal') }); },
      addResearchToLevel: noop,
      spawnStartingPowerUps: (x, y) => { if (Number.isFinite(x) && Number.isFinite(y)) rec.powerUps.push({ x: round(x), y: round(y), type: 'starting' }); },
    }),
    color: { map: '#444', block: '#bbb', bullet: '#333' },
  };
  sandbox.Math.random = rand;

  try {
    const context = vm.createContext(sandbox);
    const fn = vm.runInContext(`(${mapsObjSrc})[${JSON.stringify(name)}]`, context, { timeout: 1000 });
    if (typeof fn !== 'function') {
      throw new Error(`Map ${name} not found`);
    }
    sandbox.__fn = fn;
    vm.runInContext('__fn()', context, { timeout: 1000 });
  } catch (err) {
    rec.notes.push(`extract-warn: ${err.message}`);
  }

  rec.enter = { x: round(levelObj.enter.x), y: round(levelObj.enter.y) };
  rec.exit = { x: round(levelObj.exit.x), y: round(levelObj.exit.y) };
  rec.fallMode = String(levelObj.fallMode || '');
  rec.bgColor = styleObj.backgroundColor || '#e1e1e1';
  rec.defaultZoom = round(levelObj.defaultZoom || 1400);
  rec.isLineOfSight = !!sandbox.simulation.draw.isLineOfSight;

  // Capture mob spawn candidates from spawn.randomMobPositions
  if (Array.isArray(spawn.randomMobPositions)) {
    for (const p of spawn.randomMobPositions) {
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        rec.mobSpawns.push({ x: round(p.x), y: round(p.y), kind: 'pos' });
      }
    }
  }

  // Deduplicate/keep sane rect count and compute playable bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expand = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (Math.abs(x) > 50000 || Math.abs(y) > 50000) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  expand(rec.spawn.x, rec.spawn.y);
  expand(rec.exit.x, rec.exit.y);
  for (const r of rec.rects) {
    if (r.w < 1200 && r.h < 1200) {
      expand(r.x, r.y);
      expand(r.x + r.w, r.y + r.h);
    }
  }
  if (!Number.isFinite(minX)) { minX = -500; minY = -1000; maxX = 2500; maxY = 500; }
  rec.bounds = { minX: round(minX), minY: round(minY), maxX: round(maxX), maxY: round(maxY) };

  return rec;
}

const result = {};
console.log('Extracting canonical n-gon maps:');
for (const name of CANONICAL_MAPS) {
  const m = extractMap(name);
  result[name] = m;
  const feats = [
    m.buttons.length && `btn:${m.buttons.length}`,
    m.doors.length && `dr:${m.doors.length}`,
    m.boosts.length && `bst:${m.boosts.length}`,
    m.winds.length && `wnd:${m.winds.length}`,
    m.rotors.length && `rot:${m.rotors.length}`,
    m.spinners.length && `spn:${m.spinners.length}`,
    m.movers.length && `mov:${m.movers.length}`,
    m.elevators.length && `elv:${m.elevators.length}`,
    m.lasers.length && `lsr:${m.lasers.length}`,
    m.hazards.length && `haz:${m.hazards.length}`,
    m.portals.length && `prt:${m.portals.length}`,
    m.mirrors.length && `mir:${m.mirrors.length}`,
    m.vanishes.length && `van:${m.vanishes.length}`,
    m.fizzlers.length && `fiz:${m.fizzlers.length}`,
    m.drips.length && `drp:${m.drips.length}`,
    m.fallMode && `fall:${m.fallMode}`,
  ].filter(Boolean).join(' ');
  const warn = m.notes.length ? `  [${m.notes.join('; ')}]` : '';
  console.log(
    `  ${name.padEnd(15)} rects:${String(m.rects.length).padStart(3)} poly:${String(m.polys.length).padStart(2)} body:${String(m.bodies.length).padStart(2)} mobs:${String(m.mobSpawns.length).padStart(2)}  ${feats}${warn}`
  );
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(result));
const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
console.log(`\nWrote ${OUT_PATH} (${kb} KB)`);
