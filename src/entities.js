// Minimalist geometric 3D models faithful to landgreen/n-gon's iconic clean vector aesthetic:
// - Player: matte white sphere body + hollow charcoal eye ring + sleek 2-segment dark legs
// - All 12 original guns from bullet.js with crisp #22252a drafting outlines
// - Companion bots (nail-bot, laser-bot, foam-bot, plasma-bot, missile-bot, orbital)
// - Power-up orbs matching n-gon's exact visual palette
// - Pure Platonic-solid n-gon enemies & multi-ring Final Boss
import * as THREE from 'three';
import { WEAPONS, FIELDS, POWERUP_TYPES } from './original-data.js';

export { WEAPONS, FIELDS, POWERUP_TYPES };

function inkOutline(geom, color = 0x2c2f33, opacity = 0.85, threshold = 24) {
  return new THREE.LineSegments(
    new THREE.EdgesGeometry(geom, threshold),
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })
  );
}

// Faithful iconic n-gon player: clean white sphere body, hollow charcoal ring eye,
// and two sleek minimalist 2-segment dark legs.
export function createPlayerAvatar() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f7,
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 1,
  });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x2e3136, transparent: true, opacity: 1 });
  const legMatFront = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.85, metalness: 0.05, transparent: true, opacity: 1 });
  const legMatBack = new THREE.MeshStandardMaterial({ color: 0x4d5158, roughness: 0.85, metalness: 0.05, transparent: true, opacity: 1 });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.24, 0);
  root.add(torsoPivot);

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 22), bodyMat);
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  torsoPivot.add(sphere);

  // Subtle silhouette rim ring (evokes n-gon's clean 2px #333 outline from every angle)
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x2e3136, side: THREE.BackSide, transparent: true, opacity: 1 });
  const backRim = new THREE.Mesh(new THREE.SphereGeometry(0.648, 24, 18), rimMat);
  torsoPivot.add(backRim);

  const headPivot = new THREE.Group();
  torsoPivot.add(headPivot);

  const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 10, 24), inkMat);
  eyeRing.position.set(0, 0.06, 0.615);
  headPivot.add(eyeRing);

  // Minimal slim floating weapon rod
  const armR = new THREE.Group();
  armR.position.set(0.56, -0.02, 0.14);
  torsoPivot.add(armR);

  const gun = new THREE.Group();
  const gunBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.13, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.6, transparent: true, opacity: 1 })
  );
  gunBody.position.set(0, 0, 0.26);
  gunBody.castShadow = true;
  gun.add(gunBody);
  const gunAccent = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.04, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0x333333, emissiveIntensity: 0.25 })
  );
  gunAccent.position.set(0, 0.055, 0.28);
  gun.add(gunAccent);
  armR.add(gun);

  const makeLeg = (xOff, mat) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, -0.18, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), mat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), mat);
    calf.position.set(0, -0.2, 0);
    calf.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.28), mat);
    foot.position.set(0, -0.39, 0.07);
    foot.castShadow = true;
    shin.add(calf, foot);
    hip.add(shin);

    root.add(hip);
    return { hip, shin };
  };

  const legL = makeLeg(-0.22, legMatBack);
  const legR = makeLeg(0.22, legMatFront);

  return {
    group: root,
    head: headPivot,
    torso: torsoPivot,
    armL: null,
    armR,
    legL: legL.hip,
    shinL: legL.shin,
    legR: legR.hip,
    shinR: legR.shin,
    gun,
    gunAccent,
    setCloakAlpha(alpha) {
      bodyMat.opacity = alpha;
      inkMat.opacity = alpha;
      rimMat.opacity = alpha;
      legMatFront.opacity = alpha;
      legMatBack.opacity = alpha;
      gunBody.material.opacity = alpha;
    },
  };
}

// Clean minimalist first-person weapon silhouettes for ALL 12 original n-gon guns
export function createWeaponViewModel() {
  const root = new THREE.Group();
  root.position.set(0.32, -0.25, -0.46);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.72, metalness: 0.04 });
  const greyMat = new THREE.MeshStandardMaterial({ color: 0xb0b5bd, roughness: 0.72, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2e3136, roughness: 0.65, metalness: 0.15 });

  const part = (g, geom, mat, pos = [0, 0, 0], rot = [0, 0, 0], outline = true) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    if (outline) m.add(inkOutline(geom, 0x22252a, 0.85));
    g.add(m);
    return m;
  };

  const models = {};

  // 0: nail gun
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.11, 0.13, 0.48), whiteMat, [0, 0, -0.1]);
    const bar = part(g, new THREE.BoxGeometry(0.055, 0.055, 0.28), darkMat, [0, 0.01, -0.44], [0, 0, 0], false);
    models['nail gun'] = { group: g, stripe: bar };
  }
  // 1: shotgun
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.15, 0.12, 0.44), whiteMat, [0, -0.01, -0.08]);
    const b1 = part(g, new THREE.CylinderGeometry(0.028, 0.028, 0.44, 12), darkMat, [-0.032, 0.02, -0.42], [Math.PI / 2, 0, 0], false);
    part(g, new THREE.CylinderGeometry(0.028, 0.028, 0.44, 12), darkMat, [0.032, 0.02, -0.42], [Math.PI / 2, 0, 0], false);
    models.shotgun = { group: g, stripe: b1 };
  }
  // 2: super balls
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.12, 0.1, 0.32), whiteMat, [0, -0.01, -0.04]);
    part(g, new THREE.BoxGeometry(0.028, 0.032, 0.34), darkMat, [-0.06, 0.0, -0.34], [0, 0, 0], false);
    part(g, new THREE.BoxGeometry(0.028, 0.032, 0.34), darkMat, [0.06, 0.0, -0.34], [0, 0, 0], false);
    const orb = part(g, new THREE.SphereGeometry(0.052, 16, 14), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 }), [0, 0, -0.34], [0, 0, 0], false);
    models['super balls'] = { group: g, stripe: orb, spinner: orb };
  }
  // 3: wave
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.11, 0.11, 0.32), whiteMat, [0, -0.01, 0]);
    const r = part(g, new THREE.TorusGeometry(0.095, 0.018, 10, 28), new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3 }), [0, 0.01, -0.3], [0, 0, 0], false);
    models.wave = { group: g, stripe: r, spinner: r };
  }
  // 4: missiles
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.18, 0.16, 0.48), greyMat, [0.02, 0.01, -0.14]);
    const tip = part(g, new THREE.BoxGeometry(0.19, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: 0xf97316 }), [0.02, 0.01, -0.37], [0, 0, 0], false);
    models.missiles = { group: g, stripe: tip };
  }
  // 5: grenades
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.14, 0.14, 0.34), whiteMat, [0, -0.01, -0.06]);
    const drum = part(g, new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12), greyMat, [0, 0.01, -0.3], [Math.PI / 2, 0, 0]);
    const tip = part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.5 }), [0, 0.01, -0.44], [Math.PI / 2, 0, 0], false);
    models.grenades = { group: g, stripe: tip, spinner: drum };
  }
  // 6: spores
  {
    const g = new THREE.Group();
    part(g, new THREE.CylinderGeometry(0.065, 0.08, 0.38, 6), whiteMat, [0, 0, -0.14], [Math.PI / 2, 0, 0]);
    const orb = part(g, new THREE.IcosahedronGeometry(0.065, 0), new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.45 }), [0, 0.02, -0.38], [0, 0, 0], false);
    models.spores = { group: g, stripe: orb, spinner: orb };
  }
  // 7: drones
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.14, 0.09, 0.38), greyMat, [0, -0.02, -0.1]);
    const dr = part(g, new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.4 }), [0, 0.08, -0.26]);
    models.drones = { group: g, stripe: dr, spinner: dr };
  }
  // 8: foam
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.13, 0.13, 0.4), whiteMat, [0, -0.02, -0.08]);
    const tank = part(g, new THREE.SphereGeometry(0.065, 12, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }), [0, 0.1, -0.14], [0, 0, 0], false);
    part(g, new THREE.CylinderGeometry(0.055, 0.032, 0.22, 10), darkMat, [0, -0.01, -0.36], [Math.PI / 2, 0, 0], false);
    models.foam = { group: g, stripe: tank };
  }
  // 9: harpoon
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.1, 0.12, 0.44), whiteMat, [0, -0.01, -0.08]);
    const tip = part(g, new THREE.ConeGeometry(0.048, 0.26, 4), darkMat, [0, 0.0, -0.44], [-Math.PI / 2, 0, 0], false);
    models.harpoon = { group: g, stripe: tip };
  }
  // 10: mine
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.16, 0.11, 0.36), greyMat, [0, -0.02, -0.06]);
    const disc = part(g, new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }), [0, 0.05, -0.32], [0, 0, 0], false);
    models.mine = { group: g, stripe: disc, spinner: disc };
  }
  // 11: laser
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.09, 0.1, 0.42), whiteMat, [0, 0, -0.06]);
    part(g, new THREE.CylinderGeometry(0.018, 0.018, 0.48, 10), darkMat, [0, 0.01, -0.44], [Math.PI / 2, 0, 0], false);
    const tip = part(g, new THREE.SphereGeometry(0.026, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }), [0, 0.01, -0.68], [0, 0, 0], false);
    models.laser = { group: g, stripe: tip };
  }

  Object.values(models).forEach((m) => {
    m.group.visible = false;
    root.add(m.group);
  });
  models['nail gun'].group.visible = true;

  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.85 })
  );
  muzzle.position.set(0, 0.01, -0.68);
  muzzle.visible = false;
  root.add(muzzle);

  return {
    group: root,
    models,
    muzzle,
    activeId: 'nail gun',
    stripe: models['nail gun'].stripe,
    setWeapon(id) {
      this.activeId = id;
      for (const [k, v] of Object.entries(models)) {
        v.group.visible = k === id;
      }
      if (models[id]) this.stripe = models[id].stripe;
    },
    animate(dt) {
      const m = models[this.activeId];
      if (m && m.spinner) {
        m.spinner.rotation.z += dt * 2.2;
      }
      if (this.muzzle.visible) {
        this.muzzle.scale.multiplyScalar(Math.max(0.1, 1 - dt * 24));
        if (this.muzzle.scale.x < 0.25) this.muzzle.visible = false;
      }
    },
    flash(colorHex = 0xfff3c4) {
      this.muzzle.material.color.setHex(colorHex);
      this.muzzle.scale.setScalar(1.2);
      this.muzzle.visible = true;
    },
  };
}

// Standing Wave's 3 permanent oscillating harmonic shields
export function createStandingWaveShields() {
  const g = new THREE.Group();
  const shields = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.075, 8, 22, Math.PI * 0.72),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.75 })
    );
    g.add(s);
    shields.push(s);
  }
  return { group: g, shields };
}

// Minimalist companion bot orb (nail-bot, laser-bot, foam-bot, plasma-bot, missile-bot, orbital)
export function createBotMesh(kind = 'nail') {
  const colorMap = {
    nail: 0x33363b,
    laser: 0xef4444,
    foam: 0x38bdf8,
    plasma: 0xf97316,
    missile: 0xd97706,
    orbital: 0x0d9488,
  };
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.65 })
  );
  body.add(inkOutline(body.geometry, colorMap[kind] || 0x2e3136, 0.9));
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: colorMap[kind] || 0x0ea5e9 })
  );
  g.add(body, core);
  return { group: g, body };
}

// Bouncy physical n-gon power-up orb matching original powerup.js colors
export function createPowerUpOrb(type = 'heal') {
  const spec = POWERUP_TYPES[type] || POWERUP_TYPES.heal;
  const g = new THREE.Group();
  const geom = type === 'tech' || type === 'gun' || type === 'field' || type === 'difficulty'
    ? new THREE.OctahedronGeometry(spec.radius, 0)
    : new THREE.SphereGeometry(spec.radius, 14, 12);
  const mat = new THREE.MeshStandardMaterial({
    color: spec.color,
    emissive: spec.emissive,
    emissiveIntensity: 0.28,
    roughness: 0.42,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.add(inkOutline(geom, 0x22252a, 0.85, 22));
  g.add(mesh);

  // Subtle floating halo ring on choice orbs so players immediately spot them in 3D
  if (type === 'tech' || type === 'gun' || type === 'field' || type === 'difficulty') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius + 0.22, 0.032, 8, 22),
      new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  return g;
}

// Pure minimalist geometric n-gon enemies
export function createMob(pos, type = 'starter', levelScale = 1) {
  const g = new THREE.Group();
  let radius = 0.72;
  let hp = 36 * levelScale;
  let speed = 6.2;
  let color = 0xd0d4da;
  let accent = 0xef4444;
  let isBoss = false;
  let hovering = false;

  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.76, metalness: 0.05 });
  const body = new THREE.Group();
  g.add(body);
  const shieldRings = [];

  let geom;
  if (type === 'shooter') {
    radius = 0.78; hp = 44 * levelScale; speed = 4.6;
    mat.color.setHex(0xbcc2cc); accent = 0xe11d48;
    hovering = true;
    geom = new THREE.OctahedronGeometry(radius, 0);
  } else if (type === 'laser') {
    radius = 0.82; hp = 56 * levelScale; speed = 3.2;
    mat.color.setHex(0x9ca3af); accent = 0xf97316;
    hovering = true;
    geom = new THREE.ConeGeometry(radius * 0.82, radius * 1.9, 4);
  } else if (type === 'bomber') {
    radius = 0.8; hp = 32 * levelScale; speed = 7.4;
    mat.color.setHex(0xc8a496); accent = 0xef4444;
    geom = new THREE.IcosahedronGeometry(radius * 0.92, 0);
  } else if (type === 'boss') {
    radius = 2.6; hp = 440 * levelScale; speed = 4.2;
    mat.color.setHex(0xe4e8ee); accent = 0x06b6d4;
    isBoss = true; hovering = true;
    geom = new THREE.DodecahedronGeometry(radius * 0.88, 0);
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 0.9 + i * 0.75, 0.09, 8, 36),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0x06b6d4 : 0x2e3136 })
      );
      r.rotation.x = i * 1.05;
      g.add(r);
      shieldRings.push(r);
    }
  } else {
    geom = new THREE.BoxGeometry(radius * 1.5, radius * 1.5, radius * 1.5);
  }

  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(inkOutline(geom, 0x2a2d33, 0.88, 18));
  body.add(mesh);

  const eye = new THREE.Mesh(
    new THREE.TorusGeometry(isBoss ? 0.42 : 0.14, isBoss ? 0.07 : 0.032, 8, 20),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  eye.position.set(0, type === 'starter' ? 0.12 : 0, isBoss ? radius * 0.86 : radius * 0.78);
  body.add(eye);

  g.position.copy(pos);

  return {
    type,
    group: g,
    body,
    mat,
    eye,
    shieldRings,
    pos: g.position,
    vel: new THREE.Vector3(),
    radius,
    hp,
    maxHp: hp,
    speed,
    isBoss,
    hovering,
    alive: true,
    attackTimer: 1.2 + Math.random() * 1.5,
    flashTimer: 0,
    foamSlow: 0,
    foamDot: 0,
    phase: 1,
    baseY: pos.y,
  };
}
