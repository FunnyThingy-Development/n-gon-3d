// Curated biome palettes, atmosphere, gravity, 3D expansion settings, and quirk descriptions
// for all 30 canonical landgreen/n-gon maps.

export const UNIQUE_MAPS = [
  'initial', 'reservoir', 'factory', 'interferometer', 'reactor', 'subway', 'final',
];

export const PLAYABLE_MAPS = [
  'labs', 'rooftops', 'skyscrapers', 'warehouse', 'highrise', 'office',
  'aerie', 'satellite', 'sewers', 'testChamber', 'pavilion', 'lock',
  'towers', 'flocculation', 'gravitron', 'substructure', 'corridor',
  'furnace', 'superstructure', 'HVAC', 'chute', 'refinery', 'vault',
];

export const ALL_MAP_NAMES = [...UNIQUE_MAPS, ...PLAYABLE_MAPS];

const BIOMES = {
  lab: {
    sky: 0xe6e9ef, fog: 0xdce1ea, fogDensity: 0.0055,
    wall: '#dfe3ea', seam: '#aeb7c4', floor: '#cfd5de', block: '#b8bec8',
    ambient: 0xffffff, sun: 0xfff8ee, sunInt: 1.25, accent: 0x0ea5e9,
    fluidA: '#0d9488', fluidB: '#2dd4bf', outdoor: false,
  },
  skyline: {
    sky: 0xcbe0f5, fog: 0xd8e8f8, fogDensity: 0.0038,
    wall: '#d8dee8', seam: '#9aa6b8', floor: '#c2cad6', block: '#9ca6b4',
    ambient: 0xe8f2ff, sun: 0xfff2d6, sunInt: 1.5, accent: 0xf97316,
    fluidA: '#0284c7', fluidB: '#38bdf8', outdoor: true,
  },
  industrial: {
    sky: 0xd6d8dc, fog: 0xc7ccd3, fogDensity: 0.0062,
    wall: '#cdd1d7', seam: '#8f96a0', floor: '#b6bcc5', block: '#a2a8b1',
    ambient: 0xf1f5f9, sun: 0xffefd5, sunInt: 1.15, accent: 0xf59e0b,
    fluidA: '#15803d', fluidB: '#4ade80', outdoor: false,
  },
  furnace: {
    sky: 0x3b2c26, fog: 0x4b3328, fogDensity: 0.0072,
    wall: '#7c6d67', seam: '#4a3d38', floor: '#5d504b', block: '#8c7a70',
    ambient: 0xffd2b3, sun: 0xff8c42, sunInt: 1.35, accent: 0xff5a1f,
    fluidA: '#c2410c', fluidB: '#fb923c', outdoor: false,
  },
  subway: {
    sky: 0x454d58, fog: 0x3b424c, fogDensity: 0.0068,
    wall: '#8c94a0', seam: '#4a515c', floor: '#707884', block: '#a6aeb8',
    ambient: 0xe2e8f0, sun: 0xfff5d6, sunInt: 1.15, accent: 0xfbbf24,
    fluidA: '#0f766e', fluidB: '#2dd4bf', outdoor: false,
  },
  orbital: {
    sky: 0x0b1020, fog: 0x0e162a, fogDensity: 0.0032,
    wall: '#d2dae6', seam: '#8595ad', floor: '#b8c3d4', block: '#94a3b8',
    ambient: 0x99b8e6, sun: 0xffffff, sunInt: 1.75, accent: 0x38bdf8,
    fluidA: '#0369a1', fluidB: '#38bdf8', outdoor: true, isSpace: true,
  },
  reactor: {
    sky: 0xc7d8df, fog: 0xb7cdd6, fogDensity: 0.0052,
    wall: '#d4dde2', seam: '#879aa4', floor: '#becbd1', block: '#94a8b3',
    ambient: 0xd9f6ff, sun: 0xe6fbff, sunInt: 1.3, accent: 0x06b6d4,
    fluidA: '#0891b2', fluidB: '#22d3ee', outdoor: false,
  },
  sewer: {
    sky: 0xb7c4bf, fog: 0xa4b5ae, fogDensity: 0.0072,
    wall: '#b8c2be', seam: '#73827c', floor: '#9aa8a2', block: '#87948f',
    ambient: 0xd8ebe3, sun: 0xeff7ec, sunInt: 1.05, accent: 0x10b981,
    fluidA: '#0f766e', fluidB: '#34d399', outdoor: false,
  },
  gravitron: {
    sky: 0xeef2f7, fog: 0xe1e8f2, fogDensity: 0.0046,
    wall: '#eaeff5', seam: '#a3b3c9', floor: '#d6deea', block: '#b0bfd4',
    ambient: 0xf4f8ff, sun: 0xdbeafe, sunInt: 1.35, accent: 0x0284c7,
    fluidA: '#0369a1', fluidB: '#60a5fa', outdoor: false,
  },
  final: {
    sky: 0xd9e1e6, fog: 0xc6d4da, fogDensity: 0.0045,
    wall: '#cdd6dc', seam: '#7c8b96', floor: '#b8c4cc', block: '#8d9ca6',
    ambient: 0xe8f5f7, sun: 0xffffff, sunInt: 1.35, accent: 0x06b6d4,
    fluidA: '#0e7490', fluidB: '#22d3ee', outdoor: false,
  },
};

export const MAP_META = {
  initial: {
    title: 'Initial', category: 'unique', biome: 'lab', depth: 20, gravity: 1,
    quirk: 'spawn-bay',
    summary: 'Hanging power conduits, ceiling drop-tube, entrance well, and weapon pedestals.',
  },
  reservoir: {
    title: 'Reservoir', category: 'unique', biome: 'sewer', depth: 26, gravity: 1,
    quirk: 'rising-fluid',
    summary: 'Flooded basin with rising coolant, twin elevators, spinning turbines, and boost chute.',
  },
  factory: {
    title: 'Factory', category: 'unique', biome: 'industrial', depth: 24, gravity: 1,
    quirk: 'dark-power',
    summary: 'Conveyor movers, overhead crate dropper, and a dim east wing powered by a switch.',
  },
  interferometer: {
    title: 'Interferometer', category: 'unique', biome: 'reactor', depth: 26, gravity: 1,
    quirk: 'optics',
    summary: 'Optical lab with bouncing laser emitters, angled mirrors, rotors, and button overrides.',
  },
  reactor: {
    title: 'Reactor', category: 'unique', biome: 'reactor', depth: 28, gravity: 1,
    quirk: 'fusion-core',
    summary: 'Central pulsing containment core, 8 angled mirrors, blast doors, and button lock.',
  },
  subway: {
    title: 'Subway', category: 'unique', biome: 'subway', depth: 26, gravity: 1,
    quirk: 'subway-trains',
    summary: 'Underground metro hall with dual express tracks, rushing 3D trains, and moody tunnel lights.',
  },
  final: {
    title: 'Final', category: 'unique', biome: 'final', depth: 34, gravity: 1,
    quirk: 'final-boss',
    summary: 'Monumental boss arena with rising cyan slime, flanking balconies, and multi-phase core boss.',
  },
  labs: {
    title: 'Labs', category: 'playable', biome: 'lab', depth: 24, gravity: 1,
    quirk: 'lab-wing',
    summary: 'Multi-room testing facility with security lasers, spinning baffles, and locked chambers.',
  },
  rooftops: {
    title: 'Rooftops', category: 'playable', biome: 'skyline', depth: 28, gravity: 1,
    quirk: 'skyline',
    summary: 'Open-air rooftop leaps across distant monolith towers with jump pads and elevators.',
  },
  skyscrapers: {
    title: 'Skyscrapers', category: 'playable', biome: 'skyline', depth: 30, gravity: 1,
    quirk: 'skyline',
    summary: 'High-altitude gaps between brutalist glass towers with wind-swept rooftops.',
  },
  warehouse: {
    title: 'Warehouse', category: 'playable', biome: 'industrial', depth: 24, gravity: 1,
    quirk: 'crates',
    summary: 'Stacked physics crate bays, loading mezzanines, and flanking steel catwalks.',
  },
  highrise: {
    title: 'Highrise', category: 'playable', biome: 'skyline', depth: 26, gravity: 1,
    quirk: 'skyline',
    summary: 'Vertical highrise shafts linked by fast elevators and exposed balconies.',
  },
  office: {
    title: 'Office', category: 'playable', biome: 'lab', depth: 22, gravity: 1,
    quirk: 'rooms',
    summary: 'Clean modular office floors, physics desks, and button-operated interior blast doors.',
  },
  aerie: {
    title: 'Aerie', category: 'playable', biome: 'skyline', depth: 32, gravity: 0.92,
    quirk: 'skyline',
    summary: 'Floating sky terraces and slender stone bridges suspended high above the haze.',
  },
  satellite: {
    title: 'Satellite', category: 'playable', biome: 'orbital', depth: 30, gravity: 0.38,
    quirk: 'low-g',
    summary: 'Orbital array in low gravity (0.38g) with starfield dome and Earth horizon arc.',
  },
  sewers: {
    title: 'Sewers', category: 'playable', biome: 'sewer', depth: 22, gravity: 1,
    quirk: 'drips',
    summary: 'Subterranean pipework lined with rotating valves, acid pools, and overhead drips.',
  },
  testChamber: {
    title: 'Test Chamber', category: 'playable', biome: 'lab', depth: 24, gravity: 1,
    quirk: 'portals',
    summary: 'Clean puzzle chamber featuring paired teleporter portals, lasers, buttons, and doors.',
  },
  pavilion: {
    title: 'Pavilion', category: 'playable', biome: 'skyline', depth: 26, gravity: 1,
    quirk: 'vanish',
    summary: 'Airy courtyard crossed by 16 shimmering vanishing platforms that retract underfoot.',
  },
  lock: {
    title: 'Lock', category: 'playable', biome: 'sewer', depth: 24, gravity: 1,
    quirk: 'locks',
    summary: 'Sluice chambers with floodgates, button doors, rotating gates, and side portal.',
  },
  towers: {
    title: 'Towers', category: 'playable', biome: 'skyline', depth: 28, gravity: 1,
    quirk: 'skyline',
    summary: 'Slender twin towers connected by high-launch boost pads and paired portals.',
  },
  flocculation: {
    title: 'Flocculation', category: 'playable', biome: 'sewer', depth: 24, gravity: 1,
    quirk: 'drips',
    summary: 'Treatment tanks with spinning agitators, chemical drips, and wave-trigger buttons.',
  },
  gravitron: {
    title: 'Gravitron', category: 'playable', biome: 'gravitron', depth: 26, gravity: 1,
    quirk: 'grav-flip',
    summary: 'Stark white gravity-inversion chamber with pulsing vertical columns that flip up & down.',
  },
  substructure: {
    title: 'Substructure', category: 'playable', biome: 'industrial', depth: 22, gravity: 1,
    quirk: 'lasers',
    summary: 'Under-floor foundation grid sliced by dense laser curtains and vertical jump pads.',
  },
  corridor: {
    title: 'Corridor', category: 'playable', biome: 'lab', depth: 22, gravity: 1,
    quirk: 'fizzlers',
    summary: 'Dynamic transit hall with moving shuttles, boost pads, and cyan fizzler fields.',
  },
  furnace: {
    title: 'Furnace', category: 'playable', biome: 'furnace', depth: 24, gravity: 1,
    quirk: 'heat-cycle',
    summary: 'Foundry floor with cycling molten plasma hazards, rotating mixers, and ember haze.',
  },
  superstructure: {
    title: 'Superstructure', category: 'playable', biome: 'skyline', depth: 28, gravity: 1,
    quirk: 'skyline',
    summary: 'Monumental steel truss arches with angled ramps and long-range boost launches.',
  },
  HVAC: {
    title: 'HVAC', category: 'playable', biome: 'industrial', depth: 24, gravity: 1,
    quirk: 'wind-toggle',
    summary: 'Pressurized duct network with reversible wind tunnels, toggle buttons, and fizzler gate.',
  },
  chute: {
    title: 'Chute', category: 'playable', biome: 'industrial', depth: 22, gravity: 1,
    quirk: 'chute-fall',
    summary: 'Vertical drop shaft with howling updrafts, diagonal lasers, and wraparound fall loop.',
  },
  refinery: {
    title: 'Refinery', category: 'playable', biome: 'industrial', depth: 24, gravity: 1,
    quirk: 'vats',
    summary: 'Multi-deck chemical refinery with catwalks, blast doors, acid vats, and control buttons.',
  },
  vault: {
    title: 'Vault', category: 'playable', biome: 'reactor', depth: 24, gravity: 1,
    quirk: 'vault',
    summary: 'Fortified subterranean chamber with layered blast doors, movers, and angled buttresses.',
  },
};

export function getMapMeta(name) {
  const m = MAP_META[name] || {
    title: name, category: 'playable', biome: 'lab', depth: 24, gravity: 1,
    quirk: 'none', summary: 'Ported n-gon chamber expanded for 3D.',
  };
  return { ...m, name, palette: BIOMES[m.biome] || BIOMES.lab };
}
