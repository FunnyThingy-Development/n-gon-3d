// Authentic landgreen/n-gon catalogs: all 12 playable guns, all 12 fields,
// and original difficulty tiers & power-up orb specs.

export const DIFFICULTIES = [
  { mode: 1, name: 'easy', label: 'Easy (1)', mobDmg: 0.5, playerDmg: 1.4, healScale: 1.4, color: '#10b981', desc: '0.5x damage taken · 1.4x damage dealt' },
  { mode: 2, name: 'normal', label: 'Normal (2)', mobDmg: 1.0, playerDmg: 1.0, healScale: 1.0, color: '#0ea5e9', desc: 'standard n-gon simulation balance' },
  { mode: 3, name: 'hard', label: 'Hard (3)', mobDmg: 1.75, playerDmg: 0.85, healScale: 0.82, color: '#f59e0b', desc: '1.75x damage taken · higher tier mobs' },
  { mode: 4, name: 'why', label: 'Why (4)', mobDmg: 3.0, playerDmg: 0.7, healScale: 0.6, color: '#ef4444', desc: '3.0x damage taken · lethal simulation' },
];

// All 12 active playable guns from landgreen/n-gon/js/bullet.js
export const WEAPONS = [
  {
    id: 'nail gun', name: 'nail gun', cooldown: 0.14, damage: 11, speed: 56,
    ammoStart: 120, ammoPack: 24, cost: 1, color: 0x33363b, spread: 0.015,
    desc: 'rapid-fire magnetic nails with light knockback',
  },
  {
    id: 'shotgun', name: 'shotgun', cooldown: 0.58, damage: 8.5, pellets: 9, speed: 48,
    ammoStart: 24, ammoPack: 6, cost: 1, color: 0x4b5563, spread: 0.11,
    desc: 'fire a tight spread of 9 kinetic slugs with recoil',
  },
  {
    id: 'super balls', name: 'super balls', cooldown: 0.34, damage: 13, pellets: 3, speed: 34,
    ammoStart: 42, ammoPack: 9, cost: 1, color: 0x0ea5e9, spread: 0.08, bounces: 7,
    desc: 'fire 3 balls that retain momentum and kinetic energy after collisions',
  },
  {
    id: 'wave', name: 'wave', cooldown: 0.52, damage: 24, speed: 24,
    ammoStart: 30, ammoPack: 7, cost: 1, color: 0x06b6d4,
    desc: 'emit a phase-coherent wave packet that pierces cover and disrupts mobs',
  },
  {
    id: 'missiles', name: 'missiles', cooldown: 0.68, damage: 44, speed: 26,
    ammoStart: 18, ammoPack: 4, cost: 1, color: 0xf97316, splash: 6.4, homing: true,
    desc: 'launch homing missiles that target mobs and explode on impact',
  },
  {
    id: 'grenades', name: 'grenades', cooldown: 0.62, damage: 52, speed: 22,
    ammoStart: 18, ammoPack: 5, cost: 1, color: 0x65a30d, splash: 7.2, bounces: 4,
    desc: 'lob a bouncy grenade that explodes on contact or after 1.3 seconds',
  },
  {
    id: 'spores', name: 'spores', cooldown: 0.48, damage: 12, pellets: 4, speed: 15,
    ammoStart: 32, ammoPack: 8, cost: 1, color: 0xa855f7, homing: true,
    desc: 'release seeking biological spores that swarm and corrode nearby mobs',
  },
  {
    id: 'drones', name: 'drones', cooldown: 0.56, damage: 16, speed: 18,
    ammoStart: 18, ammoPack: 5, cost: 1, color: 0x0d9488,
    desc: 'deploy autonomous drones that smash mobs and fetch nearby power ups',
  },
  {
    id: 'foam', name: 'foam', cooldown: 0.14, damage: 6, pellets: 2, speed: 28,
    ammoStart: 85, ammoPack: 18, cost: 1, color: 0x38bdf8, spread: 0.13,
    desc: 'spray bubbly foam that sticks to mobs, slows them, and deals damage over time',
  },
  {
    id: 'harpoon', name: 'harpoon', cooldown: 0.62, damage: 38, speed: 46,
    ammoStart: 24, ammoPack: 6, cost: 1, color: 0x64748b,
    desc: 'fire a high-impact tethered spear that pierces mobs and pulls blocks toward you',
  },
  {
    id: 'mine', name: 'mine', cooldown: 0.55, damage: 58, speed: 18,
    ammoStart: 18, ammoPack: 5, cost: 1, color: 0xdc2626, splash: 7.5,
    desc: 'toss proximity mines that arm on impact and detonate near mobs',
  },
  {
    id: 'laser', name: 'laser', cooldown: 0.06, damage: 6,
    ammoStart: 140, ammoPack: 32, cost: 1, color: 0xef4444, instant: true,
    desc: 'emit collimated coherent light that reflects off walls, mirrors, and blocks',
  },
];

// All 12 original field upgrades from landgreen/n-gon/js/player.js
export const FIELDS = [
  { id: 'field emitter', name: 'field emitter', color: 0x0ea5e9, drain: 14, desc: 'initial field · deflect mobs and throw blocks using energy' },
  { id: 'standing wave', name: 'standing wave', color: 0x06b6d4, drain: 0, maxEnergyBonus: 150, desc: '3 oscillating shields permanently active · +150 max energy' },
  { id: 'perfect diamagnetism', name: 'perfect diamagnetism', color: 0x0891b2, drain: 0, defenseMul: 0.72, desc: 'deflecting drains no energy · passive repulsive shield stays active' },
  { id: 'negative mass', name: 'negative mass', color: 0x3b82f6, drain: 22, defenseMul: 0.8, desc: 'use energy to nullify gravity and float upward across vertical gaps' },
  { id: 'molecular assembler', name: 'molecular assembler', color: 0x10b981, drain: 34, desc: 'spend energy to synthesize attack drones and repair ammo/health' },
  { id: 'plasma torch', name: 'plasma torch', color: 0xf97316, drain: 32, desc: 'project a short-range plasma arc that rapidly burns mobs and blocks' },
  { id: 'time dilation', name: 'time dilation', color: 0x22d3ee, drain: 28, speedMul: 1.25, desc: 'use energy to slow time across mobs, bullets, lasers, and movers' },
  { id: 'metamaterial cloaking', name: 'metamaterial cloaking', color: 0x64748b, drain: 18, defenseMul: 0.6, desc: '0.6x damage taken · cloak to break enemy line-of-sight targeting' },
  { id: 'pilot wave', name: 'pilot wave', color: 0x6366f1, drain: 16, desc: 'guide projectiles and blocks toward aim vector while deflecting threats' },
  { id: 'wormhole', name: 'wormhole', color: 0x8b5cf6, drain: 40, desc: 'place/return to a linked wormhole fold ahead of your aim point' },
  { id: 'grappling hook', name: 'grappling hook', color: 0x475569, drain: 10, desc: 'fire a kinetic tether to any surface or block and pull/swing across' },
  { id: 'portal', name: 'portal', color: 0x0284c7, drain: 22, desc: 'shoot paired blue & orange surface portals onto walls and floors' },
];

// Authentic n-gon power-up orb specs (matching powerup.js visual palette)
export const POWERUP_TYPES = {
  heal: { label: '+', color: 0x34d399, emissive: 0x10b981, radius: 0.42 },
  ammo: { label: 'A', color: 0xcbd5e1, emissive: 0x64748b, radius: 0.42 },
  research: { label: 'R', color: 0x38bdf8, emissive: 0x0284c7, radius: 0.46 },
  tech: { label: 'T', color: 0x0ea5e9, emissive: 0x0369a1, radius: 0.56 },
  gun: { label: 'G', color: 0x0d9488, emissive: 0x0f766e, radius: 0.56 },
  field: { label: 'F', color: 0x6366f1, emissive: 0x4338ca, radius: 0.56 },
  coupling: { label: 'C', color: 0xe879f9, emissive: 0xa21caf, radius: 0.44 },
  difficulty: { label: 'D', color: 0xf97316, emissive: 0xc2410c, radius: 0.58 },
};
