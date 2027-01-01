// Core 3D WebGL game loop faithfully recreating landgreen/n-gon gameplay:
// - All 12 original guns & 12 original fields with authentic 3D physics
// - Real 610-entry TechEngine backed by extracted n-gon/js/tech.js
// - Physical bouncy power-up orbs (heal, ammo, research, coupling, gun, field, tech, difficulty)
// - Autonomous drones, companion bots, player surface portals, wormhole fold, plasma torch
// - Floating damage numbers, classic n-gon console log, difficulty modes, and 30 canonical maps
import * as THREE from 'three';
import { sfx } from './audio.js';
import { ALL_MAP_NAMES, PLAYABLE_MAPS } from './map-metadata.js';
import { buildWorld } from './world-builder.js';
import { resolveWorldCollisions, raycastWorld, distToSegment3D } from './physics.js';
import { DIFFICULTIES, WEAPONS, FIELDS } from './original-data.js';
import { TechEngine } from './tech-engine.js';
import {
  createPlayerAvatar,
  createWeaponViewModel,
  createStandingWaveShields,
  createBotMesh,
  createPowerUpOrb,
  createMob,
} from './entities.js';

export class Ngon3DGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;

    this.prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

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

    this.viewModel = createWeaponViewModel();
    this.camera.add(this.viewModel.group);

    this.avatar = createPlayerAvatar();
    this.scene.add(this.avatar.group);

    // Standing Wave: 3 permanent oscillating shields
    this.standingWave = createStandingWaveShields();
    this.standingWave.group.visible = false;
    this.scene.add(this.standingWave.group);

    // Active field barrier sphere (perfect diamagnetism / field emitter / pilot wave)
    this.shieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.3, 1),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.2, wireframe: true })
    );
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);

    // Grapple / harpoon / field emitter tether lines
    this.grappleLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.grappleLine = new THREE.Line(this.grappleLineGeo, new THREE.LineBasicMaterial({ color: 0x1e293b }));
    this.grappleLine.visible = false;
    this.scene.add(this.grappleLine);

    this.fieldLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.fieldLine = new THREE.Line(this.fieldLineGeo, new THREE.LineBasicMaterial({ color: 0x0ea5e9 }));
    this.fieldLine.visible = false;
    this.scene.add(this.fieldLine);

    // Original TechEngine (610 extracted entries from tech.js)
    this.tech = new TechEngine();

    // Game state
    this.mode = 'title'; // title | playing | paused | choice | win | dead
    this.cameraMode = '1P'; // 1P | 3P | 2.5D
    this.expansion = true;
    this.freeFly = false;
    this.difficultyIdx = 1; // 1 = normal
    this.world = null;
    this.mobs = [];
    this.projectiles = [];
    this.drones = []; // player deployed drone weapon entities
    this.bots = []; // companion tech bots
    this.orbs = []; // physical bouncy power-up orbs
    this.beams = [];
    this.particles = [];
    this.playerPortals = []; // [{ pos, normal, color, mesh }] max 2 for portal field
    this.wormholePos = null;
    this.wormholeMesh = null;
    this.runOrder = [];
    this.runIndex = 0;
    this.levelsCleared = 0;
    this.kills = 0;
    this.elapsed = 0;
    this.lastTime = performance.now();
    this.damageFlash = 0;
    this.portalCD = 0;
    this.gravCD = 0;
    this.exitCooldown = 0;
    this.recoil = 0;
    this.camRoll = 0;
    this.titleAngle = 0;
    this.dragLooking = false;
    this.lastPointer = { x: 0, y: 0 };
    this.activeChoice = null; // { kind: 'tech'|'gun'|'field'|'difficulty', items }
    this.choiceQueue = [];
    this.nextPortalSlot = 0;
    this.plasmaCD = 0;
    this.assemblerCD = 0;
    this.wormholeCD = 0;
    this.portalShotCD = 0;

    // Player stats & inventory
    this.stats = this._defaultStats();
    this.ownedGuns = new Set([0]); // Start with nail gun (index 0)
    this.player = {
      x: 0, y: 2, z: 0,
      vx: 0, vy: 0, vz: 0,
      hw: 0.48, hh: 0.95, hd: 0.48,
      yaw: -Math.PI / 2,
      pitch: -0.04,
      grounded: false,
      coyote: 0,
      jumpBuf: 0,
      crouching: false,
      heldBody: null,
      grapplePoint: null,
      weaponIdx: 0,
      fieldIdx: 0,
      ammo: WEAPONS.map((w) => w.ammoStart),
      fireCD: 0,
      hurtCD: 0,
      cloaked: false,
      peakAirY: 0,
    };

    this.keys = new Set();
    this.mouseDownL = false;
    this.mouseDownR = false;

    this._bindEvents();
    this.buildRunOrder();
    this.loadMap('initial', false);
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);

    window.__ngon3d = this;
  }

  get difficulty() {
    return DIFFICULTIES[this.difficultyIdx] || DIFFICULTIES[1];
  }

  _defaultStats() {
    return {
      health: 100,
      maxHealth: 100,
      energy: 100,
      maxEnergy: 100,
      energyRegen: 22,
    };
  }

  log(html) {
    this.ui.log?.(html);
  }

  buildRunOrder() {
    const pool = PLAYABLE_MAPS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const midSet = ['reservoir', 'factory', 'interferometer'];
    const mid = midSet[Math.floor(Math.random() * midSet.length)];
    // Original n-gon route: initial -> 9 shuffled middle levels (with reactor & unique mid) -> subway -> final
    const middle = pool.slice(0, 7);
    middle.splice(5, 0, 'reactor');
    middle.push(mid);
    this.runOrder = ['initial', ...middle, 'subway', 'final'];
    this.runIndex = 0;
  }

  _clearDynamicEntities() {
    if (this.world) this.scene.remove(this.world.group);
    for (const m of this.mobs) this.scene.remove(m.group);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const d of this.drones) this.scene.remove(d.mesh);
    for (const o of this.orbs) this.scene.remove(o.mesh);
    for (const b of this.beams) this.scene.remove(b.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    for (const pp of this.playerPortals) this.scene.remove(pp.mesh);
    if (this.wormholeMesh) { this.scene.remove(this.wormholeMesh); this.wormholeMesh = null; }
    this.mobs = [];
    this.projectiles = [];
    this.drones = [];
    this.orbs = [];
    this.beams = [];
    this.particles = [];
    this.playerPortals = [];
    this.wormholePos = null;
  }

  _resetBotsFromTech() {
    for (const b of this.bots) this.scene.remove(b.mesh.group);
    this.bots = [];
    for (const kind of this.tech.mods.bots) {
      this._spawnCompanionBot(kind);
    }
  }

  _spawnCompanionBot(kind = 'nail') {
    const mesh = createBotMesh(kind);
    mesh.group.position.set(this.player.x, this.player.y + 1.5, this.player.z);
    this.scene.add(mesh.group);
    this.bots.push({
      kind,
      mesh,
      cd: 0.4 + Math.random() * 0.6,
      angle: Math.random() * Math.PI * 2,
    });
  }

  startNewRun() {
    sfx.unlock();
    this.tech.reset();
    this.stats = this._defaultStats();
    this.ownedGuns = new Set([0]); // Start with nail gun, pick more via gun orbs!
    this.kills = 0;
    this.levelsCleared = 0;
    this.player.ammo = WEAPONS.map((w) => w.ammoStart);
    this.player.weaponIdx = 0;
    this.player.fieldIdx = 0;
    this.viewModel.setWeapon(WEAPONS[0].id);
    this.choiceQueue = [];
    this.activeChoice = null;
    this._resetBotsFromTech();
    this.buildRunOrder();
    this.loadMap(this.runOrder[0], true);
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.log(`<span class="c-var">simulation</span>.startGame() <span class="c-com">// difficulty: ${this.difficulty.name}</span>`);
    this.requestPointerLock();
  }

  jumpToMap(name) {
    sfx.unlock();
    if (!ALL_MAP_NAMES.includes(name)) return;
    // Ensure player is topped up when jumping straight into a map
    this.stats.health = this.stats.maxHealth;
    this.stats.energy = this.stats.maxEnergy;
    this.loadMap(name, true);
    this.mode = 'playing';
    this.ui.onModeChange(this.mode);
    this.requestPointerLock();
  }

  loadMap(name, announce = true) {
    this._clearDynamicEntities();
    this.player.heldBody = null;
    this.player.grapplePoint = null;
    this.exitCooldown = 1.6;
    this.portalCD = 0;
    this.gravCD = 0;
    this.camRoll = 0;

    this.world = buildWorld(name, this.scene, this.expansion);
    // Replace static placeholder pickups from world-builder with real bouncy n-gon power-up orbs!
    for (const pu of this.world.powerUps) {
      pu.collected = true;
      pu.mesh.visible = false;
    }

    const p = this.player;
    p.x = this.world.spawnPos.x;
    p.y = this.world.spawnPos.y + 0.8;
    p.z = 0;
    p.vx = 0; p.vy = 0; p.vz = 0;
    p.peakAirY = p.y;
    const dx = this.world.exitPos.x - p.x;
    p.yaw = dx >= 0 ? -Math.PI / 2 : Math.PI / 2;
    p.pitch = -0.05;
    p.grounded = false;

    // Reposition companion bots
    for (const b of this.bots) {
      b.mesh.group.position.set(p.x, p.y + 1.5, p.z);
    }

    // Spawn authentic n-gon power-up orbs on the level!
    if (name === 'initial') {
      const sx = p.x;
      const sy = p.y + 0.6;
      const dir = dx >= 0 ? 1 : -1;
      // Classic initial bay layout: difficulty, starting gun, starting field, tech, ammo!
      this.spawnOrb('difficulty', sx + dir * 7.5, sy + 0.6, 0);
      this.spawnOrb('gun', sx + dir * 13, sy + 0.6, -2.5);
      this.spawnOrb('field', sx + dir * 13, sy + 0.6, 2.5);
      this.spawnOrb('tech', sx + dir * 18.5, sy + 0.6, 0);
      this.spawnOrb('ammo', sx + dir * 23.5, sy + 0.6, 0);
    } else {
      // Spawn level starting power-ups (tech, research, heal, ammo, plus occasional gun/field)
      const count = 5;
      const pool = ['tech', 'research', 'ammo', 'heal', Math.random() < 0.55 ? 'gun' : 'field'];
      for (let i = 0; i < count; i++) {
        const f = (i + 0.7) / (count + 0.5);
        const ox = THREE.MathUtils.lerp(this.world.spawnPos.x, this.world.exitPos.x, f);
        const oy = THREE.MathUtils.lerp(this.world.spawnPos.y, this.world.exitPos.y, f) + 2.2;
        const oz = ((i % 3) - 1) * Math.min(3.5, this.world.halfZ * 0.36);
        this.spawnOrb(pool[i], ox, oy, oz);
      }
    }

    // Spawn geometric n-gon enemies scaled by difficulty & levels cleared
    const diff = this.difficulty;
    const scale = (1 + this.levelsCleared * 0.14) * (0.85 + diff.mode * 0.15);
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
      this.log(`<span class="c-var">level</span>.load(<span class="c-str">"${name}"</span>)`);
    }
  }

  spawnOrb(type, x, y, z, vx = 0, vy = 4, vz = 0) {
    const mesh = createPowerUpOrb(type);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.orbs.push({
      type,
      mesh,
      x, y, z,
      vx, vy, vz,
      age: 0,
      collected: false,
    });
  }

  requestPointerLock() {
    if (this.cameraMode !== '2.5D' && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock();
        if (res && res.catch) res.catch(() => {});
      } catch {
        // Headless fallback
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
    this.setCameraMode(this.cameraMode === '1P' ? '3P' : '1P');
  }

  setWeapon(idx, grantOwnership = false) {
    if (idx < 0 || idx >= WEAPONS.length) return;
    if (grantOwnership) this.ownedGuns.add(idx);
    if (!this.ownedGuns.has(idx)) {
      this.ui.toast(`${WEAPONS[idx].name} locked — find a Gun orb or unlock in Arsenal (M)`);
      return;
    }
    this.player.weaponIdx = idx;
    const w = WEAPONS[idx];
    this.viewModel.setWeapon(w.id);
    if (this.avatar.gunAccent) {
      this.avatar.gunAccent.material.color.setHex(w.color);
      this.avatar.gunAccent.material.emissive.setHex(w.color);
    }
    this.ui.updateHud(this);
  }

  cycleOwnedWeapon(dir = 1) {
    const list = [...this.ownedGuns].sort((a, b) => a - b);
    if (!list.length) return;
    const cur = list.indexOf(this.player.weaponIdx);
    const next = list[(cur + dir + list.length) % list.length];
    this.setWeapon(next);
  }

  setField(idx) {
    if (idx < 0 || idx >= FIELDS.length) return;
    // Remove previous standing wave energy bonus if switching away
    const prev = FIELDS[this.player.fieldIdx];
    if (prev.maxEnergyBonus) {
      this.stats.maxEnergy = Math.max(100, this.stats.maxEnergy - prev.maxEnergyBonus);
      this.stats.energy = Math.min(this.stats.energy, this.stats.maxEnergy);
    }
    if (this.player.heldBody) {
      this.player.heldBody.held = false;
      this.player.heldBody = null;
    }
    this.player.grapplePoint = null;
    this.player.fieldIdx = idx;
    const next = FIELDS[idx];
    if (next.maxEnergyBonus) {
      this.stats.maxEnergy += next.maxEnergyBonus;
      this.stats.energy += next.maxEnergyBonus;
    }
    this.standingWave.group.visible = next.id === 'standing wave';
    this.log(`<span class="c-var">m</span>.setField(<span class="c-num">${idx}</span>) <span class="c-com">// ${next.name}</span>`);
    this.ui.toast(`Field: ${next.name}`);
    this.ui.updateHud(this);
  }

  setDifficulty(idx) {
    this.difficultyIdx = Math.max(0, Math.min(DIFFICULTIES.length - 1, idx));
    this.log(`<span class="c-var">simulation</span>.difficultyMode = <span class="c-num">${this.difficulty.mode}</span> <span class="c-com">// ${this.difficulty.name}</span>`);
    this.ui.toast(`Difficulty: ${this.difficulty.name}`);
    this.ui.updateHud(this);
  }

  toggleExpansion() {
    this.expansion = !this.expansion;
    this.loadMap(this.world.name, false);
    this.ui.toast(`3D Expansion: ${this.expansion ? 'ON' : 'CLASSIC'}`);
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

  // Authentic n-gon choice overlays (`gun`, `field`, `tech`, `difficulty`)
  openChoice(kind) {
    const ownedNames = new Set([...this.ownedGuns].map((i) => WEAPONS[i].id));
    const fieldName = FIELDS[this.player.fieldIdx].id;
    let items = [];
    if (kind === 'tech') items = this.tech.rollChoices(3, ownedNames, fieldName, false);
    else if (kind === 'gun') items = this.tech.rollGunChoices(3, this.ownedGuns);
    else if (kind === 'field') items = this.tech.rollFieldChoices(3, this.player.fieldIdx);
    else if (kind === 'difficulty') items = DIFFICULTIES.map((d, i) => ({ d, i }));

    this.activeChoice = { kind, items };
    this.mode = 'choice';
    document.exitPointerLock?.();
    this.ui.showChoiceOverlay(this.activeChoice, this.tech.mods.research);
  }

  rerollChoice() {
    if (!this.activeChoice || this.activeChoice.kind === 'difficulty') return;
    if (this.tech.mods.research <= 0) {
      this.ui.toast('No research rerolls remaining!');
      return;
    }
    this.tech.mods.research--;
    sfx.button(true);
    this.log(`<span class="c-var">powerUps</span>.research-- <span class="c-com">// ${this.tech.mods.research} left</span>`);
    this.openChoice(this.activeChoice.kind);
  }

  selectChoiceItem(index) {
    if (!this.activeChoice) return;
    const { kind, items } = this.activeChoice;
    const item = items[index];
    if (!item) return;

    sfx.pickup();
    if (kind === 'tech') {
      this.tech.giveTech(item.name, this.stats, (k) => this._spawnCompanionBot(k), (h) => this.log(h));
      this.ui.toast(`TECH: ${item.name}`);
    } else if (kind === 'gun') {
      this.ownedGuns.add(item.i);
      this.player.ammo[item.i] = Math.max(this.player.ammo[item.i], Math.round(item.w.ammoStart * this.tech.mods.ammoMul));
      this.setWeapon(item.i, true);
      this.log(`<span class="c-var">b</span>.giveGuns(<span class="c-str">"${item.w.name}"</span>)`);
      this.ui.toast(`GUN: ${item.w.name}`);
    } else if (kind === 'field') {
      this.setField(item.i);
    } else if (kind === 'difficulty') {
      this.setDifficulty(item.i);
    }

    this.closeChoice();
  }

  closeChoice() {
    this.activeChoice = null;
    this.ui.hideChoiceOverlay();
    if (this.choiceQueue.length > 0) {
      const next = this.choiceQueue.shift();
      this.openChoice(next);
      return;
    }
    this.mode = 'playing';
    this.ui.onModeChange('playing');
    this.requestPointerLock();
  }

  _collectOrb(orb) {
    orb.collected = true;
    this.scene.remove(orb.mesh);
    sfx.pickup();

    const m = this.tech.mods;
    if (orb.type === 'heal') {
      const healAmt = Math.round(28 * this.difficulty.healScale);
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + healAmt);
      this.log(`<span class="c-var">m</span>.addHealth(<span class="c-num">${healAmt}</span>)`);
      this.ui.toast(`+${healAmt} health`);
    } else if (orb.type === 'ammo') {
      for (const idx of this.ownedGuns) {
        const w = WEAPONS[idx];
        this.player.ammo[idx] += Math.round(w.ammoPack * m.ammoMul);
      }
      this.log(`<span class="c-var">powerUps</span>.ammo() <span class="c-com">// refilled owned guns</span>`);
      this.ui.toast('+ammo pack');
    } else if (orb.type === 'research') {
      m.research++;
      this.log(`<span class="c-var">powerUps</span>.research++ <span class="c-com">// ${m.research}</span>`);
      this.ui.toast('+1 research reroll');
    } else if (orb.type === 'coupling') {
      m.coupling++;
      m.dmgMul *= 1.04;
      m.energyRegenMul *= 1.04;
      this.log(`<span class="c-var">m</span>.coupling++ <span class="c-com">// ${m.coupling}</span>`);
      this.ui.toast(`+1 coupling (${m.coupling})`);
    } else if (orb.type === 'tech' || orb.type === 'gun' || orb.type === 'field' || orb.type === 'difficulty') {
      if (this.mode === 'choice') this.choiceQueue.push(orb.type);
      else this.openChoice(orb.type);
    }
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
    this.levelsCleared++;
    this.runIndex++;
    const nextName = this.runIndex < this.runOrder.length ? this.runOrder[this.runIndex] : 'final';
    this.loadMap(nextName, true);
    // Authentic n-gon reward: bonus tech choice on clearing a level!
    this.openChoice('tech');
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
      if (e.code === 'KeyQ') this.cycleOwnedWeapon(-1);
      if (e.code === 'KeyE') this.cycleOwnedWeapon(1);
      const digitMap = {
        Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5,
        Digit7: 6, Digit8: 7, Digit9: 8, Digit0: 9, Minus: 10, Equal: 11,
      };
      if (e.code in digitMap) this.setWeapon(digitMap[e.code]);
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
      this.cycleOwnedWeapon(e.deltaY > 0 ? 1 : -1);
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
    const eye = this._getEyePos();
    const dir = this._getLookDir();

    if (f === 'field emitter' || f === 'pilot wave') {
      const hit = raycastWorld(eye, dir, this.world, 16 * this.tech.mods.throwMul, []);
      if (hit && hit.kind === 'body') {
        p.heldBody = hit.target;
        p.heldBody.held = true;
        sfx.grab();
      }
    } else if (f === 'grappling hook') {
      const hit = raycastWorld(eye, dir, this.world, 48, []);
      if (hit) {
        p.grapplePoint = hit.point.clone();
        sfx.grab();
      }
    } else if (f === 'wormhole' && this.wormholeCD <= 0 && this.stats.energy >= 28) {
      this.wormholeCD = 0.55;
      this.stats.energy = Math.max(0, this.stats.energy - 28);
      if (!this.wormholePos) {
        const hit = raycastWorld(eye, dir, this.world, 30, []);
        this.wormholePos = hit ? hit.point.clone().addScaledVector(hit.normal, 1.3) : eye.clone().addScaledVector(dir, 14);
        if (this.wormholeMesh) this.scene.remove(this.wormholeMesh);
        this.wormholeMesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.14, 10, 26),
          new THREE.MeshBasicMaterial({ color: 0x8b5cf6 })
        );
        this.wormholeMesh.position.copy(this.wormholePos);
        this.scene.add(this.wormholeMesh);
        sfx.portal();
        this.ui.toast('wormhole placed — press RMB/F to warp');
      } else {
        p.x = this.wormholePos.x;
        p.y = this.wormholePos.y;
        p.z = this.wormholePos.z;
        this.scene.remove(this.wormholeMesh);
        this.wormholeMesh = null;
        this.wormholePos = null;
        sfx.portal();
        this._spawnParticles(new THREE.Vector3(p.x, p.y, p.z), 0x8b5cf6, 12, 8);
      }
    } else if (f === 'portal' && this.portalShotCD <= 0 && this.stats.energy >= 18) {
      this.portalShotCD = 0.3;
      this.stats.energy = Math.max(0, this.stats.energy - 18);
      const hit = raycastWorld(eye, dir, this.world, 65, []);
      if (hit && hit.kind === 'solid') {
        const color = this.nextPortalSlot === 0 ? 0x0ea5e9 : 0xf97316;
        const g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.16, 10, 26), new THREE.MeshBasicMaterial({ color }));
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 22), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide }));
        g.add(ring, disc);
        g.position.copy(hit.point).addScaledVector(hit.normal, 0.12);
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.normal.clone());
        this.scene.add(g);
        if (this.playerPortals[this.nextPortalSlot]) this.scene.remove(this.playerPortals[this.nextPortalSlot].mesh);
        this.playerPortals[this.nextPortalSlot] = { pos: g.position.clone(), normal: hit.normal.clone(), color, mesh: g };
        this.nextPortalSlot = 1 - this.nextPortalSlot;
        sfx.portal();
      }
    } else if (f === 'time dilation') {
      sfx.timeShift(true);
    }
  }

  _onFieldRelease() {
    const f = FIELDS[this.player.fieldIdx].id;
    const p = this.player;
    if ((f === 'field emitter' || f === 'pilot wave') && p.heldBody) {
      const dir = this._getLookDir();
      const force = 26 * this.tech.mods.throwMul;
      p.heldBody.vx = dir.x * force + p.vx * 0.3;
      p.heldBody.vy = dir.y * force + p.vy * 0.3;
      p.heldBody.vz = dir.z * force + p.vz * 0.3;
      p.heldBody.held = false;
      p.heldBody = null;
      sfx.throwBlock();
    } else if (f === 'grappling hook') {
      p.grapplePoint = null;
    } else if (f === 'time dilation') {
      sfx.timeShift(false);
    }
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

  _spawnBeam(a, b, color = 0xef4444, radius = 0.06, life = 0.1) {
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

  _findNearestMob(pos, maxDist = 42) {
    let best = null, bestD = maxDist;
    for (const m of this.mobs) {
      if (!m.alive) continue;
      const d = m.pos.distanceTo(pos);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  _fireWeapon() {
    const p = this.player;
    const w = WEAPONS[p.weaponIdx];
    if (p.fireCD > 0 || p.ammo[p.weaponIdx] < w.cost) return;

    p.ammo[p.weaponIdx] = Math.max(0, p.ammo[p.weaponIdx] - w.cost);
    p.fireCD = w.cooldown / this.tech.mods.fireRateMul;
    this.recoil = Math.min(0.22, this.recoil + 0.09);
    if (this.cameraMode === '1P') this.viewModel.flash(w.color === 0x33363b ? 0xfff3c4 : w.color);

    const origin = this._getEyePos();
    const baseDir = this._getLookDir();
    origin.addScaledVector(baseDir, 0.85);
    const dmg = w.damage * this.tech.mods.dmgMul * this.difficulty.playerDmg;

    const jitter = (s) => baseDir.clone().add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s)).normalize();

    if (w.id === 'nail gun') {
      sfx.nail();
      this._spawnProjectile(origin, jitter(w.spread).multiplyScalar(w.speed), { type: 'nail', damage: dmg, color: 0x22252a, radius: 0.11, life: 2.2 });
    } else if (w.id === 'shotgun') {
      sfx.shotgun();
      for (let i = 0; i < w.pellets; i++) {
        this._spawnProjectile(origin, jitter(w.spread).multiplyScalar(w.speed), { type: 'pellet', damage: dmg, color: 0x33363b, radius: 0.09, life: 0.9 });
      }
      p.vx -= baseDir.x * 2.8; p.vy -= baseDir.y * 1.4; p.vz -= baseDir.z * 2.8;
    } else if (w.id === 'super balls') {
      sfx.superball();
      for (let i = 0; i < (w.pellets || 3); i++) {
        this._spawnProjectile(origin, jitter(w.spread).multiplyScalar(w.speed), {
          type: 'superball', damage: dmg, color: 0x0ea5e9, radius: 0.25, life: 4.5, bounces: w.bounces + this.tech.mods.bonusBounces,
        });
      }
    } else if (w.id === 'wave') {
      sfx.wave();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'wave', damage: dmg, color: 0x06b6d4, radius: 0.85, life: 1.7, pierce: true,
      });
    } else if (w.id === 'missiles') {
      sfx.missile();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'missile', damage: dmg, color: 0xf97316, radius: 0.24, life: 3.8, splash: w.splash * this.tech.mods.splashMul, homing: true,
      });
    } else if (w.id === 'grenades') {
      sfx.shotgun();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed).add(new THREE.Vector3(0, 4.5, 0)), {
        type: 'grenade', damage: dmg, color: 0x65a30d, radius: 0.28, life: 1.3, gravity: true, bounces: 4, splash: w.splash * this.tech.mods.splashMul, explodeOnExpire: true,
      });
    } else if (w.id === 'spores') {
      sfx.superball();
      for (let i = 0; i < (w.pellets || 4); i++) {
        this._spawnProjectile(origin, jitter(0.24).multiplyScalar(w.speed), {
          type: 'spore', damage: dmg, color: 0xa855f7, radius: 0.2, life: 4.5, homing: true,
        });
      }
    } else if (w.id === 'drones') {
      sfx.grab();
      this._spawnDrone(origin, baseDir.clone().multiplyScalar(14), dmg);
    } else if (w.id === 'foam') {
      sfx.bounce();
      for (let i = 0; i < (w.pellets || 2); i++) {
        this._spawnProjectile(origin, jitter(w.spread).multiplyScalar(w.speed), {
          type: 'foam', damage: dmg, color: 0x38bdf8, radius: 0.28, life: 2.2, gravity: true, foam: true,
        });
      }
    } else if (w.id === 'harpoon') {
      sfx.nail();
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed), {
        type: 'harpoon', damage: dmg, color: 0x475569, radius: 0.22, life: 2.0, pierce: true, pull: true,
      });
    } else if (w.id === 'mine') {
      sfx.button(true);
      this._spawnProjectile(origin, baseDir.clone().multiplyScalar(w.speed).add(new THREE.Vector3(0, 3, 0)), {
        type: 'mine', damage: dmg, color: 0xdc2626, radius: 0.34, life: 22, gravity: true, splash: w.splash * this.tech.mods.splashMul, mine: true,
      });
    } else if (w.id === 'laser') {
      sfx.laser();
      let curOrig = origin.clone();
      let curDir = baseDir.clone();
      for (let bounce = 0; bounce < 5; bounce++) {
        const hit = raycastWorld(curOrig, curDir, this.world, 95, this.mobs);
        const endPt = hit ? hit.point : curOrig.clone().addScaledVector(curDir, 95);
        this._spawnBeam(curOrig, endPt, 0xef4444, 0.07, 0.085);
        if (!hit) break;
        if (hit.kind === 'mob') {
          this._damageMob(hit.target, dmg, curDir.clone().multiplyScalar(4), hit.point);
          this._spawnParticles(hit.point, 0xef4444, 3, 4);
          break;
        }
        if (hit.kind === 'body') {
          hit.target.vx += curDir.x * 1.4; hit.target.vy += curDir.y * 1.4; hit.target.vz += curDir.z * 1.4;
          curDir.reflect(hit.normal).normalize();
          curOrig = hit.point.clone().addScaledVector(hit.normal, 0.08);
          continue;
        }
        if (hit.kind === 'mirror' || hit.kind === 'solid') {
          curDir.reflect(hit.normal).normalize();
          curOrig = hit.point.clone().addScaledVector(hit.normal, 0.08);
          if (bounce >= 2 && hit.kind !== 'mirror') break;
          continue;
        }
        break;
      }
    }
  }

  _spawnDrone(pos, vel, damage) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.4 })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.drones.push({ mesh, pos: mesh.position, vel, damage, life: 14, hitCD: 0 });
  }

  _spawnProjectile(pos, vel, opts) {
    const geom = opts.type === 'wave'
      ? new THREE.TorusGeometry(0.75, 0.14, 8, 22)
      : opts.type === 'mine'
        ? new THREE.CylinderGeometry(0.36, 0.36, 0.16, 12)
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
      homing: !!opts.homing,
      gravity: !!opts.gravity,
      foam: !!opts.foam,
      pull: !!opts.pull,
      mine: !!opts.mine,
      armed: false,
      explodeOnExpire: !!opts.explodeOnExpire,
      fromMob: !!opts.fromMob,
      type: opts.type,
    });
  }

  _damageMob(mob, amount, knock, hitPt = null) {
    if (!mob.alive) return;
    const dmg = Math.max(0.5, amount);
    mob.hp -= dmg;
    mob.flashTimer = 0.08;
    mob.mat.emissive.setHex(0xffffff);
    mob.mat.emissiveIntensity = 0.85;
    if (knock) mob.vel.addScaledVector(knock, mob.isBoss ? 0.15 : 0.7);
    sfx.hit();

    // Project 3D hit position to screen for classic n-gon damage numbers!
    if (this.ui.spawnDamageNum && Math.random() < 0.85) {
      const worldPt = (hitPt || mob.pos).clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, mob.radius + 0.3, 0));
      const proj = worldPt.project(this.camera);
      if (proj.z < 1) {
        const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
        this.ui.spawnDamageNum(sx, sy, Math.round(dmg));
      }
    }

    if (mob.isBoss && mob.hp < mob.maxHp * 0.5 && mob.phase === 1) {
      mob.phase = 2;
      mob.speed *= 1.35;
      this.ui.toast('BOSS PHASE II');
      this._spawnParticles(mob.pos, 0x22d3ee, 20, 14);
    }

    if (mob.hp <= 0) {
      mob.alive = false;
      this.kills++;
      this._spawnParticles(mob.pos, mob.isBoss ? 0x06b6d4 : 0xef4444, mob.isBoss ? 32 : 12, mob.isBoss ? 16 : 10);
      this.scene.remove(mob.group);
      sfx.mobDeath();

      // Authentic n-gon mob power-up drops! (respects duplicate chance!)
      const dropRolls = Math.random() < this.tech.mods.dupChance ? 2 : 1;
      for (let i = 0; i < dropRolls; i++) {
        const r = Math.random();
        const type = mob.isBoss ? 'tech' : (r < 0.3 ? 'heal' : r < 0.62 ? 'ammo' : r < 0.82 ? 'research' : 'coupling');
        this.spawnOrb(type, mob.pos.x, mob.pos.y + 0.4, mob.pos.z, (Math.random() - 0.5) * 5, 5 + Math.random() * 3, (Math.random() - 0.5) * 5);
      }
    }
  }

  _damagePlayer(rawAmount) {
    if (this.player.hurtCD > 0 || this.freeFly || this.mode !== 'playing') return;
    const f = FIELDS[this.player.fieldIdx];
    let defMul = this.tech.mods.defenseMul * (f.defenseMul || 1);
    if (f.id === 'grappling hook' && this.player.grapplePoint) defMul *= 0.5;
    const amount = rawAmount * this.difficulty.mobDmg * defMul;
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

    for (const mv of w.movers) {
      const prevX = mv.solid.x;
      const offset = Math.sin(t * (mv.speed / mv.travel) + mv.phase) * mv.travel * mv.dir;
      const nx = mv.baseX + offset;
      mv.solid.vx = dt > 1e-4 ? (nx - prevX) / dt : 0;
      mv.solid.x = nx;
      mv.solid.mesh.position.x = nx;
      if (mv.isTrain && Math.abs(mv.solid.x - this.player.x) < 12 && Math.random() < 0.012) sfx.train();
    }

    for (const el of w.elevators) {
      const prevY = el.solid.y;
      const frac = 0.5 + 0.5 * Math.sin(t * el.speed * timeScale + el.phase);
      const ny = THREE.MathUtils.lerp(el.minY, el.maxY, frac);
      el.solid.vy = dt > 1e-4 ? (ny - prevY) / dt : 0;
      el.solid.y = ny;
      el.solid.mesh.position.y = ny;
    }

    for (const rt of w.rotors) {
      rt.angle += rt.av * sdt;
      rt.mesh.rotation.z = rt.angle;
    }

    const pBox = this.player;
    for (const bt of w.buttons) {
      bt.wasPressed = bt.pressed;
      let pressed = Math.abs(pBox.x - bt.x) < bt.w * 0.55 && Math.abs(pBox.y - bt.y) < 1.35 && Math.abs(pBox.z - bt.z) < bt.d * 0.55;
      if (!pressed) {
        for (const b of w.bodies) {
          if (Math.abs(b.x - bt.x) < bt.w * 0.55 && Math.abs(b.y - bt.y) < 1.5 && Math.abs(b.z - bt.z) < bt.d * 0.55) {
            pressed = true; break;
          }
        }
      }
      bt.pressed = pressed;
      bt.mesh.position.y = bt.baseY + (pressed ? (bt.inverted ? 0.14 : -0.14) : 0);
      bt.mat.color.set(pressed ? 0x10b981 : bt.origColor);
      bt.mat.emissive.set(pressed ? 0x059669 : bt.origColor);
      if (pressed && !bt.wasPressed) {
        sfx.button(true);
        if (w.name === 'factory' && !w.powerRestored) {
          w.powerRestored = true;
          if (w.darkWingLight) w.darkWingLight.intensity = 45;
          if (w.darkWingCover) w.darkWingCover.visible = false;
          this.ui.toast('POWER RESTORED — EAST WING ONLINE');
        } else if (w.name === 'HVAC') {
          w.windFlipped = !w.windFlipped;
          this.ui.toast(`HVAC FLOW REVERSED`);
        } else if (w.name === 'gravitron' && this.gravCD <= 0) {
          w.gravityDir *= -1;
          this.gravCD = 0.7;
          sfx.gravFlip();
          this.ui.toast(`GRAVITY ${w.gravityDir < 0 ? 'INVERTED' : 'NORMAL'}`);
        }
      }
    }

    for (const dr of w.doors) {
      const btn = dr.linkedButton >= 0 ? w.buttons[dr.linkedButton] : null;
      const shouldOpen = dr.alwaysOpen ? true : (btn ? btn.pressed : false);
      if (shouldOpen && !dr.isOpen) { dr.isOpen = true; sfx.door(); }
      dr.progress = THREE.MathUtils.lerp(dr.progress, shouldOpen ? 1 : 0, Math.min(1, sdt * 4.5));
      const ny = THREE.MathUtils.lerp(dr.closedY, dr.openY, dr.progress);
      dr.solid.y = ny;
      dr.solid.mesh.position.y = ny;
    }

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

    const windSign = w.windFlipped ? -1 : 1;
    for (const wd of w.winds) {
      const vx = wd.vx * windSign, vy = wd.vy * windSign;
      for (const s of wd.streaks) {
        s.position.x += vx * sdt * 0.45;
        s.position.y += vy * sdt * 0.45;
        if (Math.abs(s.position.x - wd.x) > wd.w * 0.5) s.position.x = wd.x - Math.sign(vx || 1) * wd.w * 0.45;
        if (Math.abs(s.position.y - wd.y) > wd.h * 0.5) s.position.y = wd.y - Math.sign(vy || 1) * wd.h * 0.45;
      }
      if (Math.abs(pBox.x - wd.x) < wd.w * 0.5 && Math.abs(pBox.y - wd.y) < wd.h * 0.5 && Math.abs(pBox.z - wd.z) < wd.d * 0.5) {
        pBox.vx += vx * sdt * 2.2; pBox.vy += vy * sdt * 2.4;
      }
      for (const b of w.bodies) {
        if (Math.abs(b.x - wd.x) < wd.w * 0.5 && Math.abs(b.y - wd.y) < wd.h * 0.5) {
          b.vx += vx * sdt * 2.4; b.vy += vy * sdt * 2.6;
        }
      }
    }

    for (const vn of w.vanishes) {
      if (vn.state === 'fading') {
        vn.timer += sdt;
        vn.mat.opacity = Math.max(0.08, 0.88 * (1 - vn.timer / 0.85));
        if (vn.timer >= 0.85) { vn.state = 'gone'; vn.timer = 0; vn.solid.active = false; vn.solid.mesh.visible = false; }
      } else if (vn.state === 'gone') {
        vn.timer += sdt;
        if (vn.timer >= 3.2) { vn.state = 'solid'; vn.timer = 0; vn.solid.active = true; vn.solid.mesh.visible = true; vn.mat.opacity = 0.88; }
      }
    }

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
      if (pBox.y - pBox.hh < rf.surfaceY && !this.freeFly) { this._damagePlayer(14); pBox.vy += 20 * sdt; }
    }

    for (const drp of w.drips) {
      if (drp.delay > 0) { drp.delay -= sdt; continue; }
      drp.vy -= 18 * sdt; drp.y += drp.vy * sdt;
      if (drp.y < drp.yMin) { drp.y = drp.yMax; drp.vy = 0; drp.delay = drp.period; }
      drp.mesh.position.y = drp.y;
    }

    // Map portals + player-placed portal field portals!
    this.portalCD = Math.max(0, this.portalCD - dt);
    if (this.portalCD <= 0) {
      for (const pt of w.portals) {
        const dA = Math.hypot(pBox.x - pt.a.x, pBox.y - pt.a.y);
        const dB = Math.hypot(pBox.x - pt.b.x, pBox.y - pt.b.y);
        if (dA < pt.r) { pBox.x = pt.b.x; pBox.y = pt.b.y + 0.5; this.portalCD = 0.9; sfx.portal(); break; }
        if (dB < pt.r) { pBox.x = pt.a.x; pBox.y = pt.a.y + 0.5; this.portalCD = 0.9; sfx.portal(); break; }
      }
      if (this.portalCD <= 0 && this.playerPortals[0] && this.playerPortals[1]) {
        const pPos = new THREE.Vector3(pBox.x, pBox.y, pBox.z);
        for (const [a, b] of [[0, 1], [1, 0]]) {
          if (pPos.distanceTo(this.playerPortals[a].pos) < 1.85) {
            const dst = this.playerPortals[b];
            const out = dst.pos.clone().addScaledVector(dst.normal, 1.5);
            pBox.x = out.x; pBox.y = out.y; pBox.z = out.z;
            this.portalCD = 0.75;
            sfx.portal();
            break;
          }
        }
      }
    }

    this.gravCD = Math.max(0, this.gravCD - dt);
    if (this.gravCD <= 0) {
      for (const gc of w.gravColumns) {
        gc.mat.opacity = 0.14 + 0.14 * Math.abs(Math.sin(t * 3));
        if (Math.abs(pBox.x - gc.x) < gc.w * 0.45 && Math.abs(pBox.y) < gc.h * 0.5) {
          w.gravityDir *= -1; this.gravCD = 1.0; pBox.vy *= 0.2;
          sfx.gravFlip(); this.ui.toast(`GRAVITY ${w.gravityDir < 0 ? 'INVERTED' : 'NORMAL'}`);
          break;
        }
      }
    }

    // Physical bouncy power-up orbs with player magnetization!
    const pPos = new THREE.Vector3(pBox.x, pBox.y, pBox.z);
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (o.collected) { this.orbs.splice(i, 1); continue; }
      o.age += dt;
      o.vy -= w.gravityBase * 0.65 * dt;
      o.vx *= Math.pow(0.45, dt);
      o.vz *= Math.pow(0.45, dt);

      // Magnet pull toward player when close (classic n-gon feel!)
      const d = pPos.distanceTo(o.mesh.position);
      if (d < 4.5 && (o.type === 'heal' || o.type === 'ammo' || o.type === 'research' || o.type === 'coupling')) {
        const pull = pPos.clone().sub(o.mesh.position).normalize();
        o.vx += pull.x * 26 * dt;
        o.vy += pull.y * 26 * dt;
        o.vz += pull.z * 26 * dt;
      }

      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const oEnt = { x: o.x, y: o.y, z: o.z, vx: o.vx, vy: o.vy, vz: o.vz, hw: 0.42, hh: 0.42, hd: 0.42 };
      const col = resolveWorldCollisions(oEnt, w, { gravDir: 1, stepUp: 0.05 });
      o.x = oEnt.x; o.y = oEnt.y; o.z = oEnt.z;
      o.vx = oEnt.vx; o.vy = col.grounded ? Math.abs(o.vy) * 0.28 : oEnt.vy; o.vz = oEnt.vz;

      o.mesh.position.set(o.x, o.y + Math.sin(t * 3 + o.age) * 0.08, o.z);
      o.mesh.rotation.y += dt * 1.9;

      if (d < 1.65 && (o.age > 0.35 || o.type !== 'difficulty')) {
        this._collectOrb(o);
      }
    }

    if (w.exitVisual) {
      w.exitVisual.ring.rotation.z += dt * 1.4;
      w.exitVisual.field.material.opacity = 0.24 + 0.14 * Math.sin(t * 4);
    }
    this.exitCooldown = Math.max(0, this.exitCooldown - dt);
    if (this.exitCooldown <= 0 && this.mode === 'playing') {
      if (Math.hypot(pBox.x - w.exitPos.x, pBox.y - (w.exitPos.y + 1.4), pBox.z - w.exitPos.z) < 2.65) {
        this._triggerExit();
      }
    }

    for (const b of w.bodies) {
      if (!b.active) continue;
      if (b.held) {
        const holdTarget = this._getEyePos().addScaledVector(this._getLookDir(), 4.2);
        b.vx = (holdTarget.x - b.x) * 14; b.vy = (holdTarget.y - b.y) * 14; b.vz = (holdTarget.z - b.z) * 14;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      } else {
        b.vy -= w.gravityBase * w.gravityDir * sdt;
        b.vx *= Math.pow(0.28, sdt); b.vz *= Math.pow(0.28, sdt);
        b.x += b.vx * sdt; b.y += b.vy * sdt; b.z += b.vz * sdt;
        const bEnt = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, hw: b.w * 0.5, hh: b.h * 0.5, hd: b.d * 0.5 };
        resolveWorldCollisions(bEnt, w, { gravDir: w.gravityDir, stepUp: 0.1 });
        b.x = bEnt.x; b.y = bEnt.y; b.z = bEnt.z;
        b.vx = bEnt.vx; b.vy = bEnt.vy; b.vz = bEnt.vz;
      }
      b.mesh.position.set(b.x, b.y, b.z);
      for (const fz of w.fizzlers) {
        if (distToSegment3D(new THREE.Vector3(b.x, b.y, b.z), fz.p1, fz.p2) < fz.r + 0.6) {
          this._spawnParticles(new THREE.Vector3(b.x, b.y, b.z), 0x22d3ee, 10, 7);
          sfx.fizzle();
          b.x = b.home.x; b.y = b.home.y + 1; b.z = b.home.z;
          b.vx = 0; b.vy = 0; b.vz = 0;
          if (b.held) { b.held = false; this.player.heldBody = null; }
        }
      }
      if (b.y < w.bounds.minY - 35 || b.y > w.bounds.maxY + 45) {
        b.x = b.home.x; b.y = b.home.y + 1; b.z = b.home.z;
        b.vx = 0; b.vy = 0; b.vz = 0;
      }
    }
  }

  _stepDronesAndBots(dt) {
    const pPos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);

    // Player-deployed drones: smash mobs AND fetch nearby power-ups!
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      d.life -= dt;
      d.hitCD = Math.max(0, d.hitCD - dt);
      if (d.life <= 0) { this.scene.remove(d.mesh); this.drones.splice(i, 1); continue; }
      d.mesh.rotation.y += dt * 4;
      let target = null;
      const mob = this._findNearestMob(d.pos, 32);
      if (mob) target = mob.pos;
      else if (this.orbs.length) {
        const orb = this.orbs.find((o) => o.type === 'heal' || o.type === 'ammo' || o.type === 'research');
        if (orb) target = orb.mesh.position;
      }
      if (target) {
        const dir = target.clone().sub(d.pos).normalize();
        d.vel.addScaledVector(dir, 30 * dt);
      } else {
        const home = pPos.clone().add(new THREE.Vector3(Math.cos(this.elapsed * 2 + i) * 3, 2, Math.sin(this.elapsed * 2 + i) * 3));
        d.vel.addScaledVector(home.sub(d.pos), 4 * dt);
      }
      d.vel.multiplyScalar(Math.pow(0.25, dt));
      d.pos.addScaledVector(d.vel, dt);
      if (mob && d.hitCD <= 0 && d.pos.distanceTo(mob.pos) < mob.radius + 0.7) {
        this._damageMob(mob, d.damage, d.vel.clone().multiplyScalar(0.5));
        d.hitCD = 0.4;
      }
      for (const orb of this.orbs) {
        if (!orb.collected && (orb.type === 'heal' || orb.type === 'ammo' || orb.type === 'research') && d.pos.distanceTo(orb.mesh.position) < 1.2) {
          this._collectOrb(orb);
        }
      }
    }

    // Companion tech bots orbiting player!
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      bot.angle += dt * 1.4;
      const targetPos = new THREE.Vector3(
        pPos.x + Math.cos(bot.angle + i * 2.1) * 2.3,
        pPos.y + 1.65 + Math.sin(this.elapsed * 3 + i) * 0.35,
        pPos.z + Math.sin(bot.angle + i * 2.1) * 2.3
      );
      bot.mesh.group.position.lerp(targetPos, Math.min(1, dt * 6));
      bot.mesh.body.rotation.y += dt * 2.4;
      bot.cd -= dt;
      if (bot.cd <= 0) {
        const mob = this._findNearestMob(bot.mesh.group.position, 28);
        if (mob) {
          const dir = mob.pos.clone().sub(bot.mesh.group.position).normalize();
          if (bot.kind === 'laser') {
            bot.cd = 0.45;
            this._spawnBeam(bot.mesh.group.position.clone(), mob.pos.clone(), 0xef4444, 0.04, 0.09);
            this._damageMob(mob, 6 * this.tech.mods.dmgMul, dir.multiplyScalar(2));
          } else {
            bot.cd = bot.kind === 'missile' ? 1.5 : 0.72;
            const color = bot.kind === 'foam' ? 0x38bdf8 : bot.kind === 'plasma' ? 0xf97316 : 0x22252a;
            this._spawnProjectile(bot.mesh.group.position.clone(), dir.multiplyScalar(32), {
              type: bot.kind, damage: 9 * this.tech.mods.dmgMul, color, radius: 0.14, life: 2.0, homing: bot.kind === 'missile', foam: bot.kind === 'foam',
            });
          }
        }
      }
    }
  }

  _stepPlayer(dt) {
    const p = this.player;
    const w = this.world;

    if (this.keys.has('ArrowLeft')) p.yaw += dt * 2.1;
    if (this.keys.has('ArrowRight')) p.yaw -= dt * 2.1;
    if (this.keys.has('ArrowUp')) p.pitch = THREE.MathUtils.clamp(p.pitch + dt * 1.6, -1.3, 1.3);
    if (this.keys.has('ArrowDown')) p.pitch = THREE.MathUtils.clamp(p.pitch - dt * 1.6, -1.3, 1.3);

    p.fireCD = Math.max(0, p.fireCD - dt);
    p.hurtCD = Math.max(0, p.hurtCD - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    this.plasmaCD = Math.max(0, this.plasmaCD - dt);
    this.assemblerCD = Math.max(0, this.assemblerCD - dt);
    this.wormholeCD = Math.max(0, this.wormholeCD - dt);
    this.portalShotCD = Math.max(0, this.portalShotCD - dt);

    p.crouching = this.keys.has('KeyC') || this.keys.has('ControlLeft');
    p.hh = p.crouching ? 0.58 : 0.95;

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

    const field = FIELDS[p.fieldIdx];
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = (sprint ? 16.5 : 12.2) * (p.crouching ? 0.62 : 1) * this.tech.mods.speedMul * (field.speedMul || 1);

    if (this.freeFly) {
      const flySpeed = sprint ? 32 : 18;
      p.vx = ix * flySpeed; p.vz = iz * flySpeed;
      p.vy = (this.keys.has('Space') ? 1 : 0) * flySpeed - (p.crouching ? 1 : 0) * flySpeed;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      return 1;
    }

    const accel = p.grounded ? 68 : 28;
    p.vx += (ix * maxSpeed - p.vx) * Math.min(1, accel * dt);
    p.vz += (iz * maxSpeed - p.vz) * Math.min(1, accel * dt);

    // Active field behavior (ALL 12 original fields!)
    const fieldId = field.id;
    const usingField = this.mouseDownR || this.keys.has('KeyF');
    let timeScale = 1;
    p.cloaked = false;
    this.shieldMesh.visible = false;
    this.fieldLine.visible = false;
    this.grappleLine.visible = false;

    // Standing Wave: 3 permanently orbiting shields
    if (fieldId === 'standing wave') {
      this.standingWave.group.visible = true;
      this.standingWave.group.position.set(p.x, p.y, p.z);
      this.standingWave.shields.forEach((s, i) => {
        s.rotation.y = this.elapsed * (1.8 + i * 0.4) + i * 2.1;
        s.rotation.z = Math.sin(this.elapsed * 2 + i) * 0.5;
      });
    } else {
      this.standingWave.group.visible = false;
    }

    // Perfect Diamagnetism: passive repulsive shield
    if (fieldId === 'perfect diamagnetism') {
      this.shieldMesh.visible = true;
      this.shieldMesh.position.set(p.x, p.y, p.z);
      this.shieldMesh.material.color.setHex(0x0891b2);
      this.shieldMesh.rotation.y += dt * 1.6;
    }

    if (usingField && this.stats.energy > 1) {
      if (fieldId === 'time dilation') {
        timeScale = 0.28;
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
      } else if (fieldId === 'negative mass') {
        p.vy += w.gravityBase * 1.65 * w.gravityDir * dt;
        p.vy = THREE.MathUtils.clamp(p.vy, -14, 14);
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
      } else if (fieldId === 'metamaterial cloaking') {
        p.cloaked = true;
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
      } else if (fieldId === 'plasma torch') {
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
        const eye = this._getEyePos();
        const dir = this._getLookDir();
        const hit = raycastWorld(eye, dir, w, 10.5, this.mobs);
        const end = hit ? hit.point : eye.clone().addScaledVector(dir, 10.5);
        this._spawnBeam(eye.clone().add(new THREE.Vector3(0, -0.2, 0)), end, 0xf97316, 0.16, 0.06);
        if (this.plasmaCD <= 0 && hit) {
          this.plasmaCD = 0.07;
          if (hit.kind === 'mob') this._damageMob(hit.target, 9 * this.tech.mods.dmgMul, dir.multiplyScalar(5), hit.point);
          else if (hit.kind === 'body') { hit.target.vx += dir.x * 4; hit.target.vy += dir.y * 4; hit.target.vz += dir.z * 4; }
        }
      } else if (fieldId === 'molecular assembler') {
        if (this.assemblerCD <= 0 && this.stats.energy >= 30) {
          this.assemblerCD = 0.85;
          this.stats.energy -= 30;
          const eye = this._getEyePos();
          const dir = this._getLookDir();
          if (Math.random() < 0.6) this._spawnDrone(eye.addScaledVector(dir, 1.4), dir.multiplyScalar(12), 14 * this.tech.mods.dmgMul);
          else this.spawnOrb(this.stats.health < this.stats.maxHealth * 0.8 ? 'heal' : 'ammo', eye.x + dir.x * 2, eye.y, eye.z + dir.z * 2);
          sfx.grab();
        }
      } else if ((fieldId === 'field emitter' || fieldId === 'pilot wave') && p.heldBody) {
        this.fieldLine.visible = true;
        this.fieldLineGeo.setFromPoints([this._getEyePos().add(new THREE.Vector3(0, -0.25, 0)), new THREE.Vector3(p.heldBody.x, p.heldBody.y, p.heldBody.z)]);
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
      } else if (fieldId === 'grappling hook' && p.grapplePoint) {
        this.grappleLine.visible = true;
        this.grappleLineGeo.setFromPoints([new THREE.Vector3(p.x, p.y, p.z), p.grapplePoint]);
        const toPt = p.grapplePoint.clone().sub(new THREE.Vector3(p.x, p.y, p.z));
        if (toPt.length() > 2.2) {
          toPt.normalize();
          p.vx += toPt.x * 38 * dt; p.vy += toPt.y * 38 * dt; p.vz += toPt.z * 38 * dt;
        }
        this.stats.energy = Math.max(0, this.stats.energy - field.drain * dt);
      }
    } else {
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + this.stats.energyRegen * this.tech.mods.energyRegenMul * dt);
    }

    this.avatar.setCloakAlpha(p.cloaked ? 0.2 : 1.0);
    sfx.setTimeScale(timeScale);

    p.vy -= w.gravityBase * w.gravityDir * dt * (timeScale < 1 ? 0.85 : 1);

    if (p.jumpBuf > 0 && p.coyote > 0) {
      p.vy = 14.2 * this.tech.mods.jumpMul * w.gravityDir;
      p.grounded = false; p.coyote = 0; p.jumpBuf = 0;
      sfx.jump();
    }

    const wasGrounded = p.grounded;
    const preVy = p.vy;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;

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
      p.coyote = 0.14 + this.tech.mods.coyoteBonus;
      p.x += col.carryX * dt; p.y += col.carryY * dt;
      if (!wasGrounded && Math.abs(preVy) > 5) {
        sfx.land(Math.min(1, Math.abs(preVy) / 22));
        // Authentic tungsten carbide fall damage!
        if (this.tech.mods.isFallingDamage && Math.abs(preVy) > 22) {
          this._damagePlayer(Math.min(45, (Math.abs(preVy) - 20) * 2.2));
        }
      }
    }

    for (const b of w.bodies) {
      if (b.held) continue;
      const dx = b.x - p.x, dy = b.y - p.y, dz = b.z - p.z;
      const ox = b.w * 0.5 + p.hw - Math.abs(dx);
      const oy = b.h * 0.5 + p.hh - Math.abs(dy);
      const oz = b.d * 0.5 + p.hd - Math.abs(dz);
      if (ox > 0 && oy > 0 && oz > 0) {
        if (oy < ox && oy < oz && dy < 0) {
          p.y += oy; p.grounded = true; p.coyote = 0.14;
          if (p.vy < 0) p.vy = 0;
        } else {
          const push = Math.min(ox, oz) * 0.5;
          if (ox < oz) { const s = dx >= 0 ? 1 : -1; b.x += s * push; b.vx += s * 4.5 * dt * 10; p.x -= s * push * 0.5; }
          else { const s = dz >= 0 ? 1 : -1; b.z += s * push; b.vz += s * 4.5 * dt * 10; p.z -= s * push * 0.5; }
        }
      }
    }

    for (const ls of w.lasers) {
      if (ls.isOn && distToSegment3D(new THREE.Vector3(p.x, p.y, p.z), ls.p1, ls.p2) < 0.72) this._damagePlayer(16);
    }

    if (p.y < w.bounds.minY - 22) {
      if (w.fallMode === 'position' || w.name === 'chute') { p.y = w.bounds.maxY + 2; p.vy = Math.max(-24, p.vy); }
      else { this._damagePlayer(12); p.x = w.spawnPos.x; p.y = w.spawnPos.y + 1.2; p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0; }
    } else if (p.y > w.bounds.maxY + 30 && w.gravityDir < 0) {
      p.y = w.bounds.minY + 3; p.vy = 0;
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
        if (m.flashTimer <= 0) { m.mat.emissive.setHex(0x000000); m.mat.emissiveIntensity = 0; }
      }
      if (m.foamSlow > 0) {
        m.foamSlow -= dt;
        m.foamDot -= dt;
        if (m.foamDot <= 0) { m.foamDot = 0.45; this._damageMob(m, 3, null); }
      }
      const slowMul = m.foamSlow > 0 ? 0.42 : 1;

      const toPlayer = pPos.clone().sub(m.pos);
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(1, 0, 0);

      m.body.rotation.y += dt * (m.isBoss ? 0.8 : 1.5) * slowMul;
      m.body.rotation.x += dt * (m.type === 'starter' ? 1.8 : 0.4) * slowMul;
      for (let i = 0; i < m.shieldRings.length; i++) {
        m.shieldRings[i].rotation.y += dt * (1.2 + i * 0.4) * slowMul;
        m.shieldRings[i].rotation.z -= dt * (0.6 + i * 0.25) * slowMul;
      }

      if (!this.player.cloaked) {
        if (m.hovering) {
          const targetY = pPos.y + (m.isBoss ? 3.5 : 1.8) + Math.sin(this.elapsed * 2 + m.baseY) * 1.1;
          m.vel.y += (targetY - m.pos.y) * 2.8 * dt * slowMul;
          if (dist > (m.isBoss ? 12 : 9) && dist < 48) { m.vel.x += dir.x * m.speed * dt * slowMul; m.vel.z += dir.z * m.speed * dt * slowMul; }
        } else {
          m.vel.y -= this.world.gravityBase * dt;
          if (dist > 2.2 && dist < 44) { m.vel.x += dir.x * m.speed * 1.4 * dt * slowMul; m.vel.z += dir.z * m.speed * 1.4 * dt * slowMul; }
        }
      } else if (!m.hovering) {
        m.vel.y -= this.world.gravityBase * dt;
      }

      m.vel.multiplyScalar(Math.pow(0.25, dt));
      m.pos.addScaledVector(m.vel, dt);

      const mEnt = { x: m.pos.x, y: m.pos.y, z: m.pos.z, vx: m.vel.x, vy: m.vel.y, vz: m.vel.z, hw: m.radius, hh: m.radius, hd: m.radius };
      resolveWorldCollisions(mEnt, this.world, { gravDir: 1, stepUp: 0.35 });
      m.pos.set(mEnt.x, mEnt.y, mEnt.z); m.vel.set(mEnt.vx, mEnt.vy, mEnt.vz);

      if (dist < m.radius + 1.05) {
        this._damagePlayer(m.type === 'bomber' ? 22 : 12);
        m.vel.addScaledVector(dir, -10);
      }

      m.attackTimer -= dt * slowMul;
      if (!this.player.cloaked && m.attackTimer <= 0 && dist < 42) {
        if (m.isBoss) {
          m.attackTimer = m.phase === 2 ? 0.9 : 1.45;
          const count = m.phase === 2 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (count - 1) / 2) * 0.16);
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
        if (pr.explodeOnExpire) this._explode(pr.pos, pr.splash || 6, pr.damage);
        this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
      }

      if (pr.homing && !pr.fromMob) {
        const mob = this._findNearestMob(pr.pos, 32);
        if (mob) {
          const speed = pr.vel.length();
          const want = mob.pos.clone().sub(pr.pos).normalize();
          pr.vel.lerp(want.multiplyScalar(speed), Math.min(1, dt * (pr.type === 'spore' ? 3.5 : 5.2)));
        }
      }
      if (pr.gravity) pr.vel.y -= this.world.gravityBase * 0.72 * dt;

      // Armed proximity mine check
      if (pr.mine && pr.armed) {
        const mob = this._findNearestMob(pr.pos, 3.4);
        if (mob) {
          this._explode(pr.pos, pr.splash, pr.damage);
          this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
        }
        continue;
      }

      const stepLen = pr.vel.length() * dt;
      const dir = pr.vel.lengthSq() > 1e-4 ? pr.vel.clone().normalize() : new THREE.Vector3(0, -1, 0);

      if (!pr.fromMob) {
        const hit = raycastWorld(pr.pos, dir, this.world, stepLen + pr.radius, this.mobs);
        if (hit) {
          if (hit.kind === 'mob') {
            if (pr.foam) { hit.target.foamSlow = 4.0; }
            if (pr.pull) {
              const pullDir = pPos.clone().sub(hit.target.pos).normalize();
              hit.target.vel.addScaledVector(pullDir, 18);
            }
            this._damageMob(hit.target, pr.damage, pr.pull ? null : pr.vel.clone().multiplyScalar(0.18), hit.point);
            if (pr.splash) this._explode(hit.point, pr.splash, pr.damage);
            if (!pr.pierce) { this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue; }
          } else if (hit.kind === 'body') {
            if (pr.pull) {
              const pullDir = pPos.clone().sub(hit.point).normalize();
              hit.target.vx += pullDir.x * 16; hit.target.vy += pullDir.y * 12 + 4; hit.target.vz += pullDir.z * 16;
            } else {
              hit.target.vx += dir.x * 7; hit.target.vy += dir.y * 5 + 2; hit.target.vz += dir.z * 7;
            }
            if (pr.splash && !pr.mine) this._explode(hit.point, pr.splash, pr.damage);
            if (pr.bounces > 0) { pr.vel.reflect(hit.normal).multiplyScalar(0.92); pr.bounces--; sfx.bounce(); }
            else { this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue; }
          } else if (pr.mine) {
            pr.armed = true;
            pr.vel.set(0, 0, 0);
            pr.pos.copy(hit.point).addScaledVector(hit.normal, 0.14);
            continue;
          } else if (pr.bounces > 0 || hit.kind === 'mirror') {
            pr.vel.reflect(hit.normal).multiplyScalar(pr.type === 'superball' ? 0.98 : 0.72);
            pr.pos.copy(hit.point).addScaledVector(hit.normal, pr.radius + 0.05);
            pr.bounces = Math.max(0, pr.bounces - 1);
            sfx.bounce();
            this._spawnParticles(hit.point, 0x7dd3fc, 3, 4);
            continue;
          } else {
            if (pr.splash) this._explode(hit.point, pr.splash, pr.damage);
            else this._spawnParticles(hit.point, pr.color, 3, 4);
            this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); continue;
          }
        }
      } else {
        // Enemy bolt deflected by Standing Wave OR Perfect Diamagnetism!
        if ((this.shieldMesh.visible || this.standingWave.group.visible) && pr.pos.distanceTo(pPos) < 2.65) {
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
      if (pr.type === 'wave') pr.mesh.scale.addScalar(dt * 2.2);
    }
  }

  _explode(center, radius, damage) {
    sfx.explode();
    this._spawnParticles(center, 0xf97316, 18, 14);
    for (const m of this.mobs) {
      if (!m.alive) continue;
      const d = m.pos.distanceTo(center);
      if (d < radius) this._damageMob(m, damage * (1 - d / (radius * 1.4)), m.pos.clone().sub(center).normalize().multiplyScalar(18), m.pos);
    }
    for (const b of this.world.bodies) {
      const d = Math.hypot(b.x - center.x, b.y - center.y, b.z - center.z);
      if (d < radius && d > 0.1) {
        const f = (1 - d / radius) * 20;
        b.vx += ((b.x - center.x) / d) * f; b.vy += ((b.y - center.y) / d) * f + 6; b.vz += ((b.z - center.z) / d) * f;
      }
    }
  }

  _stepVFX(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) { this.scene.remove(b.mesh); this.beams.splice(i, 1); }
      else b.mesh.material.opacity = b.life / b.maxLife;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { this.scene.remove(pt.mesh); this.particles.splice(i, 1); }
      else { pt.vel.y -= 16 * dt; pt.mesh.position.addScaledVector(pt.vel, dt); pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 2)); }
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
      this.camera.position.set(cx + Math.sin(this.titleAngle) * 28, p.y + 10, Math.cos(this.titleAngle) * 26);
      this.camera.lookAt(cx, p.y + 1.5, 0);
      return;
    }

    const targetRoll = w.gravityDir < 0 ? Math.PI : 0;
    this.camRoll = THREE.MathUtils.lerp(this.camRoll, targetRoll, Math.min(1, dt * 6));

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
    if (this.avatar.armR) this.avatar.armR.rotation.x = -p.pitch * 0.4;
    if (this.avatar.torso) this.avatar.torso.position.y = p.crouching ? -0.05 : 0.24 + Math.abs(swing) * 0.05;

    const targetFov = THREE.MathUtils.clamp(74 + Math.max(0, speed - 12) * 0.9, 74, 86);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === '1P') {
      this.viewModel.group.visible = true;
      this.avatar.group.visible = false;
      this.camera.position.copy(this._getEyePos());
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = p.yaw;
      this.camera.rotation.x = p.pitch * w.gravityDir;
      this.camera.rotation.z = this.camRoll;
      this.recoil = THREE.MathUtils.lerp(this.recoil, 0, Math.min(1, dt * 16));
      this.viewModel.group.position.z = -0.46 + this.recoil;
      this.viewModel.group.position.y = -0.25 + Math.sin(this.elapsed * 10) * Math.min(0.018, speed * 0.0014);
      this.viewModel.animate(dt);
    } else if (this.cameraMode === '3P') {
      this.viewModel.group.visible = false;
      this.avatar.group.visible = true;
      const anchor = new THREE.Vector3(p.x, p.y + 1.15 * w.gravityDir, p.z);
      const back = new THREE.Vector3(
        Math.sin(p.yaw) * Math.cos(p.pitch * 0.55),
        (0.28 - Math.sin(p.pitch * 0.65) * 0.5) * w.gravityDir,
        Math.cos(p.yaw) * Math.cos(p.pitch * 0.55)
      ).normalize();
      const desiredDist = 7.4;
      const hit = raycastWorld(anchor, back, w, desiredDist, []);
      const safeDist = hit ? Math.max(1.8, hit.t - 0.55) : desiredDist;
      const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const camTarget = anchor.clone().addScaledVector(back, safeDist).addScaledVector(right, 0.72);
      this.camera.position.lerp(camTarget, Math.min(1, dt * 16));
      this.camera.lookAt(anchor.clone().addScaledVector(right, 0.5).addScaledVector(back, -8));
      this.camera.rotation.z += this.camRoll;
    } else {
      this.viewModel.group.visible = false;
      this.avatar.group.visible = true;
      this.camera.position.lerp(new THREE.Vector3(p.x, p.y + 2.5, Math.max(22, w.halfZ + 12)), Math.min(1, dt * 8));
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
      this._stepDronesAndBots(dt * timeScale);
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
