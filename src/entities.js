// Minimalist geometric 3D models faithful to landgreen/n-gon's iconic clean vector aesthetic:
// - Player: iconic matte white sphere body + hollow charcoal ring eye + sleek 2-segment dark legs
// - First-person weapons: clean geometric drafting-style silhouettes with thin charcoal ink edges
// - Enemies & Boss: pure regular n-gon solids in crisp matte tones with clean #333 edge outlines
import * as THREE from 'three';

export const WEAPONS = [
  { id: 'nail', name: 'Nail Gun', cooldown: 0.11, damage: 11, speed: 54, ammoMax: 160, cost: 1, color: 0x333333, spread: 0.015 },
  { id: 'shotgun', name: 'Shotgun', cooldown: 0.56, damage: 8, pellets: 8, speed: 46, ammoMax: 42, cost: 2, color: 0x4a4a4a, spread: 0.09 },
  { id: 'superball', name: 'Super Balls', cooldown: 0.24, damage: 16, speed: 34, ammoMax: 72, cost: 1, color: 0x0ea5e9, bounces: 7 },
  { id: 'wave', name: 'Wave', cooldown: 0.52, damage: 24, speed: 24, ammoMax: 40, cost: 2, color: 0x06b6d4 },
  { id: 'missile', name: 'Missiles', cooldown: 0.68, damage: 46, speed: 26, ammoMax: 24, cost: 2, color: 0xf97316, splash: 6.2 },
  { id: 'laser', name: 'Laser', cooldown: 0.06, damage: 5.5, ammoMax: 180, cost: 0.6, color: 0xef4444, instant: true },
];

export const FIELDS = [
  { id: 'emitter', name: 'Field Emitter', desc: 'Hold/throw blocks & deflect shots' },
  { id: 'wave', name: 'Standing Wave', desc: 'Reflective kinetic barrier sphere' },
  { id: 'time', name: 'Time Dilation', desc: 'Slow enemies, lasers, movers & gravity' },
  { id: 'negmass', name: 'Negative Mass', desc: 'Anti-gravity hover & high lift' },
  { id: 'grapple', name: 'Grappling Hook', desc: 'Swing across chasms & high balconies' },
];

export const TECH_POOL = [
  { id: 'overclock', name: 'Overclock', desc: '+22% fire rate across all guns.', apply: (s) => { s.fireRateMul *= 1.22; } },
  { id: 'ricochet', name: 'Ricochet Matrix', desc: 'Super Balls gain +4 bounces and +25% damage.', apply: (s) => { s.bonusBounces += 4; s.dmgMul *= 1.15; } },
  { id: 'supercap', name: 'Supercapacitor', desc: '+45 max energy & faster field recharge.', apply: (s) => { s.maxEnergy += 45; s.energyRegen *= 1.35; } },
  { id: 'lowg', name: 'Low-G Struts', desc: '+18% jump height & +12% movement speed.', apply: (s) => { s.jumpMul *= 1.18; s.speedMul *= 1.12; } },
  { id: 'armor', name: 'Kinetic Armor', desc: '+30 max health and full heal.', apply: (s) => { s.maxHealth += 30; s.health = s.maxHealth; } },
  { id: 'highyield', name: 'High-Yield Core', desc: '+30% weapon damage & larger missile blast.', apply: (s) => { s.dmgMul *= 1.3; s.splashMul *= 1.25; } },
  { id: 'magrip', name: 'Magnetic Grip', desc: 'Field Emitter grabs farther and throws 40% harder.', apply: (s) => { s.throwMul *= 1.4; } },
  { id: 'supply', name: 'Munitions Fabricator', desc: 'Refill all ammo & boost max ammo by +35%.', apply: (s) => { s.ammoMul *= 1.35; } },
];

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
  });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x2e3136 });
  const legMatFront = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.85, metalness: 0.05 });
  const legMatBack = new THREE.MeshStandardMaterial({ color: 0x4d5158, roughness: 0.85, metalness: 0.05 });

  // Torso/head sphere pivot (classic n-gon silhouette!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.24, 0);
  root.add(torsoPivot);

  const sphereGeo = new THREE.SphereGeometry(0.62, 28, 22);
  const sphere = new THREE.Mesh(sphereGeo, bodyMat);
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  torsoPivot.add(sphere);

  // Subtle silhouette rim ring (evokes n-gon's clean 2px #333 outline from every angle)
  const backRim = new THREE.Mesh(
    new THREE.SphereGeometry(0.648, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0x2e3136, side: THREE.BackSide })
  );
  torsoPivot.add(backRim);

  // Head pivot holds the signature hollow circle eye ring on the front face
  const headPivot = new THREE.Group();
  torsoPivot.add(headPivot);

  const eyeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.022, 10, 24),
    inkMat
  );
  eyeRing.position.set(0, 0.06, 0.615);
  headPivot.add(eyeRing);

  // Minimal slim weapon rod floating lightly beside body (matching n-gon's floating gun!)
  const armR = new THREE.Group();
  armR.position.set(0.56, -0.02, 0.14);
  torsoPivot.add(armR);

  const gun = new THREE.Group();
  const gunBodyGeo = new THREE.BoxGeometry(0.13, 0.13, 0.56);
  const gunBody = new THREE.Mesh(gunBodyGeo, new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.6 }));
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

  // Sleek 2-segment dark legs (like n-gon's calcLeg / drawLeg)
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
  };
}

// Clean minimalist first-person weapon silhouettes matching n-gon's drafting aesthetic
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

  // 0: Nail Gun — simple clean pneumatic bar
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.11, 0.13, 0.48), whiteMat, [0, 0, -0.1]);
    const bar = part(g, new THREE.BoxGeometry(0.055, 0.055, 0.28), darkMat, [0, 0.01, -0.44], [0, 0, 0], false);
    models.nail = { group: g, stripe: bar };
  }

  // 1: Shotgun — clean flat twin tube
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.15, 0.12, 0.44), whiteMat, [0, -0.01, -0.08]);
    const b1 = part(g, new THREE.CylinderGeometry(0.028, 0.028, 0.44, 12), darkMat, [-0.032, 0.02, -0.42], [Math.PI / 2, 0, 0], false);
    part(g, new THREE.CylinderGeometry(0.028, 0.028, 0.44, 12), darkMat, [0.032, 0.02, -0.42], [Math.PI / 2, 0, 0], false);
    models.shotgun = { group: g, stripe: b1 };
  }

  // 2: Super Balls — sleek minimalist open fork holding a cyan ball
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.12, 0.1, 0.32), whiteMat, [0, -0.01, -0.04]);
    part(g, new THREE.BoxGeometry(0.028, 0.032, 0.34), darkMat, [-0.06, 0.0, -0.34], [0, 0, 0], false);
    part(g, new THREE.BoxGeometry(0.028, 0.032, 0.34), darkMat, [0.06, 0.0, -0.34], [0, 0, 0], false);
    const orb = part(g, new THREE.SphereGeometry(0.052, 16, 14), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 }), [0, 0, -0.34], [0, 0, 0], false);
    models.superball = { group: g, stripe: orb, spinner: orb };
  }

  // 3: Wave — clean single thin ring emitter
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.11, 0.11, 0.32), whiteMat, [0, -0.01, 0]);
    const r = part(g, new THREE.TorusGeometry(0.095, 0.018, 10, 28), new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3 }), [0, 0.01, -0.3], [0, 0, 0], false);
    models.wave = { group: g, stripe: r, spinner: r };
  }

  // 4: Missiles — clean minimal chamfered box launcher
  {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.18, 0.16, 0.48), greyMat, [0.02, 0.01, -0.14]);
    const tip = part(g, new THREE.BoxGeometry(0.19, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: 0xf97316 }), [0.02, 0.01, -0.37], [0, 0, 0], false);
    models.missile = { group: g, stripe: tip };
  }

  // 5: Laser — slim straight optical rod with tiny red tip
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
  models.nail.group.visible = true;

  // Tiny subtle muzzle dot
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
    activeId: 'nail',
    stripe: models.nail.stripe,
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

// Pure minimalist geometric n-gon enemies (clean matte solids + crisp #333 ink outlines + tiny eye ring)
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
    // Two clean thin geometric orbital rings echoing n-gon's minimalist final boss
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
    // Starter: pure iconic cube-gon!
    geom = new THREE.BoxGeometry(radius * 1.5, radius * 1.5, radius * 1.5);
  }

  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(inkOutline(geom, 0x2a2d33, 0.88, 18));
  body.add(mesh);

  // Clean small n-gon eye dot / ring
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
    phase: 1,
    baseY: pos.y,
  };
}
