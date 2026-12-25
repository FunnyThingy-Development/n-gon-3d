// Core 3D WebGL game loop for n-gon 3D
import * as THREE from 'three';
import { sfx } from './audio.js';
import { ALL_MAP_NAMES, UNIQUE_MAPS, PLAYABLE_MAPS, getMapMeta } from './map-metadata.js';
import { buildWorld } from './world-builder.js';
import { resolveWorldCollisions, raycastWorld, distToSegment3D } from './physics.js';
import {
  WEAPONS,
  FIELDS,
  TECH_POOL,
  createPlayerAvatar,
  createWeaponViewModel,
  createMob,
} from './entities.js';

export class Ngon3DGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;

    this.prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 420);
    this.scene.add(this.camera);

    // Weapon viewmodel attached to camera (visible in 1P mode)
    this.viewModel = createWeaponViewModel();
    this.camera.add(this.viewModel.group);

    // Player 3D avatar (visible in 3P and 2.5D modes)
    this.avatar = createPlayerAvatar();
    this.scene.add(this.avatar.group);

    // Standing Wave barrier mesh
    this.shieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.6, 2),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.22, wireframe: true })
    );
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);

    // Grapple tether line
    this.grappleLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.grappleLine = new THREE.Line(
      this.grappleLineGeo,
      new THREE.LineBasicMaterial({ color: 0x1e293b, linewidth: 2 })
    );
    this.grappleLine.visible = false;
    this.scene.add(this.grappleLine);

    // Field emitter beam line
    this.fieldLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.fieldLine = new THREE.Line(
      this.fieldLineGeo,
      new THREE.LineBasicMaterial({ color: 0x0ea5e9 })
    );
    this.fieldLine.visible = false;
    this.scene.add(this.fieldLine);

    // Game state
    this.mode = 'title'; // title | playing | paused | tech | win | dead
    this.cameraMode = '1P'; // 1P | 3P | 2.5D
    this.expansion = true;
    this.freeFly = false;
    this.world = null;
    this.mobs = [];
    this.projectiles = [];
    this.beams = [];
    this.particles = [];
    this.runOrder = [];
    this.runIndex = 0;
    this.levelsCleared = 0;
    this.techs = [];
    this.kills = 0;
    this.elapsed = 0;
    this.lastTime = performance.now();
    this.toastTimer = 0;
    this.damageFlash = 0;
    this.portalCD = 0;
    this.gravCD = 0;
    this.exitCooldown = 0;
    this.recoil = 0;
    this.camRoll = 0;
    this.hitStop = 0;
    this.titleAngle = 0;
    this.dragLooking = false;
    this.lastPointer = { x: 0, y: 0 };

    // Player stats & physics body
    this.stats = this._defaultStats();
    this.player = {
      x: 0, y: 2, z: 0,
      vx: 0, vy: 0, vz: 0,
      hw: 0.48, hh: 0.95, hd: 0.48,
      yaw: -Math.PI / 2, // facing +X down the n-gon level!
      pitch: -0.04,
      grounded: false,
      coyote: 0,
      jumpBuf: 0,
      crouching: false,
      heldBody: null,
      grapplePoint: null,
      grappleLen: 0,
      weaponIdx: 0,
      fieldIdx: 0,
      ammo: WEAPONS.map((w) => w.ammoMax),
      fireCD: 0,
      hurtCD: 0,
      fieldActive: false,
    };

    // Input state
    this.keys = new Set();
    this.mouseDownL = false;
    this.mouseDownR = false;

    this._bindEvents();
    this.buildRunOrder();
    this.loadMap('initial', false);
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);

    // Helpful debug/test inspection handle
    window.__ngon3d = this;
  }

  _defaultStats() {
    return {
      health: 100,
      maxHealth: 100,
      energy: 100,
      maxEnergy: 100,
      energyRegen: 22,
      fireRateMul: 1,
      dmgMul: 1,
      jumpMul: 1,
      speedMul: 1,
      splashMul: 1,
      throwMul: 1,
      bonusBounces: 0,
      ammoMul: 1,
    };
  }

  buildRunOrder() {
    const pool = PLAYABLE_MAPS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const midSet = ['reservoir', 'factory', 'interferometer'];
    const mid = midSet[Math.floor(Math.random() * midSet.length)];
    this.runOrder = ['initial', ...pool.slice(0, 4), mid, 'reactor', 'subway', 'final'];
    this.runIndex = 0;
  }

  startNewRun() {
    sfx.unlock();
    this.stats = this._defaultStats();
    this.techs = [];
    this.kills = 0;
    this.levelsCleared = 0;
    this.player.ammo = WEAPONS.map((w) => w.ammoMax);
    this.player.weaponIdx = 0;
    this.player.fieldIdx = 0;
    this.buildRunOrder();
    this.loadMap(this.runOrder[0], true);
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.requestPointerLock();
  }

  jumpToMap(name) {
    sfx.unlock();
    if (!ALL_MAP_NAMES.includes(name)) return;
    this.stats.health = this.stats.maxHealth;
    this.stats.energy = this.stats.maxEnergy;
    this.player.ammo = WEAPONS.map((w) => Math.round(w.ammoMax * this.stats.ammoMul));
    this.loadMap(name, true);
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.requestPointerLock();
  }

  loadMap(name, announce = true) {
    // Cleanup old world & dynamic VFX
    if (this.world) this.scene.remove(this.world.group);
    for (const m of this.mobs) this.scene.remove(m.group);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const b of this.beams) this.scene.remove(b.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.mobs = [];
    this.projectiles = [];
    this.beams = [];
    this.particles = [];
    this.player.heldBody = null;
    this.player.grapplePoint = null;
    this.exitCooldown = 1.6;
    this.portalCD = 0;
    this.gravCD = 0;
    this.camRoll = 0;

    this.world = buildWorld(name, this.scene, this.expansion);

    // Place player cleanly at spawn facing toward exit
    const p = this.player;
    p.x = this.world.spawnPos.x;
    p.y = this.world.spawnPos.y + 0.8;
    p.z = 0;
    p.vx = 0; p.vy = 0; p.vz = 0;
    const dx = this.world.exitPos.x - p.x;
    p.yaw = dx >= 0 ? -Math.PI / 2 : Math.PI / 2;
    p.pitch = -0.05;
    p.grounded = false;

    // Spawn geometric n-gon enemies
    const scale = 1 + this.levelsCleared * 0.14;
    if (name === 'final') {
      const bossPos = new THREE.Vector3(
        (this.world.bounds.minX + this.world.bounds.maxX) * 0.5 + 8,
        this.world.spawnPos.y + 5.5,
        0
      );
      const boss = createMob(bossPos, 'boss', scale);
      this.scene.add(boss.group);
      this.mobs.push(boss);
    }

    const types = ['starter', 'shooter', 'laser', 'bomber'];
    const maxMobs = name === 'initial' ? 0 : (name === 'final' ? 4 : Math.min(11, Math.max(4, this.world.mobSpawns.length)));
    for (let i = 0; i < maxMobs; i++) {
      const sp = this.world.mobSpawns[i % this.world.mobSpawns.length];
      // Don't spawn directly on top of player
      const pos = sp.pos.clone();
      if (pos.distanceTo(this.world.spawnPos) < 6.5) pos.x += 9;
      const t = sp.kind === 'elite' ? 'laser' : types[i % types.length];
      const mob = createMob(pos, t, scale);
      this.scene.add(mob.group);
      this.mobs.push(mob);
    }

    this.ui.onMapLoaded(this.world.meta);
    if (announce) {
      this.ui.toast(`${this.world.meta.title.toUpperCase()} — ${this.world.meta.summary}`);
    }
  }

  requestPointerLock() {
    if (this.cameraMode !== '2.5D' && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock();
        if (res && res.catch) res.catch(() => {});
      } catch {
        // Ignore headless / sandbox pointer-lock denial
      }
    }
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.viewModel.group.visible = mode === '1P';
    this.avatar.group.visible = mode !== '1P';
    this.ui.toast(mode === '1P' ? 'First-Person Mode (V to switch)' : mode === '3P' ? 'Third-Person Mode (V to switch)' : '2.5D Classic Side View');
    this.ui.updateHud(this);
  }

  cycleCameraMode() {
    // V toggles directly between First-Person (1P) and Third-Person (3P)
    this.setCameraMode(this.cameraMode === '1P' ? '3P' : '1P');
  }

  setWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length) return;
    this.player.weaponIdx = idx;
    const w = WEAPONS[idx];
    this.viewModel.setWeapon(w.id);
    if (this.avatar.gunAccent) {
      this.avatar.gunAccent.material.color.setHex(w.color);
      this.avatar.gunAccent.material.emissive.setHex(w.color);
    }
    this.ui.updateHud(this);
  }

  setField(idx) {
    if (idx < 0 || idx >= FIELDS.length) return;
    if (this.player.heldBody) {
      this.player.heldBody.held = false;
      this.player.heldBody = null;
    }
    this.player.grapplePoint = null;
    this.player.fieldIdx = idx;
    this.ui.toast(`Field: ${FIELDS[idx].name}`);
    this.ui.updateHud(this);
  }

  toggleExpansion() {
    this.expansion = !this.expansion;
    this.loadMap(this.world.name, false);
    this.ui.toast(`3D Expansion: ${this.expansion ? 'ON' : 'CLASSIC EXTRUDE'}`);
  }

  toggleFreeFly() {
    this.freeFly = !this.freeFly;
    this.player.vy = 0;
    this.ui.toast(`Free-Fly Tour: ${this.freeFly ? 'ON (Space/C up/down)' : 'OFF'}`);
    this.ui.updateHud(this);
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    document.exitPointerLock?.();
    this.ui.onModeChange(this.mode);
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.requestPointerLock();
  }

  applyTech(tech) {
    tech.apply(this.stats);
    this.techs.push(tech.name);
    if (tech.id === 'supply') {
      this.player.ammo = WEAPONS.map((w) => Math.round(w.ammoMax * this.stats.ammoMul));
    }
    this.levelsCleared++;
    this.runIndex++;
    const nextName = this.runIndex < this.runOrder.length ? this.runOrder[this.runIndex] : 'final';
    this.loadMap(nextName, true);
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.requestPointerLock();
  }

  _triggerExit() {
    if (this.exitCooldown > 0) return;
    sfx.levelClear();
    if (this.world.name === 'final') {
      this.mode = 'win';
      document.exitPointerLock?.();
      this.ui.onModeChange(this.mode);
      return;
    }
    // Present 3 random n-gon tech upgrades!
    const shuffled = TECH_POOL.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    this.mode = 'tech';
    document.exitPointerLock?.();
    this.ui.showTechChoices(shuffled);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.mode === 'playing') e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'KeyM') {
        if (this.mode === 'playing') this.pause();
        else if (this.mode === 'paused') this.resume();
        return;
      }
      if (e.code === 'Escape' && this.mode === 'playing') {
        this.pause();
        return;
      }
      if (this.mode !== 'playing') return;

      this.keys.add(e.code);
      if (e.code === 'Space') this.player.jumpBuf = 0.14;
      if (e.code === 'KeyV') this.cycleCameraMode();
      if (e.code === 'KeyN') this.toggleFreeFly();
      if (e.code === 'KeyR') this.setField((this.player.fieldIdx + 1) % FIELDS.length);
      if (e.code === 'KeyQ') this.setWeapon((this.player.weaponIdx + WEAPONS.length - 1) % WEAPONS.length);
      if (e.code === 'KeyE') this.setWeapon((this.player.weaponIdx + 1) % WEAPONS.length);
      if (e.code === 'Digit1') this.setWeapon(0);
      if (e.code === 'Digit2') this.setWeapon(1);
      if (e.code === 'Digit3') this.setWeapon(2);
      if (e.code === 'Digit4') this.setWeapon(3);
      if (e.code === 'Digit5') this.setWeapon(4);
      if (e.code === 'Digit6') this.setWeapon(5);
      if (e.code === 'KeyF') this._onFieldPress();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') this._onFieldRelease();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      sfx.unlock();
      if (this.mode !== 'playing') return;
      if (document.pointerLockElement !== this.canvas && this.cameraMode !== '2.5D') {
        this.requestPointerLock();
      }
      if (e.button === 0) this.mouseDownL = true;
      if (e.button === 2) { this.mouseDownR = true; this._onFieldPress(); }
      this.dragLooking = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownL = false;
      if (e.button === 2) { this.mouseDownR = false; this._onFieldRelease(); }
      this.dragLooking = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing' || this.cameraMode === '2.5D') return;
      const sens = 0.0023;
      if (document.pointerLockElement === this.canvas) {
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - e.movementY * sens, -1.42, 1.42);
      } else if (this.dragLooking) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.player.yaw -= dx * sens * 1.4;
        this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sens * 1.4, -1.42, 1.42);
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'playing') return;
      const step = e.deltaY > 0 ? 1 : -1;
      this.setWeapon((this.player.weaponIdx + step + WEAPONS.length) % WEAPONS.length);
    }, { passive: true });
  }

  _getLookDir() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return dir.normalize();
  }

  _getEyePos() {
    const p = this.player;
    const eyeOff = (p.crouching ? 0.35 : 0.65) * this.world.gravityDir;
    return new THREE.Vector3(p.x, p.y + eyeOff, p.z);
  }

  _onFieldPress() {
    const f = FIELDS[this.player.fieldIdx].id;
    const p = this.player;
    if (f === 'emitter') {
      // Grab closest physics block in aim ray!
      const eye = this._getEyePos();
      const dir = this._getLookDir();
      const hit = raycastWorld(eye, dir, this.world, 15, []);
      if (hit && hit.kind === 'body') {
        p.heldBody = hit.target;
        p.heldBody.held = true;
        sfx.grab();
      }
    } else if (f === 'grapple') {
      const eye = this._getEyePos();
      const dir = this._getLookDir();
      const hit = raycastWorld(eye, dir, this.world, 46, []);
      if (hit) {
        p.grapplePoint = hit.point.clone();
        p.grappleLen = Math.max(2.5, hit.t * 0.88);
        sfx.grab();
      }
    } else if (f === 'time') {
      sfx.timeShift(true);
    }
    p.fieldActive = true;
  }

  _onFieldRelease() {
    const f = FIELDS[this.player.fieldIdx].id;
    const p = this.player;
    if (f === 'emitter' && p.heldBody) {
      const dir = this._getLookDir();
      const force = 26 * this.stats.throwMul;
      p.heldBody.vx = dir.x * force + p.vx * 0.3;
      p.heldBody.vy = dir.y * force + p.vy * 0.3;
      p.heldBody.vz = dir.z * force + p.vz * 0.3;
      p.heldBody.held = false;
      p.heldBody = null;
      sfx.throwBlock();
    } else if (f === 'grapple') {
      p.grapplePoint = null;
    } else if (f === 'time') {
      sfx.timeShift(false);
    }
    p.fieldActive = false;
  }

  _spawnParticles(pos, color, count = 8, speed = 8) {
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * speed * 2, (Math.random() - 0.2) * speed * 1.8, (Math.random() - 0.5) * speed * 2),
        life: 0.35 + Math.random() * 0.35,
      });
    }
  }

  _spawnBeam(a, b, color = 0xef4444, radius = 0.06, life = 0.11) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.05) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 })
    );
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(mesh);
    this.beams.push({ mesh, life, maxLife: life });
  }

  _fireWeapon() {
    const p = this.player;
    const w = WEAPONS[p.weaponIdx];
    if (p.fireCD > 0 || p.ammo[p.weaponIdx] < w.cost) return;

    p.ammo[p.weaponIdx] = Math.max(0, p.ammo[p.weaponIdx] - w.cost);
    p.fireCD = w.cooldown / this.stats.fireRateMul;
    this.recoil = Math.min(0.22, this.recoil + 0.09);
    if (this.cameraMode === '1P') this.viewModel.flash(w.id === 'nail' || w.id === 'shotgun' ? 0xfff3c4 : w.color);

    const origin = this._getEyePos();
    const baseDir = this._getLookDir();
    origin.addScaledVector(baseDir, 0.8);

    const dmg = w.damage * this.stats.dmgMul;

    if (w.id === 'nail') {
      sfx.nail();
      const d = baseDir.clone().add(new THREE.Vector3((Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread)).normalize();
      this._spawnProjectile(origin, d.multiplyScalar(w.speed), { type: 'nail', damage: dmg, color: 0x1e293b, radius: 0.11, life: 2.2 });
    } else if (w.id === 'shotgun') {
      sfx.shotgun();
      for (let i = 0; i < w.pellets; i++) {
        const d = baseDir.clone().add(new THREE.Vector3((Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread)).normalize();
        this._spawnProjectile(origin, d.multiplyScalar(w.speed), { type: 'pellet', damage: dmg, color: 0x334155, radius: 0.09, life: 0.9 });
      }
      // Subtle shotgun kickback
      p.vx -= baseDir.x * 2.4;
      p.vy -= baseDir.y * 1.4;
      p.vz -= baseDir.z * 2.4;
    } else if (w.id === 'superball') {
      sfx.superball();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'superball', damage: dmg, color: 0x0ea5e9, radius: 0.28, life: 4.5, bounces: w.bounces + this.stats.bonusBounces,
      });
    } else if (w.id === 'wave') {
      sfx.wave();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'wave', damage: dmg, color: 0x06b6d4, radius: 0.85, life: 1.6, pierce: true,
      });
    } else if (w.id === 'missile') {
      sfx.missile();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'missile', damage: dmg, color: 0xf97316, radius: 0.24, life: 3.5, splash: w.splash * this.stats.splashMul,
      });
    } else if (w.id === 'laser') {
      sfx.laser();
      // Recursive mirror-reflecting laser beam (up to 4 reflections!)
      let curOrig = origin.clone();
      let curDir = baseDir.clone();
      for (let bounce = 0; bounce < 4; bounce++) {
        const hit = raycastWorld(curOrig, curDir, this.world, 95, this.mobs);
        const endPt = hit ? hit.point : curOrig.clone().addScaledVector(curDir, 95);
        this._spawnBeam(curOrig, endPt, 0xef4444, 0.075, 0.09);
        if (!hit) break;
        if (hit.kind === 'mob') {
          this._damageMob(hit.target, dmg, curDir.clone().multiplyScalar(5));
          this._spawnParticles(hit.point, 0xef4444, 4, 5);
          break;
        }
        if (hit.kind === 'body') {
          hit.target.vx += curDir.x * 1.4;
          hit.target.vy += curDir.y * 1.4;
          hit.target.vz += curDir.z * 1.4;
          this._spawnParticles(hit.point, 0xfbbf24, 3, 4);
          break;
        }
        if (hit.kind === 'mirror') {
          curDir.reflect(hit.normal).normalize();
          curOrig = hit.point.clone().addScaledVector(hit.normal, 0.08);
          this._spawnParticles(hit.point, 0x67e8f9, 3, 4);
          continue;
        }
        this._spawnParticles(hit.point, 0xef4444, 2, 3);
        break;
      }
    }
  }

  _spawnProjectile(pos, vel, opts) {
    const geom = opts.type === 'wave'
      ? new THREE.TorusGeometry(0.75, 0.14, 8, 22)
      : new THREE.SphereGeometry(opts.radius, 10, 10);
    const mat = new THREE.MeshBasicMaterial({ color: opts.color });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(pos);
    if (opts.type === 'wave') mesh.lookAt(pos.clone().add(vel));
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      pos: mesh.position,
      vel: vel.clone(),
      radius: opts.radius,
      damage: opts.damage,
      life: opts.life,
      bounces: opts.bounces || 0,
      pierce: !!opts.pierce,
      splash: opts.splash || 0,
      fromMob: !!opts.fromMob,
      type: opts.type,
    });
  }

  _damageMob(mob, amount, knock) {
    if (!mob.alive) return;
    mob.hp -= amount;
    mob.flashTimer = 0.09;
    mob.mat.emissive.setHex(0xffffff);
    mob.mat.emissiveIntensity = 0.85;
    if (knock) mob.vel.addScaledVector(knock, mob.isBoss ? 0.15 : 0.7);
    sfx.hit();

    if (mob.isBoss && mob.hp < mob.maxHp * 0.5 && mob.phase === 1) {
      mob.phase = 2;
      mob.speed *= 1.35;
      this.ui.toast('BOSS PHASE II — OVERLOAD!');
      this._spawnParticles(mob.pos, 0x22d3ee, 24, 16);
    }

    if (mob.hp <= 0) {
      mob.alive = false;
      this.kills++;
      this._spawnParticles(mob.pos, mob.isBoss ? 0x06b6d4 : 0xef4444, mob.isBoss ? 36 : 14, mob.isBoss ? 18 : 11);
      this.scene.remove(mob.group);
      sfx.mobDeath();
      // Small health/energy siphon reward on kill
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + (mob.isBoss ? 30 : 4));
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + 12);
    }
  }

  _damagePlayer(amount) {
    if (this.player.hurtCD > 0 || this.freeFly || this.mode !== 'playing') return;
    this.stats.health -= amount;
    this.player.hurtCD = 0.42;
    this.damageFlash = 0.38;
    sfx.hurt();
    if (this.stats.health <= 0) {
      this.stats.health = 0;
      this.mode = 'dead';
      document.exitPointerLock?.();
      this.ui.onModeChange(this.mode);
    }
  }

  _stepWorld(dt, timeScale) {
    const w = this.world;
    const t = this.elapsed;
    const sdt = dt * timeScale;

    for (const cb of w.updateCallbacks) cb(sdt, t);

    // Movers & subway trains
    for (const mv of w.movers) {
      const prevX = mv.solid.x;
      const offset = Math.sin(t * (mv.speed / mv.travel) + mv.phase) * mv.travel * mv.dir;
      const nx = mv.baseX + offset;
      mv.solid.vx = dt > 1e-4 ? (nx - prevX) / dt : 0;
      mv.solid.x = nx;
      mv.solid.mesh.position.x = nx;
      if (mv.isTrain && Math.abs(mv.solid.x - this.player.x) < 12 && Math.random() < 0.012) {
        sfx.train();
      }
    }

    // Elevators
    for (const el of w.elevators) {
      const prevY = el.solid.y;
      const frac = 0.5 + 0.5 * Math.sin(t * el.speed * timeScale + el.phase);
      const ny = THREE.MathUtils.lerp(el.minY, el.maxY, frac);
      el.solid.vy = dt > 1e-4 ? (ny - prevY) / dt : 0;
      el.solid.y = ny;
      el.solid.mesh.position.y = ny;
    }

    // Rotors & Spinners
    for (const rt of w.rotors) {
      rt.angle += rt.av * sdt;
      rt.mesh.rotation.z = rt.angle;
    }

    // Buttons (checked by player OR dynamic physics blocks!)
    const pBox = this.player;
    for (const bt of w.buttons) {
      bt.wasPressed = bt.pressed;
      let pressed = false;
      if (Math.abs(pBox.x - bt.x) < bt.w * 0.55 && Math.abs(pBox.y - bt.y) < 1.35 && Math.abs(pBox.z - bt.z) < bt.d * 0.55) {
        pressed = true;
      }
      if (!pressed) {
        for (const b of w.bodies) {
          if (Math.abs(b.x - bt.x) < bt.w * 0.55 && Math.abs(b.y - bt.y) < 1.5 && Math.abs(b.z - bt.z) < bt.d * 0.55) {
            pressed = true;
            break;
          }
        }
      }
      bt.pressed = pressed;
      bt.mesh.position.y = bt.baseY + (pressed ? (bt.inverted ? 0.14 : -0.14) : 0);
      bt.mat.color.set(pressed ? 0x10b981 : bt.origColor);
      bt.mat.emissive.set(pressed ? 0x059669 : bt.origColor);

      if (pressed && !bt.wasPressed) {
        sfx.button(true);
        // Special map button quirks!
        if (w.name === 'factory' && !w.powerRestored) {
          w.powerRestored = true;
          if (w.darkWingLight) w.darkWingLight.intensity = 45;
          if (w.darkWingCover) w.darkWingCover.visible = false;
          this.ui.toast('POWER RESTORED — EAST WING ONLINE');
        } else if (w.name === 'HVAC') {
          w.windFlipped = !w.windFlipped;
          this.ui.toast(`HVAC FLOW REVERSED (${w.windFlipped ? 'REVERSE' : 'NORMAL'})`);
        } else if (w.name === 'gravitron' && this.gravCD <= 0) {
          w.gravityDir *= -1;
          this.gravCD = 0.7;
          sfx.gravFlip();
          this.ui.toast(`GRAVITY ${w.gravityDir < 0 ? 'INVERTED' : 'NORMAL'}`);
        }
      }
    }

    // Doors respond smoothly to linked buttons
    for (const dr of w.doors) {
      const btn = dr.linkedButton >= 0 ? w.buttons[dr.linkedButton] : null;
      const shouldOpen = dr.alwaysOpen ? true : (btn ? btn.pressed : false);
      if (shouldOpen && !dr.isOpen) { dr.isOpen = true; sfx.door(); }
      const target = shouldOpen ? 1 : 0;
      dr.progress = THREE.MathUtils.lerp(dr.progress, target, Math.min(1, sdt * 4.5));
      const ny = THREE.MathUtils.lerp(dr.closedY, dr.openY, dr.progress);
      dr.solid.y = ny;
      dr.solid.mesh.position.y = ny;
    }

    // Boost pads
    for (const bs of w.boosts) {
      bs.cooldown = Math.max(0, bs.cooldown - dt);
      bs.ring.position.y = bs.baseY + 0.8 + ((t * 2.4) % 1.4);
      bs.ring.material.opacity = 1 - ((t * 2.4) % 1.4) / 1.4;
      if (bs.cooldown <= 0 && Math.hypot(pBox.x - bs.x, pBox.z - bs.z) < bs.r && Math.abs(pBox.y - bs.y) < 1.8) {
        pBox.vy = bs.vy * w.gravityDir;
        pBox.vx += bs.vx * 0.45;
        pBox.grounded = false;
        bs.cooldown = 0.35;
        sfx.boost();
        this._spawnParticles(new THREE.Vector3(bs.x, bs.y + 0.5, bs.z), 0x38bdf8, 8, 7);
      }
    }

    // Wind / HVAC zones
    const windSign = w.windFlipped ? -1 : 1;
    for (const wd of w.winds) {
      const vx = wd.vx * windSign;
      const vy = wd.vy * windSign;
      for (const s of wd.streaks) {
        s.position.x += vx * sdt * 0.45;
        s.position.y += vy * sdt * 0.45;
        if (Math.abs(s.position.x - wd.x) > wd.w * 0.5) s.position.x = wd.x - Math.sign(vx || 1) * wd.w * 0.45;
        if (Math.abs(s.position.y - wd.y) > wd.h * 0.5) s.position.y = wd.y - Math.sign(vy || 1) * wd.h * 0.45;
      }
      if (Math.abs(pBox.x - wd.x) < wd.w * 0.5 && Math.abs(pBox.y - wd.y) < wd.h * 0.5 && Math.abs(pBox.z - wd.z) < wd.d * 0.5) {
        pBox.vx += vx * sdt * 2.2;
        pBox.vy += vy * sdt * 2.4;
      }
      for (const b of w.bodies) {
        if (Math.abs(b.x - wd.x) < wd.w * 0.5 && Math.abs(b.y - wd.y) < wd.h * 0.5) {
          b.vx += vx * sdt * 2.4;
          b.vy += vy * sdt * 2.6;
        }
      }
    }

    // Vanish platforms
    for (const vn of w.vanishes) {
      if (vn.state === 'fading') {
        vn.timer += sdt;
        vn.mat.opacity = Math.max(0.08, 0.88 * (1 - vn.timer / 0.85));
        if (vn.timer >= 0.85) {
          vn.state = 'gone';
          vn.timer = 0;
          vn.solid.active = false;
          vn.solid.mesh.visible = false;
        }
      } else if (vn.state === 'gone') {
        vn.timer += sdt;
        if (vn.timer >= 3.2) {
          vn.state = 'solid';
          vn.timer = 0;
          vn.solid.active = true;
          vn.solid.mesh.visible = true;
          vn.mat.opacity = 0.88;
        }
      }
    }

    // Hazards + furnace cycling + rising fluid on reservoir/final
    for (const hz of w.hazards) {
      hz.tex.offset.x += sdt * 0.14;
      if (hz.isCycle) {
        hz.isOn = Math.sin(t * 1.1 + hz.cyclePhase) > -0.1;
        hz.mat.opacity = hz.isOn ? 0.86 : 0.14;
        hz.mat.emissiveIntensity = hz.isOn ? 0.9 : 0.08;
      }
      if (hz.isOn && Math.abs(pBox.x - hz.x) < hz.w * 0.5 && Math.abs(pBox.y - hz.y) < hz.h * 0.5 + 0.4 && Math.abs(pBox.z - hz.z) < hz.d * 0.5) {
        this._damagePlayer(18);
      }
    }

    if (w.risingFluid) {
      const rf = w.risingFluid;
      rf.mesh.position.y = Math.min(rf.maxY, rf.mesh.position.y + rf.speed * sdt);
      rf.surfaceY = rf.mesh.position.y + 7;
      if (pBox.y - pBox.hh < rf.surfaceY && !this.freeFly) {
        this._damagePlayer(14);
        pBox.vy += 20 * sdt; // buoyant push
      }
    }

    // Drips
    for (const drp of w.drips) {
      if (drp.delay > 0) { drp.delay -= sdt; continue; }
      drp.vy -= 18 * sdt;
      drp.y += drp.vy * sdt;
      if (drp.y < drp.yMin) {
        drp.y = drp.yMax;
        drp.vy = 0;
        drp.delay = drp.period;
      }
      drp.mesh.position.y = drp.y;
    }

    // Portals
    this.portalCD = Math.max(0, this.portalCD - dt);
    if (this.portalCD <= 0) {
      for (const pt of w.portals) {
        const dA = Math.hypot(pBox.x - pt.a.x, pBox.y - pt.a.y);
        const dB = Math.hypot(pBox.x - pt.b.x, pBox.y - pt.b.y);
        if (dA < pt.r) {
          pBox.x = pt.b.x; pBox.y = pt.b.y + 0.5;
          this.portalCD = 0.9;
          sfx.portal();
          this._spawnParticles(pt.b, 0xf97316, 12, 8);
          break;
        } else if (dB < pt.r) {
          pBox.x = pt.a.x; pBox.y = pt.a.y + 0.5;
          this.portalCD = 0.9;
          sfx.portal();
          this._spawnParticles(pt.a, 0x0ea5e9, 12, 8);
          break;
        }
      }
    }

    // Gravitron columns flip gravity on touch!
    this.gravCD = Math.max(0, this.gravCD - dt);
    if (this.gravCD <= 0) {
      for (const gc of w.gravColumns) {
        gc.mat.opacity = 0.14 + 0.14 * Math.abs(Math.sin(t * 3));
        if (Math.abs(pBox.x - gc.x) < gc.w * 0.45 && Math.abs(pBox.y) < gc.h * 0.5) {
          w.gravityDir *= -1;
          this.gravCD = 1.0;
          pBox.vy *= 0.2;
          sfx.gravFlip();
          this.ui.toast(`GRAVITY ${w.gravityDir < 0 ? 'INVERTED' : 'NORMAL'}`);
          break;
        }
      }
    }

    // Power-ups bobbing & collection
    for (const pu of w.powerUps) {
      if (pu.collected) continue;
      pu.mesh.rotation.y += dt * 2.0;
      pu.mesh.position.y = pu.baseY + Math.sin(t * 3 + pu.baseY) * 0.28;
      if (pu.pos.distanceTo(new THREE.Vector3(pBox.x, pBox.y, pBox.z)) < 1.9) {
        pu.collected = true;
        pu.mesh.visible = false;
        sfx.pickup();
        if (pu.type === 'heal') {
          this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 35);
          this.ui.toast('+35 HEALTH');
        } else {
          this.player.ammo = WEAPONS.map((wp, i) => Math.min(Math.round(wp.ammoMax * this.stats.ammoMul), this.player.ammo[i] + Math.round(wp.ammoMax * 0.45)));
          this.ui.toast('AMMO REPLENISHED');
        }
      }
    }

    // Exit portal pulse & check
    if (w.exitVisual) {
      w.exitVisual.ring.rotation.z += dt * 1.4;
      w.exitVisual.field.material.opacity = 0.24 + 0.14 * Math.sin(t * 4);
    }
    this.exitCooldown = Math.max(0, this.exitCooldown - dt);
    if (this.exitCooldown <= 0 && this.mode === 'playing') {
      const distExit = Math.hypot(pBox.x - w.exitPos.x, pBox.y - (w.exitPos.y + 1.4), pBox.z - w.exitPos.z);
      if (distExit < 2.65) {
        this._triggerExit();
      }
    }

    // Dynamic physics blocks simulation + fizzlers
    for (const b of w.bodies) {
      if (!b.active) continue;
      if (b.held) {
        const holdTarget = this._getEyePos().addScaledVector(this._getLookDir(), 4.2);
        b.vx = (holdTarget.x - b.x) * 14;
        b.vy = (holdTarget.y - b.y) * 14;
        b.vz = (holdTarget.z - b.z) * 14;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
      } else {
        b.vy -= w.gravityBase * w.gravityDir * sdt;
        b.vx *= Math.pow(0.28, sdt);
        b.vz *= Math.pow(0.28, sdt);
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.z += b.vz * sdt;
        const bEnt = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, hw: b.w * 0.5, hh: b.h * 0.5, hd: b.d * 0.5 };
        resolveWorldCollisions(bEnt, w, { gravDir: w.gravityDir, stepUp: 0.1 });
        b.x = bEnt.x; b.y = bEnt.y; b.z = bEnt.z;
        b.vx = bEnt.vx; b.vy = bEnt.vy; b.vz = bEnt.vz;
      }
      b.mesh.position.set(b.x, b.y, b.z);

      // Fizzlers dissolve loose blocks
      for (const fz of w.fizzlers) {
        if (distToSegment3D(new THREE.Vector3(b.x, b.y, b.z), fz.p1, fz.p2) < fz.r + 0.6) {
          this._spawnParticles(new THREE.Vector3(b.x, b.y, b.z), 0x22d3ee, 10, 7);
          sfx.fizzle();
          b.x = b.home.x; b.y = b.home.y + 1; b.z = b.home.z;
          b.vx = 0; b.vy = 0; b.vz = 0;
          if (b.held) { b.held = false; this.player.heldBody = null; }
        }
      }
      // Respawn blocks that fall out of world
      if (b.y < w.bounds.minY - 35 || b.y > w.bounds.maxY + 45) {
        b.x = b.home.x; b.y = b.home.y + 1; b.z = b.home.z;
        b.vx = 0; b.vy = 0; b.vz = 0;
      }
    }
  }

  _stepPlayer(dt) {
    const p = this.player;
    const w = this.world;

    // Arrow key yaw assist (great for trackpads/accessibility/testing)
    if (this.keys.has('ArrowLeft')) p.yaw += dt * 2.1;
    if (this.keys.has('ArrowRight')) p.yaw -= dt * 2.1;
    if (this.keys.has('ArrowUp')) p.pitch = THREE.MathUtils.clamp(p.pitch + dt * 1.6, -1.3, 1.3);
    if (this.keys.has('ArrowDown')) p.pitch = THREE.MathUtils.clamp(p.pitch - dt * 1.6, -1.3, 1.3);

    p.fireCD = Math.max(0, p.fireCD - dt);
    p.hurtCD = Math.max(0, p.hurtCD - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);

    // Crouch
    p.crouching = this.keys.has('KeyC') || this.keys.has('ControlLeft');
    p.hh = p.crouching ? 0.58 : 0.95;

    // Horizontal input
    let ix = 0, iz = 0;
    if (this.cameraMode === '2.5D') {
      if (this.keys.has('KeyA')) ix -= 1;
      if (this.keys.has('KeyD')) ix += 1;
      if (this.keys.has('KeyW')) iz -= 1;
      if (this.keys.has('KeyS')) iz += 1;
    } else {
      const fwd = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
      const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      if (this.keys.has('KeyW')) { ix += fwd.x; iz += fwd.z; }
      if (this.keys.has('KeyS')) { ix -= fwd.x; iz -= fwd.z; }
      if (this.keys.has('KeyD')) { ix += right.x; iz += right.z; }
      if (this.keys.has('KeyA')) { ix -= right.x; iz -= right.z; }
    }
    const len = Math.hypot(ix, iz);
    if (len > 0) { ix /= len; iz /= len; }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = (sprint ? 16.5 : 12.2) * (p.crouching ? 0.62 : 1) * this.stats.speedMul;

    if (this.freeFly) {
      const flySpeed = sprint ? 32 : 18;
      p.vx = ix * flySpeed;
      p.vz = iz * flySpeed;
      p.vy = (this.keys.has('Space') ? 1 : 0) * flySpeed - (p.crouching ? 1 : 0) * flySpeed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      return;
    }

    const accel = p.grounded ? 68 : 28;
    p.vx += (ix * maxSpeed - p.vx) * Math.min(1, accel * dt);
    p.vz += (iz * maxSpeed - p.vz) * Math.min(1, accel * dt);

    // Active Field energy drain/regen
    const fieldId = FIELDS[p.fieldIdx].id;
    const usingField = this.mouseDownR || this.keys.has('KeyF');
    let timeScale = 1;
    this.shieldMesh.visible = false;
    this.fieldLine.visible = false;
    this.grappleLine.visible = false;

    if (usingField && this.stats.energy > 1) {
      if (fieldId === 'time') {
        timeScale = 0.28;
        this.stats.energy = Math.max(0, this.stats.energy - 28 * dt);
      } else if (fieldId === 'negmass') {
        p.vy += w.gravityBase * 1.65 * w.gravityDir * dt;
        p.vy = THREE.MathUtils.clamp(p.vy, -14, 14);
        this.stats.energy = Math.max(0, this.stats.energy - 24 * dt);
      } else if (fieldId === 'wave') {
        this.shieldMesh.visible = true;
        this.shieldMesh.position.set(p.x, p.y, p.z);
        this.shieldMesh.rotation.y += dt * 2.5;
        this.stats.energy = Math.max(0, this.stats.energy - 22 * dt);
        // Push nearby mobs away!
        for (const m of this.mobs) {
          if (!m.alive) continue;
          const d = m.pos.distanceTo(this.shieldMesh.position);
          if (d < 4.5) {
            const away = m.pos.clone().sub(this.shieldMesh.position).normalize();
            m.vel.addScaledVector(away, 25 * dt);
          }
        }
      } else if (fieldId === 'emitter' && p.heldBody) {
        this.fieldLine.visible = true;
        const eye = this._getEyePos().add(new THREE.Vector3(0, -0.25, 0));
        this.fieldLineGeo.setFromPoints([eye, new THREE.Vector3(p.heldBody.x, p.heldBody.y, p.heldBody.z)]);
        this.stats.energy = Math.max(0, this.stats.energy - 12 * dt);
      } else if (fieldId === 'grapple' && p.grapplePoint) {
        this.grappleLine.visible = true;
        this.grappleLineGeo.setFromPoints([new THREE.Vector3(p.x, p.y, p.z), p.grapplePoint]);
        const toPt = p.grapplePoint.clone().sub(new THREE.Vector3(p.x, p.y, p.z));
        const d = toPt.length();
        if (d > 2.2) {
          toPt.normalize();
          p.vx += toPt.x * 38 * dt;
          p.vy += toPt.y * 38 * dt;
          p.vz += toPt.z * 38 * dt;
        }
        this.stats.energy = Math.max(0, this.stats.energy - 10 * dt);
      }
    } else {
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + this.stats.energyRegen * dt);
    }

    sfx.setTimeScale(timeScale);

    // Gravity
    p.vy -= w.gravityBase * w.gravityDir * dt * (timeScale < 1 ? 0.85 : 1);

    // Jump with coyote time & jump buffer
    if (p.jumpBuf > 0 && p.coyote > 0) {
      p.vy = 14.2 * this.stats.jumpMul * w.gravityDir;
      p.grounded = false;
      p.coyote = 0;
      p.jumpBuf = 0;
      sfx.jump();
    }

    // Move & resolve collisions against world
    const wasGrounded = p.grounded;
    const preVy = p.vy;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    const col = resolveWorldCollisions(p, w, {
      gravDir: w.gravityDir,
      stepUp: 0.45,
      onTouchSolid: (s) => {
        if (s.isVanish) {
          const vn = w.vanishes.find((v) => v.solid === s);
          if (vn && vn.state === 'solid') vn.state = 'fading';
        }
      },
    });
    p.grounded = col.grounded;
    if (col.grounded) {
      p.coyote = 0.14;
      p.x += col.carryX * dt;
      p.y += col.carryY * dt;
      if (!wasGrounded && Math.abs(preVy) > 5) sfx.land(Math.min(1, Math.abs(preVy) / 22));
    }

    // Player pushes dynamic blocks gently
    for (const b of w.bodies) {
      if (b.held) continue;
      const dx = b.x - p.x, dy = b.y - p.y, dz = b.z - p.z;
      const ox = b.w * 0.5 + p.hw - Math.abs(dx);
      const oy = b.h * 0.5 + p.hh - Math.abs(dy);
      const oz = b.d * 0.5 + p.hd - Math.abs(dz);
      if (ox > 0 && oy > 0 && oz > 0) {
        if (oy < ox && oy < oz && dy < 0) {
          // Player standing ON TOP of physics block!
          p.y += oy;
          p.grounded = true;
          p.coyote = 0.14;
          if (p.vy < 0) p.vy = 0;
        } else {
          const push = Math.min(ox, oz) * 0.5;
          if (ox < oz) {
            const s = dx >= 0 ? 1 : -1;
            b.x += s * push; b.vx += s * 4.5 * dt * 10;
            p.x -= s * push * 0.5;
          } else {
            const s = dz >= 0 ? 1 : -1;
            b.z += s * push; b.vz += s * 4.5 * dt * 10;
            p.z -= s * push * 0.5;
          }
        }
      }
    }

    // Map laser damage check
    for (const ls of w.lasers) {
      if (!ls.isOn) continue;
      if (distToSegment3D(new THREE.Vector3(p.x, p.y, p.z), ls.p1, ls.p2) < 0.72) {
        this._damagePlayer(16);
      }
    }

    // Fall mode wraparound OR respawn safety
    if (p.y < w.bounds.minY - 22) {
      if (w.fallMode === 'position' || w.name === 'chute') {
        p.y = w.bounds.maxY + 2;
        p.vy = Math.max(-24, p.vy);
      } else {
        this._damagePlayer(12);
        p.x = w.spawnPos.x;
        p.y = w.spawnPos.y + 1.2;
        p.z = 0;
        p.vx = 0; p.vy = 0; p.vz = 0;
      }
    } else if (p.y > w.bounds.maxY + 30 && w.gravityDir < 0) {
      p.y = w.bounds.minY + 3;
      p.vy = 0;
    }

    if (this.mouseDownL) this._fireWeapon();
    return timeScale;
  }

  _stepMobs(dt) {
    const pPos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    for (const m of this.mobs) {
      if (!m.alive) continue;
      if (m.flashTimer > 0) {
        m.flashTimer -= dt;
        if (m.flashTimer <= 0) {
          m.mat.emissive.setHex(0x000000);
          m.mat.emissiveIntensity = 0;
        }
      }

      const toPlayer = pPos.clone().sub(m.pos);
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(1, 0, 0);

      m.body.rotation.y += dt * (m.isBoss ? 0.8 : 1.5);
      m.body.rotation.x += dt * (m.type === 'starter' ? 1.8 : 0.4);
      for (let i = 0; i < m.shieldRings.length; i++) {
        m.shieldRings[i].rotation.y += dt * (1.2 + i * 0.4);
        m.shieldRings[i].rotation.z -= dt * (0.6 + i * 0.25);
      }

      if (m.hovering) {
        const targetY = pPos.y + (m.isBoss ? 3.5 : 1.8) + Math.sin(this.elapsed * 2 + m.baseY) * 1.1;
        m.vel.y += (targetY - m.pos.y) * 2.8 * dt;
        if (dist > (m.isBoss ? 12 : 9) && dist < 48) {
          m.vel.x += dir.x * m.speed * dt;
          m.vel.z += dir.z * m.speed * dt;
        }
      } else {
        m.vel.y -= this.world.gravityBase * dt;
        if (dist > 2.2 && dist < 44) {
          m.vel.x += dir.x * m.speed * 1.4 * dt;
          m.vel.z += dir.z * m.speed * 1.4 * dt;
        }
      }

      m.vel.multiplyScalar(Math.pow(0.25, dt));
      m.pos.addScaledVector(m.vel, dt);

      const mEnt = { x: m.pos.x, y: m.pos.y, z: m.pos.z, vx: m.vel.x, vy: m.vel.y, vz: m.vel.z, hw: m.radius, hh: m.radius, hd: m.radius };
      resolveWorldCollisions(mEnt, this.world, { gravDir: 1, stepUp: 0.35 });
      m.pos.set(mEnt.x, mEnt.y, mEnt.z);
      m.vel.set(mEnt.vx, mEnt.vy, mEnt.vz);

      // Melee contact damage
      if (dist < m.radius + 1.05) {
        this._damagePlayer(m.type === 'bomber' ? 22 : 12);
        m.vel.addScaledVector(dir, -10);
      }

      // Ranged attacks
      m.attackTimer -= dt;
      if (m.attackTimer <= 0 && dist < 42) {
        if (m.isBoss) {
          m.attackTimer = m.phase === 2 ? 0.9 : 1.45;
          const count = m.phase === 2 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const spread = (i - (count - 1) / 2) * 0.16;
            const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
            this._spawnProjectile(m.pos.clone().addScaledVector(d, 2.8), d.multiplyScalar(19), {
              type: 'mob', damage: 14, color: 0x06b6d4, radius: 0.35, life: 3.4, fromMob: true,
            });
          }
        } else if (m.type === 'shooter' || m.type === 'laser') {
          m.attackTimer = m.type === 'laser' ? 2.1 : 1.85;
          this._spawnProjectile(m.pos.clone().addScaledVector(dir, 1.1), dir.clone().multiplyScalar(20), {
            type: 'mob', damage: 10, color: 0xef4444, radius: 0.24, life: 3.0, fromMob: true,
          });
        } else {
          m.attackTimer = 2.0;
        }
      }
    }
  }

  _stepProjectiles(dt) {
    const pPos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const stepLen = pr.vel.length() * dt;
      const dir = pr.vel.clone().normalize();
      if (!pr.fromMob) {
        const hit = raycastWorld(pr.pos, dir, this.world, stepLen + pr.radius, this.mobs);
        if (hit) {
          if (hit.kind === 'mob') {
            this._damageMob(hit.target, pr.damage, pr.vel.clone().multiplyScalar(0.18));
            if (pr.splash) this._explode(hit.point, pr.splash, pr.damage);
            if (!pr.pierce) { this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue; }
          } else if (hit.kind === 'body') {
            hit.target.vx += dir.x * 7; hit.target.vy += dir.y * 5 + 2; hit.target.vz += dir.z * 7;
            if (pr.splash) this._explode(hit.point, pr.splash, pr.damage);
            if (pr.bounces > 0) {
              pr.vel.reflect(hit.normal).multiplyScalar(0.95);
              pr.bounces--; sfx.bounce();
            } else {
              this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
            }
          } else if (pr.bounces > 0 || hit.kind === 'mirror') {
            pr.vel.reflect(hit.normal).multiplyScalar(0.97);
            pr.pos.copy(hit.point).addScaledVector(hit.normal, pr.radius + 0.05);
            pr.bounces = Math.max(0, pr.bounces - 1);
            sfx.bounce();
            this._spawnParticles(hit.point, 0x7dd3fc, 4, 5);
            continue;
          } else {
            if (pr.splash) this._explode(hit.point, pr.splash, pr.damage);
            else this._spawnParticles(hit.point, pr.type === 'nail' ? 0x64748b : 0x06b6d4, 3, 4);
            this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
          }
        }
      } else {
        // Enemy bolt vs player & standing wave shield!
        if (this.shieldMesh.visible && pr.pos.distanceTo(pPos) < 2.9) {
          pr.fromMob = false;
          pr.vel.negate().multiplyScalar(1.3);
          pr.mesh.material.color.setHex(0x06b6d4);
          sfx.bounce();
          continue;
        }
        if (pr.pos.distanceTo(pPos) < 1.15) {
          this._damagePlayer(pr.damage);
          this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
        }
        const hit = raycastWorld(pr.pos, dir, this.world, stepLen + pr.radius, []);
        if (hit) {
          this._spawnParticles(hit.point, 0xef4444, 3, 4);
          this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
        }
      }

      pr.pos.addScaledVector(pr.vel, dt);
      if (pr.type === 'wave') {
        pr.mesh.scale.addScalar(dt * 2.2);
      }
    }
  }

  _explode(center, radius, damage) {
    sfx.explode();
    this._spawnParticles(center, 0xf97316, 18, 14);
    for (const m of this.mobs) {
      if (!m.alive) continue;
      const d = m.pos.distanceTo(center);
      if (d < radius) {
        const away = m.pos.clone().sub(center).normalize();
        this._damageMob(m, damage * (1 - d / (radius * 1.4)), away.multiplyScalar(18));
      }
    }
    for (const b of this.world.bodies) {
      const d = Math.hypot(b.x - center.x, b.y - center.y, b.z - center.z);
      if (d < radius && d > 0.1) {
        const f = (1 - d / radius) * 20;
        b.vx += ((b.x - center.x) / d) * f;
        b.vy += ((b.y - center.y) / d) * f + 6;
        b.vz += ((b.z - center.z) / d) * f;
      }
    }
  }

  _stepVFX(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.beams.splice(i, 1);
      } else {
        b.mesh.material.opacity = b.life / b.maxLife;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      } else {
        pt.vel.y -= 16 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 2));
      }
    }
  }

  _updateCamera(dt) {
    const p = this.player;
    const w = this.world;

    if (this.mode === 'title') {
      this.viewModel.group.visible = false;
      this.avatar.group.visible = true;
      this.avatar.group.position.set(p.x, p.y, p.z);
      if (!this.prefersReducedMotion) this.titleAngle += dt * 0.14;
      const cx = (w.bounds.minX + w.bounds.maxX) * 0.45;
      const cy = p.y + 4.5;
      this.camera.position.set(cx + Math.sin(this.titleAngle) * 28, cy + 5.5, Math.cos(this.titleAngle) * 26);
      this.camera.lookAt(cx, p.y + 1.5, 0);
      return;
    }

    // Smooth camera roll on gravity flip!
    const targetRoll = w.gravityDir < 0 ? Math.PI : 0;
    this.camRoll = THREE.MathUtils.lerp(this.camRoll, targetRoll, Math.min(1, dt * 6));

    // Update articulated 3D avatar pose
    this.avatar.group.position.set(p.x, p.y, p.z);
    this.avatar.group.rotation.y = p.yaw + Math.PI;
    this.avatar.group.rotation.z = this.camRoll;
    if (this.avatar.head) this.avatar.head.rotation.x = -p.pitch * 0.45 * w.gravityDir;
    const speed = Math.hypot(p.vx, p.vz);
    const swing = p.grounded && speed > 0.6 ? Math.sin(this.elapsed * 13) * 0.55 : (p.grounded ? 0 : 0.35);
    this.avatar.legL.rotation.x = swing;
    this.avatar.legR.rotation.x = -swing;
    if (this.avatar.shinL) this.avatar.shinL.rotation.x = Math.max(0, -swing * 0.75);
    if (this.avatar.shinR) this.avatar.shinR.rotation.x = Math.max(0, swing * 0.75);
    if (this.avatar.armL) this.avatar.armL.rotation.x = -swing * 0.5;
    if (this.avatar.armR) this.avatar.armR.rotation.x = -p.pitch * 0.4;
    if (this.avatar.torso) this.avatar.torso.position.y = p.crouching ? -0.05 : 0.24 + Math.abs(swing) * 0.05;

    // Subtle dynamic FOV boost on high speed
    const targetFov = THREE.MathUtils.clamp(74 + Math.max(0, speed - 12) * 0.9, 74, 86);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === '1P') {
      this.viewModel.group.visible = true;
      this.avatar.group.visible = false;
      const eye = this._getEyePos();
      this.camera.position.copy(eye);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = p.yaw;
      this.camera.rotation.x = p.pitch * w.gravityDir;
      this.camera.rotation.z = this.camRoll;
      this.recoil = THREE.MathUtils.lerp(this.recoil, 0, Math.min(1, dt * 16));
      this.viewModel.group.position.z = -0.46 + this.recoil;
      this.viewModel.group.position.y = -0.27 + Math.sin(this.elapsed * 10) * Math.min(0.018, speed * 0.0014);
      this.viewModel.animate(dt, this.elapsed);
    } else if (this.cameraMode === '3P') {
      this.viewModel.group.visible = false;
      this.avatar.group.visible = true;
      // Over-the-shoulder / rear orbit camera with wall-collision avoidance boom!
      const anchor = new THREE.Vector3(p.x, p.y + 1.15 * w.gravityDir, p.z);
      const back = new THREE.Vector3(
        Math.sin(p.yaw) * Math.cos(p.pitch * 0.55),
        (0.28 - Math.sin(p.pitch * 0.65) * 0.5) * w.gravityDir,
        Math.cos(p.yaw) * Math.cos(p.pitch * 0.55)
      ).normalize();
      const desiredDist = 7.4;
      const hit = raycastWorld(anchor, back, w, desiredDist, []);
      const safeDist = hit ? Math.max(1.8, hit.t - 0.55) : desiredDist;
      const camTarget = anchor.clone().addScaledVector(back, safeDist);
      // Slight right-shoulder offset for crisp shooting sightlines
      const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      camTarget.addScaledVector(right, 0.72);
      this.camera.position.lerp(camTarget, Math.min(1, dt * 16));
      const lookPt = anchor.clone().addScaledVector(right, 0.5).addScaledVector(back, -8);
      this.camera.lookAt(lookPt);
      this.camera.rotation.z += this.camRoll;
    } else {
      // Classic 2.5D n-gon side view!
      this.viewModel.group.visible = false;
      this.avatar.group.visible = true;
      const targetPos = new THREE.Vector3(p.x, p.y + 2.5, Math.max(22, w.halfZ + 12));
      this.camera.position.lerp(targetPos, Math.min(1, dt * 8));
      this.camera.lookAt(p.x, p.y + 0.5, p.z);
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.mode === 'playing') {
      const timeScale = this._stepPlayer(dt);
      this._stepWorld(dt, timeScale);
      this._stepMobs(dt * timeScale);
      this._stepProjectiles(dt * timeScale);
      this._stepVFX(dt);
      this.damageFlash = Math.max(0, this.damageFlash - dt);
      this.ui.updateHud(this, timeScale < 1);
    } else if (this.mode === 'title') {
      this._stepWorld(dt, 0.7);
    }

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
