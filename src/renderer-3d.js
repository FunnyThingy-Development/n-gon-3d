// Real-time Three.js 3D WebGL Renderer mirroring the LIVE untouched landgreen/n-gon engine!
// Zero duplicated physics or tech logic — 100% genuine gameplay parity.
import * as THREE from 'three';
import { getWallTexture, getFloorGridTexture, getBlockTexture } from './textures.js';
import { createWeaponViewModel, createStandingWaveShields } from './entities.js';

export const SCALE = 1 / 42; // 42 n-gon px = 1m

function toWorldX(x) { return x * SCALE; }
function toWorldY(y) { return -y * SCALE; }

const _colorCache = new Map();
function parseCssColor(str, fallback = 0xe1e1e1) {
  if (!str || typeof str !== 'string') return fallback;
  const s = str.trim();
  if (!s || s === 'transparent' || s === 'none') return fallback;
  if (_colorCache.has(s)) return _colorCache.get(s);
  let normalized = s;
  const rgbaMatch = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbaMatch) {
    normalized = `rgb(${Math.round(Number(rgbaMatch[1]))}, ${Math.round(Number(rgbaMatch[2]))}, ${Math.round(Number(rgbaMatch[3]))})`;
  } else if (/^hsla?\(/i.test(s)) {
    const hm = s.match(/^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/i);
    if (hm) normalized = `hsl(${Math.round(Number(hm[1]))}, ${Math.round(Number(hm[2]))}%, ${Math.round(Number(hm[3]))}%)`;
  } else if (/^#[0-9a-f]{8}$/i.test(s)) {
    normalized = s.slice(0, 7);
  } else if (/^#[0-9a-f]{4}$/i.test(s)) {
    normalized = s.slice(0, 4);
  }
  let hex = fallback;
  try {
    const c = new THREE.Color();
    c.setStyle(normalized);
    hex = c.getHex();
  } catch {
    hex = fallback;
  }
  _colorCache.set(s, hex);
  return hex;
}

function makeEdgeLines(geom, color = 0x2a2e35, opacity = 0.72, threshold = 22) {
  return new THREE.LineSegments(
    new THREE.EdgesGeometry(geom, threshold),
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })
  );
}

// Extrude a Matter.js body's vertices (in world coords) into a centered 3D prism mesh
function buildExtrudedFromVertices(verts, center, depth, material, edgeColor = 0x2a2e35, edgeOpacity = 0.65) {
  if (!verts || verts.length < 3) return null;
  const pts = verts.map((v) => [(v.x - center.x) * SCALE, -(v.y - center.y) * SCALE]);
  // Ensure CCW winding for Three.js Shape
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  if (area < 0) pts.reverse();
  if (Math.abs(area) < 1e-4) return null;

  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geom.translate(0, 0, -depth / 2);

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (edgeColor !== null) {
    mesh.add(makeEdgeLines(geom, edgeColor, edgeOpacity));
  }
  return mesh;
}

function polySig(b) {
  const vs = b.vertices;
  if (!vs || vs.length < 3) return '';
  const v0 = vs[0], v1 = vs[Math.floor(vs.length / 2)];
  return `${vs.length}:${Math.round(v0.x - b.position.x)},${Math.round(v0.y - b.position.y)}:${Math.round(v1.x - b.position.x)},${Math.round(v1.y - b.position.y)}:${Math.round((b.angle || 0) * 100)}`;
}

export class NgonLive3DRenderer {
  constructor(glCanvas) {
    this.glCanvas = glCanvas;
    this.cameraMode = '2.5D'; // '1P' | '3P' | '2.5D' | '2D'
    this.depthExpand = true;
    this.showFx = true;

    this.renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe1e4ea);
    this.scene.fog = new THREE.FogExp2(0xe1e4ea, 0.0042);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 460);
    this.scene.add(this.camera);

    // Lighting
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x6b7280, 0.92);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfffaf0, 1.18);
    this.sun.position.set(28, 52, 46);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 220;
    this.sun.shadow.camera.left = -65;
    this.sun.shadow.camera.right = 65;
    this.sun.shadow.camera.top = 55;
    this.sun.shadow.camera.bottom = -55;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.rim = new THREE.DirectionalLight(0x0ea5e9, 0.22);
    this.rim.position.set(-30, 16, -32);
    this.scene.add(this.rim);

    // Shared minimalist materials (authentic n-gon palette!)
    this.wallTex = getWallTexture('#d9dde4', '#aeb6c2');
    this.wallTex.repeat.set(0.22, 0.22);
    this.floorTex = getFloorGridTexture('#cfd4dc', '#9ea7b4');
    this.blockTex = getBlockTexture('#b9bfc9', '#7d8592');

    this.mapMat = new THREE.MeshStandardMaterial({
      color: 0xd4d8df,
      map: this.wallTex,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xbfc5cf,
      map: this.blockTex,
      roughness: 0.68,
      metalness: 0.1,
    });
    this.heldBodyMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.4,
    });

    // Groups & live caches keyed by Matter.js body id / object reference
    this.mapGroup = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.mobGroup = new THREE.Group();
    this.bulletGroup = new THREE.Group();
    this.powerUpGroup = new THREE.Group();
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.mapGroup, this.bodyGroup, this.mobGroup, this.bulletGroup, this.powerUpGroup);

    this.mapCache = new Map();
    this.bodyCache = new Map();
    this.mobCache = new Map();
    this.bulletCache = new Map();
    this.powerUpCache = new Map();

    // Backdrop shell (follows camera X/Y cleanly for endless 3D depth)
    const backTex = getFloorGridTexture('#e1e5ec', '#c3cad4').clone();
    backTex.needsUpdate = true;
    backTex.repeat.set(36, 22);
    this.backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 220),
      new THREE.MeshStandardMaterial({ color: 0xdfe3ea, map: backTex, roughness: 0.94 })
    );
    this.backWall.position.set(0, 0, -14);
    this.backWall.receiveShadow = true;
    this.envGroup.add(this.backWall);

    // Subtle recessed vertical architectural pilasters for huge 3D depth feel
    this.pilasters = [];
    const pilGeo = new THREE.BoxGeometry(1.1, 140, 1.2);
    const pilMat = new THREE.MeshStandardMaterial({ color: 0xc2c8d2, roughness: 0.85 });
    for (let i = -8; i <= 8; i++) {
      const p = new THREE.Mesh(pilGeo, pilMat);
      p.position.set(i * 14, 0, -13.2);
      p.receiveShadow = true;
      this.envGroup.add(p);
      this.pilasters.push({ mesh: p, slot: i });
    }

    // Minimalist Enter & Exit Portal frames synced to level.enter & level.exit
    this.enterPortal = this._buildFrame(0x33363b, 0.2);
    this.exitPortal = this._buildExitPortal();
    this.scene.add(this.enterPortal, this.exitPortal.group);

    // Iconic minimalist n-gon Player Rig
    this.playerRig = this._buildPlayerRig();
    this.scene.add(this.playerRig.root);

    // Standing Wave 3 oscillating shields
    this.standingWave = createStandingWaveShields();
    this.standingWave.group.visible = false;
    this.scene.add(this.standingWave.group);

    // Active field dome/arc
    this.fieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 1.15),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    this.fieldMesh.visible = false;
    this.scene.add(this.fieldMesh);

    // First-person weapon viewmodel
    this.viewModel = createWeaponViewModel();
    this.camera.add(this.viewModel.group);

    // Constraint / grappling hook rope lines pool
    this.ropeLines = new THREE.Group();
    this.scene.add(this.ropeLines);
    this.ropePool = [];

    // 1P/3P camera orbit state
    this.yaw = -Math.PI / 2; // facing +X down the corridor
    this.pitch = -0.04;
    this.smoothCamPos = new THREE.Vector3(0, 0, 22);
    this.lastFireCD = 0;
    this.recoil = 0;
    this.lastLevelKey = '';
    this.elapsed = 0;

    // Shared small reusable geometries
    this.bulletSphereGeo = new THREE.SphereGeometry(1, 10, 8);
    this.orbSphereGeo = new THREE.SphereGeometry(1, 14, 12);
    this.orbOctaGeo = new THREE.OctahedronGeometry(1, 0);
    this.ropeGeo = new THREE.BoxGeometry(1, 0.08, 0.08);
    this.ropeMat = new THREE.MeshBasicMaterial({ color: 0x262a30 });

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _buildFrame(colorHex, opacity = 1) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, transparent: opacity < 1, opacity });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), mat); l.position.set(0, 0, -1.6);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), mat); r.position.set(0, 0, 1.6);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, 3.55), mat); t.position.set(0, 1.9, 0);
    g.add(l, r, t);
    return g;
  }

  _buildExitPortal() {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0x2e3136 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.07, 8, 28), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 28), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.24, side: THREE.DoubleSide }));
    g.add(outer, ring, disc);
    return { group: g, ring, disc };
  }

  _buildPlayerRig() {
    const root = new THREE.Group();
    const sphereMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.72, metalness: 0.02, transparent: true, opacity: 1 });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x2e3136, side: THREE.BackSide, transparent: true, opacity: 1 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2e3136, transparent: true, opacity: 1 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.85, transparent: true, opacity: 1 });
    const legBackMat = new THREE.MeshStandardMaterial({ color: 0x4d5158, roughness: 0.85, transparent: true, opacity: 1 });

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(30 * SCALE, 28, 22), sphereMat);
    sphere.castShadow = true;
    root.add(sphere);

    const rim = new THREE.Mesh(new THREE.SphereGeometry(31.6 * SCALE, 22, 16), rimMat);
    root.add(rim);

    // Signature hollow circle eye ring placed along local +X (m.angle!)
    const eye = new THREE.Mesh(new THREE.TorusGeometry(4.2 * SCALE, 1.15 * SCALE, 8, 20), eyeMat);
    eye.rotation.y = Math.PI / 2;
    eye.position.set(18 * SCALE, 0, 22 * SCALE);
    root.add(eye);

    const eyeSide = new THREE.Mesh(new THREE.TorusGeometry(4.2 * SCALE, 1.15 * SCALE, 8, 20), eyeMat);
    eyeSide.position.set(15 * SCALE, 0, 28 * SCALE);
    root.add(eyeSide);

    // Minimalist leg segments driven directly by original n-gon m.calcLeg()!
    const makeSeg = (mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.14), mat);
      m.castShadow = true;
      root.add(m);
      return m;
    };
    const l0t = makeSeg(legBackMat);
    const l0c = makeSeg(legBackMat);
    const l1t = makeSeg(legMat);
    const l1c = makeSeg(legMat);

    // Slim gun rod aligned with m.angle
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.12), legMat);
    root.add(gun);

    return {
      root, sphere, rim, eye, eyeSide, gun,
      legs: [[l0t, l0c], [l1t, l1c]],
      setAlpha(a) {
        sphereMat.opacity = a;
        rimMat.opacity = a;
        eyeMat.opacity = a;
        legMat.opacity = a;
        legBackMat.opacity = a;
      },
    };
  }

  _placeSegment(mesh, ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.02) { mesh.visible = false; return; }
    mesh.visible = true;
    mesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    mesh.scale.set(len, 1, 1);
    mesh.rotation.set(0, 0, Math.atan2(dy, dx));
  }

  _syncCollection(arr, cache, group, makeFn, updateFn) {
    const seen = new Set();
    for (let i = 0; i < arr.length; i++) {
      const obj = arr[i];
      if (!obj || !obj.position || !Number.isFinite(obj.position.x)) continue;
      const key = obj.id !== undefined ? obj.id : obj;
      seen.add(key);
      let entry = cache.get(key);
      if (!entry) {
        entry = makeFn(obj);
        if (!entry) continue;
        group.add(entry.mesh);
        cache.set(key, entry);
      }
      updateFn(entry, obj, i);
    }
    for (const [key, entry] of cache) {
      if (!seen.has(key)) {
        group.remove(entry.mesh);
        if (entry.disposeGeo && entry.mesh.geometry) entry.mesh.geometry.dispose();
        cache.delete(key);
      }
    }
  }

  _syncMap() {
    const mapArr = (typeof map !== "undefined" ? map : undefined);
    if (!Array.isArray(mapArr)) return;
    const depth = this.depthExpand ? 10.5 : 3.2;

    const seen = new Set();
    for (let i = 0; i < mapArr.length; i++) {
      const mb = mapArr[i];
      if (!mb || !mb.vertices || mb.vertices.length < 3) continue;
      const key = mb.id;
      seen.add(key);
      const sig = `${polySig(mb)}:${depth}`;
      let entry = this.mapCache.get(key);
      if (!entry || entry.sig !== sig) {
        if (entry) {
          this.mapGroup.remove(entry.mesh);
          entry.mesh.geometry.dispose();
        }
        const mesh = buildExtrudedFromVertices(mb.vertices, mb.position, depth, this.mapMat, 0x2a2e35, 0.55);
        if (!mesh) continue;
        // Skip shadows on gigantic outer walls to preserve fast WebGL FPS
        const bw = (mb.bounds.max.x - mb.bounds.min.x) * SCALE;
        const bh = (mb.bounds.max.y - mb.bounds.min.y) * SCALE;
        mesh.castShadow = bw < 45 && bh < 40;
        this.mapGroup.add(mesh);
        entry = { mesh, sig };
        this.mapCache.set(key, entry);
      }
      entry.mesh.position.set(toWorldX(mb.position.x), toWorldY(mb.position.y), 0);
      entry.mesh.rotation.z = -(mb.angle || 0);
    }
    for (const [key, entry] of this.mapCache) {
      if (!seen.has(key)) {
        this.mapGroup.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        this.mapCache.delete(key);
      }
    }
  }

  _syncBodies() {
    const arr = (typeof body !== "undefined" ? body : undefined);
    if (!Array.isArray(arr)) return;
    const holding = (typeof m !== "undefined" ? m : undefined)?.holdingTarget;
    const depth = this.depthExpand ? 3.4 : 2.2;

    this._syncCollection(
      arr,
      this.bodyCache,
      this.bodyGroup,
      (bd) => {
        const mesh = buildExtrudedFromVertices(bd.vertices, bd.position, depth, this.bodyMat, 0x1e2228, 0.8);
        return mesh ? { mesh, disposeGeo: true } : null;
      },
      (entry, bd) => {
        entry.mesh.position.set(toWorldX(bd.position.x), toWorldY(bd.position.y), 0);
        entry.mesh.rotation.z = -(bd.angle || 0);
        entry.mesh.material = holding === bd ? this.heldBodyMat : this.bodyMat;
      }
    );
  }

  _syncMobs() {
    const arr = (typeof mob !== "undefined" ? mob : undefined);
    if (!Array.isArray(arr)) return;

    this._syncCollection(
      arr,
      this.mobCache,
      this.mobGroup,
      (mb) => {
        const fillHex = parseCssColor(mb.fill, 0xd0d4da);
        const strokeHex = parseCssColor(mb.stroke, 0x262a30);
        const mat = new THREE.MeshStandardMaterial({ color: fillHex, roughness: 0.72, metalness: 0.08 });
        let mesh;
        if (mb.vertices && mb.vertices.length >= 3) {
          mesh = buildExtrudedFromVertices(mb.vertices, mb.position, Math.max(1.2, (mb.radius || 30) * SCALE * 1.4), mat, strokeHex, 0.9);
        }
        if (!mesh) {
          const r = Math.max(0.45, (mb.radius || 30) * SCALE);
          const geo = new THREE.SphereGeometry(r, 16, 12);
          mesh = new THREE.Mesh(geo, mat);
          mesh.add(makeEdgeLines(geo, strokeHex, 0.75));
        }
        // Subtle glowing eye dot on front side
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(0.11, (mb.radius || 30) * SCALE * 0.2), 8, 8),
          new THREE.MeshBasicMaterial({ color: mb.isBoss ? 0x06b6d4 : 0xef4444 })
        );
        eye.position.set(0, 0, Math.max(0.75, (mb.radius || 30) * SCALE * 0.76));
        mesh.add(eye);
        return { mesh, mat, disposeGeo: true };
      },
      (entry, mb) => {
        entry.mesh.visible = mb.alive !== false;
        entry.mesh.position.set(toWorldX(mb.position.x), toWorldY(mb.position.y), 0);
        entry.mesh.rotation.z = -(mb.angle || 0);
        if (mb.fill) entry.mat.color.setHex(parseCssColor(mb.fill, 0xd0d4da));
      }
    );
  }

  _syncBullets() {
    const arr = (typeof bullet !== "undefined" ? bullet : undefined);
    if (!Array.isArray(arr)) return;
    this._syncCollection(
      arr,
      this.bulletCache,
      this.bulletGroup,
      (bl) => {
        const col = bl.classType === 'mobBullet' ? 0xef4444
          : bl.color ? parseCssColor(bl.color, 0x2e3136)
            : 0x0ea5e9;
        const mat = new THREE.MeshBasicMaterial({ color: col });
        const mesh = new THREE.Mesh(this.bulletSphereGeo, mat);
        return { mesh, mat, disposeGeo: false };
      },
      (entry, bl) => {
        const r = Math.max(0.14, Math.min(2.2, (bl.circleRadius || (bl.bounds ? (bl.bounds.max.x - bl.bounds.min.x) * 0.45 : 8)) * SCALE));
        entry.mesh.position.set(toWorldX(bl.position.x), toWorldY(bl.position.y), 0);
        entry.mesh.scale.setScalar(r);
        entry.mesh.rotation.z = -(bl.angle || 0);
        if (bl.fill && typeof bl.fill === 'string') {
          entry.mat.color.setHex(parseCssColor(bl.fill, 0x0ea5e9));
        }
      }
    );
  }

  _syncPowerUps() {
    const arr = (typeof powerUp !== "undefined" ? powerUp : undefined);
    if (!Array.isArray(arr)) return;
    this._syncCollection(
      arr,
      this.powerUpCache,
      this.powerUpGroup,
      (pu) => {
        const isChoice = pu.name === 'tech' || pu.name === 'gun' || pu.name === 'field' || pu.name === 'difficulty' || pu.name === 'instructions';
        const col = parseCssColor(pu.color, pu.name === 'heal' ? 0x34d399 : pu.name === 'research' ? 0x38bdf8 : 0x0ea5e9);
        const geo = isChoice ? this.orbOctaGeo : this.orbSphereGeo;
        const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.42 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.add(makeEdgeLines(geo, 0x22252a, 0.8));
        return { mesh, mat, disposeGeo: false };
      },
      (entry, pu) => {
        const s = Math.max(0.32, (pu.size || 20) * SCALE * 1.15);
        entry.mesh.position.set(toWorldX(pu.position.x), toWorldY(pu.position.y), 0);
        entry.mesh.scale.setScalar(s);
        entry.mesh.rotation.y = this.elapsed * 1.8;
        if (pu.color) entry.mat.color.setHex(parseCssColor(pu.color, 0x0ea5e9));
      }
    );
  }

  _syncConstraints() {
    const c1 = Array.isArray((typeof cons !== "undefined" ? cons : undefined)) ? (typeof cons !== "undefined" ? cons : undefined) : [];
    const c2 = Array.isArray((typeof consBB !== "undefined" ? consBB : undefined)) ? (typeof consBB !== "undefined" ? consBB : undefined) : [];
    let used = 0;
    const drawCon = (c) => {
      if (!c) return;
      const a = c.bodyA ? { x: c.bodyA.position.x + (c.pointA?.x || 0), y: c.bodyA.position.y + (c.pointA?.y || 0) } : c.pointA;
      const b = c.bodyB ? { x: c.bodyB.position.x + (c.pointB?.x || 0), y: c.bodyB.position.y + (c.pointB?.y || 0) } : c.pointB;
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) return;
      let mesh = this.ropePool[used];
      if (!mesh) {
        mesh = new THREE.Mesh(this.ropeGeo, this.ropeMat);
        this.ropeLines.add(mesh);
        this.ropePool.push(mesh);
      }
      this._placeSegment(mesh, toWorldX(a.x), toWorldY(a.y), 0, toWorldX(b.x), toWorldY(b.y), 0);
      used++;
    };
    for (let i = 0; i < Math.min(c1.length, 40); i++) drawCon(c1[i]);
    for (let i = 0; i < Math.min(c2.length, 40); i++) drawCon(c2[i]);
    for (let i = used; i < this.ropePool.length; i++) this.ropePool[i].visible = false;
  }

  _syncPlayerAndField() {
    const pm = (typeof m !== "undefined" ? m : undefined);
    const pl = (typeof player !== "undefined" ? player : undefined);
    const pb = (typeof b !== "undefined" ? b : undefined);
    if (!pm || !pl || !pm.pos) return;

    const px = toWorldX(pm.pos.x);
    const py = toWorldY(pm.pos.y);
    const scale = pl.scale || 1;
    const is1P = this.cameraMode === '1P' && !(typeof simulation !== "undefined" ? simulation : undefined)?.onTitlePage;

    this.playerRig.root.visible = !is1P;
    this.playerRig.root.position.set(px, py, 0);
    this.playerRig.sphere.scale.setScalar(scale);
    this.playerRig.rim.scale.setScalar(scale);

    // Cloak / invulnerability opacity
    const isCloaked = pm.fieldMode === 7 && pm.fieldMeter > 0.05;
    const isImmune = pm.immuneCycle > pm.cycle;
    this.playerRig.setAlpha(isCloaked ? 0.2 : isImmune ? 0.55 : 1);

    const ang = -(pm.angle || 0);
    this.playerRig.eye.position.set(Math.cos(ang) * 18 * SCALE * scale, Math.sin(ang) * 18 * SCALE * scale, 22 * SCALE * scale);
    this.playerRig.eyeSide.position.set(Math.cos(ang) * 16 * SCALE * scale, Math.sin(ang) * 16 * SCALE * scale, 27 * SCALE * scale);
    this.playerRig.gun.position.set(Math.cos(ang) * 28 * SCALE * scale, Math.sin(ang) * 28 * SCALE * scale, 0.35);
    this.playerRig.gun.rotation.z = ang;

    // Real original n-gon 2-segment legs from pm.calcLeg()!
    if (typeof m.calcLeg === 'function' && pm.hip && pm.knee && pm.foot) {
      const flip = pm.flipLegs || 1;
      for (let li = 0; li < 2; li++) {
        try {
          pm.calcLeg(li === 0 ? Math.PI : 0, li === 0 ? -3 : 0);
          const hx = (pm.hip.x * flip) * SCALE * scale;
          const hy = -(pm.hip.y) * SCALE * scale;
          const kx = (pm.knee.x * flip) * SCALE * scale;
          const ky = -(pm.knee.y) * SCALE * scale;
          const fx = (pm.foot.x * flip) * SCALE * scale;
          const fy = -(pm.foot.y) * SCALE * scale;
          const zOff = li === 0 ? -0.18 : 0.18;
          this._placeSegment(this.playerRig.legs[li][0], hx, hy, zOff, kx, ky, zOff);
          this._placeSegment(this.playerRig.legs[li][1], kx, ky, zOff, fx, fy, zOff);
        } catch {
          // Ignore edge states during level transitions
        }
      }
    }

    // Standing Wave (fieldMode === 1): 3 oscillating shields!
    if (pm.fieldMode === 1 && !is1P) {
      this.standingWave.group.visible = true;
      this.standingWave.group.position.set(px, py, 0);
      this.standingWave.shields.forEach((s, i) => {
        s.rotation.y = this.elapsed * (1.8 + i * 0.4) + i * 2.1;
        s.rotation.z = Math.sin(this.elapsed * 2 + i) * 0.5;
      });
    } else {
      this.standingWave.group.visible = false;
    }

    // Active field aura dome
    const showField = !is1P && pm.fieldMode !== 1 && ((typeof input !== "undefined" ? input : undefined)?.field || pm.fieldMode === 2);
    this.fieldMesh.visible = !!showField;
    if (showField) {
      const r = Math.max(1.8, Math.min(5.2, (pm.fieldRange || 140) * SCALE * 0.7));
      this.fieldMesh.position.set(px, py, 0);
      this.fieldMesh.scale.setScalar(r);
      this.fieldMesh.rotation.z = ang - Math.PI * 0.5;
    }

    // Sync active original gun name onto 1P weapon viewmodel!
    const activeGun = pb && pb.guns && pb.guns[pb.activeGun];
    if (activeGun && activeGun.name && this.viewModel.models[activeGun.name]) {
      if (this.viewModel.activeId !== activeGun.name) {
        this.viewModel.setWeapon(activeGun.name);
      }
    }
    if (pm.fireCDcycle > this.lastFireCD && is1P) {
      this.recoil = 0.14;
      this.viewModel.flash(0xfff3c4);
    }
    this.lastFireCD = pm.fireCDcycle || 0;
  }

  _syncPortalsAndEnvironment() {
    const lv = (typeof level !== "undefined" ? level : undefined);
    const sim = (typeof simulation !== "undefined" ? simulation : undefined);
    if (!lv) return;

    // Match background & fog live to original level's body background color!
    const bgCss = document.body.style.backgroundColor || '#e1e4ea';
    const bgHex = parseCssColor(bgCss, 0xe1e4ea);
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.backWall.material.color.setHex(bgHex).multiplyScalar(0.96);

    if (lv.enter && Number.isFinite(lv.enter.x) && this.cameraMode !== '1P') {
      this.enterPortal.visible = true;
      this.enterPortal.position.set(toWorldX(lv.enter.x), toWorldY(lv.enter.y) + 0.5, -1.6);
    } else {
      this.enterPortal.visible = false;
    }
    if (lv.exit && Number.isFinite(lv.exit.x) && Math.abs(lv.exit.x) < 90000) {
      this.exitPortal.group.visible = true;
      this.exitPortal.group.position.set(toWorldX(lv.exit.x), toWorldY(lv.exit.y) + 1.2, 0);
      this.exitPortal.group.rotation.y = this.cameraMode === '2.5D' ? 0 : Math.PI / 2;
      this.exitPortal.ring.rotation.z = this.elapsed * 1.4;
    } else {
      this.exitPortal.group.visible = false;
    }

    // Move backdrop wall & shadow sun around player so endless scrolling levels stay crisp!
    const pm = (typeof m !== "undefined" ? m : undefined);
    if (pm && pm.pos) {
      const px = toWorldX(pm.pos.x);
      const py = toWorldY(pm.pos.y);
      this.backWall.position.set(px, py, this.depthExpand ? -14 : -4.5);
      this.sun.position.set(px + 28, py + 52, 46);
      this.sun.target.position.set(px, py, 0);
      this.pilasters.forEach((p) => {
        const snapped = Math.round(px / 14) * 14 + p.slot * 14;
        p.mesh.position.set(snapped, py, this.depthExpand ? -13.2 : -4.1);
        p.mesh.visible = this.depthExpand;
      });
    }
    void sim;
  }

  _updateCamera(dt) {
    const pm = (typeof m !== "undefined" ? m : undefined);
    const sim = (typeof simulation !== "undefined" ? simulation : undefined);
    const cvs = (typeof canvas !== "undefined" ? canvas : undefined);
    if (!pm || !pm.pos || !sim || !cvs) return;

    const px = toWorldX(pm.pos.x);
    const py = toWorldY(pm.pos.y);

    if (this.cameraMode === '2.5D' || sim.onTitlePage) {
      this.viewModel.group.visible = false;
      // Pixel-exact lock to n-gon's 2D camera transform!
      const zoom = sim.zoom || 1;
      const cx2d = (cvs.width2 || window.innerWidth / 2) - (pm.transX || 0);
      const cy2d = (cvs.height2 || window.innerHeight / 2) - (pm.transY || 0);
      // Use exact screen height in n-gon world units to solve camera distance Z
      const viewWorldH = (window.innerHeight / Math.max(0.15, zoom)) * SCALE;
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const camZ = (viewWorldH * 0.5) / Math.tan(fovRad * 0.5);

      const tx = sim.onTitlePage ? toWorldX(pm.pos.x) : toWorldX(cx2d);
      const ty = sim.onTitlePage ? toWorldY(pm.pos.y) + 1.2 : toWorldY(cy2d);
      const tz = sim.onTitlePage ? 22 : Math.max(6, camZ);

      this.camera.position.set(tx, ty, tz);
      this.camera.rotation.set(0, 0, 0);
      this.camera.lookAt(tx, ty, 0);
      return;
    }

    if (this.cameraMode === '1P') {
      this.viewModel.group.visible = true;
      this.camera.position.set(px, py + 0.35, 0);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;

      // Feed 3D aim direction straight back into real n-gon simulation.mouseInGame!
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const xyLen = Math.hypot(dir.x, dir.y);
      const aimX = xyLen > 0.05 ? dir.x / xyLen : Math.cos(-(pm.angle || 0));
      const aimY = xyLen > 0.05 ? -dir.y / xyLen : Math.sin(-(pm.angle || 0));
      sim.mouseInGame.x = pm.pos.x + aimX * 420;
      sim.mouseInGame.y = pm.pos.y + aimY * 420;

      this.recoil = THREE.MathUtils.lerp(this.recoil, 0, Math.min(1, dt * 16));
      this.viewModel.group.position.z = -0.46 + this.recoil;
      this.viewModel.animate(dt);
      return;
    }

    // 3P Third-Person 3D mode (clean angled view showing white sphere + real animated legs!)
    this.viewModel.group.visible = false;
    const dist = 14.5;
    const back = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch * 0.45),
      0.22 - Math.sin(this.pitch * 0.55) * 0.45,
      Math.cos(this.yaw) * Math.cos(this.pitch * 0.45)
    ).normalize();
    const targetPos = new THREE.Vector3(px + back.x * dist, py + back.y * dist + 1.2, back.z * dist);
    // Keep camera in front of backwall
    targetPos.z = Math.max(-10, targetPos.z);
    this.smoothCamPos.lerp(targetPos, Math.min(1, dt * 12));
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(px, py + 0.4, 0);

    // Sync aim in 3P along look direction projected to XY
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (Math.hypot(dir.x, dir.y) > 0.08) {
      sim.mouseInGame.x = pm.pos.x + dir.x * 420;
      sim.mouseInGame.y = pm.pos.y - dir.y * 420;
    }
  }

  renderFrame(dt) {
    if (this.cameraMode === '2D') return;
    this.elapsed += dt;
    this._syncPortalsAndEnvironment();
    this._syncMap();
    this._syncBodies();
    this._syncMobs();
    this._syncBullets();
    this._syncPowerUps();
    this._syncConstraints();
    this._syncPlayerAndField();
    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
