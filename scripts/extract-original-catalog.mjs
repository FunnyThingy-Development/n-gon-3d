import fs from 'fs';
import vm from 'vm';
import path from 'path';

const TECH_PATH = '/home/antigravity/n-gon/js/tech.js';
const OUT_PATH = '/home/antigravity/ngon-3d/src/data/original-tech.json';

const source = fs.readFileSync(TECH_PATH, 'utf8');

// Extract the `tech: [ ... ]` array literal cleanly via brace/bracket matching
const marker = '    tech: [';
const startIdx = source.indexOf(marker);
if (startIdx < 0) throw new Error('Could not find tech: [ in tech.js');
const arrStart = source.indexOf('[', startIdx);

let depth = 0;
let arrEnd = -1;
let inStr = null;
let inLineComment = false;
let inBlockComment = false;
for (let i = arrStart; i < source.length; i++) {
  const ch = source[i];
  const next = source[i + 1];
  if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
  if (inBlockComment) { if (ch === '*' && next === '/') { inBlockComment = false; i++; } continue; }
  if (inStr) {
    if (ch === '\\') { i++; continue; }
    if (ch === inStr) inStr = null;
    continue;
  }
  if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
  if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
  if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
  if (ch === '[') depth++;
  else if (ch === ']') {
    depth--;
    if (depth === 0) { arrEnd = i; break; }
  }
}
if (arrEnd < 0) throw new Error('Could not find end of tech: [ array');

const arrSrc = source.slice(arrStart, arrEnd + 1);

// Build a safe proxy sandbox so descriptionFunction() & numeric fields evaluate cleanly!
const makeProxy = (val = 1, path = '') => new Proxy(function () {
  if (path.includes('orb.')) return ` [${path.split('orb.')[1]}] `;
  return makeProxy(val, path);
}, {
  get(_t, p) {
    if (p === Symbol.toPrimitive) return () => val;
    if (p === 'toFixed') return (n) => Number(val).toFixed(n);
    if (p === 'toString') return () => (path.includes('orb.') ? `[${path.split('orb.')[1]}]` : String(val));
    if (p === 'length') return 0;
    if (p === 'ammoPack') return 6;
    if (p === 'name') return 'gun';
    if (p === 'energy') return 1;
    if (p === 'maxEnergy') return 1;
    if (p === 'health') return 1;
    if (p === 'maxHealth') return 1;
    if (p === 'defense') return () => 1;
    if (p === 'fieldMeter') return 1;
    if (p === 'fieldMode') return 1;
    if (p === 'fieldUpgrades') return new Proxy([], { get: () => makeProxy(1, `${path}.fieldUpgrades`) });
    if (p === 'guns') return new Proxy([], { get: () => makeProxy(6, `${path}.guns`) });
    if (p === 'count') return 0;
    if (p === 'damageDone') return 1;
    if (p === 'fireRate') return 1;
    if (p === 'difficultyMode') return 1;
    if (p === 'healScale') return 1;
    if (p === 'coupling' && !path.includes('orb')) return 0;
    if (p === 'duplicateChance') return 0.05;
    if (p === 'research' && !path.includes('orb')) return { count: 0 };
    if (p === 'money') return 0;
    return makeProxy(1, path ? `${path}.${String(p)}` : String(p));
  },
  apply(_t, _this, args) {
    if (path.includes('orb.')) return ` ${args[0] ? `${args[0]}x ` : ''}${path.split('orb.')[1]} `;
    return makeProxy(val, path);
  },
});

const sandbox = {
  Math,
  Number,
  String,
  Boolean,
  Array,
  Object,
  JSON,
  m: makeProxy(1),
  b: makeProxy(1),
  tech: makeProxy(1),
  simulation: makeProxy(1),
  powerUps: makeProxy(1),
  level: makeProxy(1),
  spawn: makeProxy(1),
  mob: [],
  bullet: [],
  body: [],
  map: [],
  powerUp: [],
  cons: [],
  consBB: [],
  lore: makeProxy(0),
  localSettings: makeProxy(0),
  build: makeProxy(0),
  cat: { player: 1, map: 2, body: 4, bullet: 8, mob: 16, mobBullet: 32 },
  Matter: makeProxy(1),
  document: makeProxy(1),
  window: makeProxy(1),
  ctx: makeProxy(1),
  canvas: { width: 1920, height: 1080 },
  color: { map: '#444', block: '#bbb' },
  input: makeProxy(0),
};

const ctx = vm.createContext(sandbox);
const rawList = vm.runInContext(arrSrc, ctx, { timeout: 3000 });

function cleanHtml(str) {
  return String(str || '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<div[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^(?:·\s*)+|(?:·\s*)+$/g, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();
}

function safeEvalDesc(t) {
  if (typeof t.description === 'string' && t.description.trim()) return cleanHtml(t.description);
  if (typeof t.descriptionFunction === 'function') {
    try {
      const res = t.descriptionFunction.call(t);
      const cleaned = cleanHtml(res);
      if (cleaned && cleaned !== '[object Object]') return cleaned;
    } catch {
      // Fallback: regex template string body
    }
    const fnStr = t.descriptionFunction.toString();
    const m = fnStr.match(/return\s*`([\s\S]*?)`/);
    if (m) {
      return cleanHtml(m[1].replace(/\$\{[^}]*\}/g, 'x'));
    }
  }
  return '';
}

function extractTags(requiresStr, effectSrc) {
  const tags = [];
  const guns = ['nail gun', 'shotgun', 'super balls', 'wave', 'missiles', 'grenades', 'spores', 'drones', 'foam', 'harpoon', 'mine', 'laser'];
  const fields = ['field emitter', 'standing wave', 'perfect diamagnetism', 'negative mass', 'molecular assembler', 'plasma torch', 'time dilation', 'metamaterial cloaking', 'pilot wave', 'wormhole', 'grappling hook', 'portal'];
  const combined = `${requiresStr || ''} ${effectSrc || ''}`.toLowerCase();
  for (const g of guns) if (combined.includes(g)) tags.push(`gun:${g}`);
  for (const f of fields) if (combined.includes(f)) tags.push(`field:${f}`);
  return [...new Set(tags)];
}

// Parse actual effect() source code to infer authentic mechanical stat deltas (in addition to explicit overrides in tech-engine.js)
function inferEffectHints(t, desc, effectSrc) {
  const hints = {};
  const d = desc.toLowerCase();
  const s = String(effectSrc || '');

  // Numeric fire rate / damage / speed / health / energy / ammo / defense / coupling / research / bot clues from original descriptions
  const pctMatch = (re) => {
    const m = d.match(re);
    return m ? Number(m[1]) / 100 : 0;
  };
  const mulMatch = (re) => {
    const m = d.match(re);
    return m ? Number(m[1]) : 0;
  };

  if (/fire rate|attack speed|delay|cooldown/.test(d)) {
    const p = pctMatch(/\+(\d+(?:\.\d+)?)%\s*(?:increased\s+)?(?:fire rate|attack)/);
    if (p) hints.fireRateAdd = p;
    const x = mulMatch(/(\d+(?:\.\d+)?)x\s*(?:fire rate|faster)/);
    if (x) hints.fireRateMul = x;
  }
  if (/damage/.test(d)) {
    const p = pctMatch(/\+(\d+(?:\.\d+)?)%\s*(?:more\s+)?damage/);
    if (p) hints.dmgAdd = p;
    const x = mulMatch(/(\d+(?:\.\d+)?)x\s*(?:more\s+)?damage/);
    if (x && x <= 4) hints.dmgMul = x;
    const taken = mulMatch(/(\d+(?:\.\d+)?)x\s*damage taken/);
    if (taken && taken > 0 && taken < 2) hints.defenseMul = taken;
  }
  if (/max health|\+?\d+\s*max health/.test(d)) {
    const m = d.match(/\+(\d+(?:\.\d+)?)\s*max health/);
    if (m) hints.maxHealthAdd = Math.min(200, Math.max(10, Number(m[1]) * 0.5));
  }
  if (/max energy|\+?\d+\s*max energy/.test(d)) {
    const m = d.match(/\+(\d+(?:\.\d+)?)\s*max energy/);
    if (m) hints.maxEnergyAdd = Math.min(200, Math.max(10, Number(m[1]) * 0.6));
  }
  if (/energy regen|recharge/.test(d)) {
    const m = d.match(/\+(\d+(?:\.\d+)?)%?\s*(?:energy )?(?:regen|recharge)/);
    if (m) hints.energyRegenAdd = m[1] ? Number(m[1]) * 0.01 : 0.25;
  }
  if (/movement speed|\+\d+%\s*speed/.test(d)) {
    const p = pctMatch(/\+(\d+(?:\.\d+)?)%\s*(?:movement\s+)?speed/);
    if (p) hints.speedAdd = p;
    const x = mulMatch(/(\d+(?:\.\d+)?)x\s*(?:movement\s+)?speed/);
    if (x && x <= 2) hints.speedMul = x;
  }
  if (/jump/.test(d)) {
    const p = pctMatch(/\+(\d+(?:\.\d+)?)%\s*jump/);
    if (p) hints.jumpAdd = p;
  }
  if (/reroll|research/.test(d) || /changeRerolls/.test(s)) {
    const m = d.match(/\+(\d+)\s*research/) || s.match(/changeRerolls\((\d+)\)/);
    if (m) hints.researchAdd = Math.min(8, Number(m[1]));
  }
  if (/coupling/.test(d) || /couplingChange/.test(s)) {
    const m = d.match(/\+(\d+)\s*coupling/) || s.match(/couplingChange\((\d+)\)/);
    if (m) hints.couplingAdd = Math.min(5, Number(m[1]));
  }
  if (/ammo/.test(d)) {
    const x = mulMatch(/(\d+(?:\.\d+)?)x\s*ammo/);
    if (x && x <= 3) hints.ammoMul = x;
    const p = pctMatch(/\+(\d+(?:\.\d+)?)%\s*ammo/);
    if (p) hints.ammoAdd = p;
  }
  if (t.isBot || /spawn.*bot/.test(s.toLowerCase())) {
    if (/nail/.test(t.name.toLowerCase())) hints.spawnBot = 'nail';
    else if (/laser/.test(t.name.toLowerCase())) hints.spawnBot = 'laser';
    else if (/foam/.test(t.name.toLowerCase())) hints.spawnBot = 'foam';
    else if (/plasma/.test(t.name.toLowerCase())) hints.spawnBot = 'plasma';
    else if (/missile/.test(t.name.toLowerCase())) hints.spawnBot = 'missile';
    else hints.spawnBot = 'orbital';
  }
  if (/duplicate/.test(d) || /duplicateChance/.test(s)) {
    hints.dupChanceAdd = 0.08;
  }
  if (/bounce|ricochet/.test(d)) {
    hints.bonusBounce = 2;
  }
  if (/heal|health/.test(d) && t.isHealTech) {
    hints.healNow = 0.35;
  }

  return hints;
}

const out = [];
for (const t of rawList) {
  if (!t || !t.name || t.isLore) continue;
  const desc = safeEvalDesc(t);
  const effectSrc = typeof t.effect === 'function' ? t.effect.toString() : '';
  const requires = typeof t.requires === 'string' ? t.requires : '';
  const maxCount = Number.isFinite(t.maxCount) ? t.maxCount : 1;
  const frequency = Number.isFinite(t.frequency) ? t.frequency : (Number.isFinite(t.frequencyDefault) ? t.frequencyDefault : 1);

  let category = 'tech';
  if (t.isJunk) category = 'junk';
  else if (t.isSkin || t.isSkinUpgrade) category = 'skin';
  else if (t.isBot || t.isBotTech) category = 'bot';
  else if (t.isGunTech) category = 'gun';
  else if (t.isFieldTech) category = 'field';
  else if (t.isHealTech) category = 'heal';

  const entry = {
    name: String(t.name),
    description: desc || 'original n-gon tech modifier',
    maxCount: Math.max(1, maxCount),
    frequency: Math.max(0.25, frequency),
    category,
    requires,
    isInstant: !!t.isInstant,
    isBadRandom: !!t.isBadRandomOption,
    isMobDeath: !!t.isMobDeathTech,
    isBot: !!t.isBot,
    isSkin: !!t.isSkin,
    isJunk: !!t.isJunk,
    isGunTech: !!t.isGunTech,
    isFieldTech: !!t.isFieldTech,
    tags: extractTags(requires, effectSrc),
    hints: inferEffectHints(t, desc, effectSrc),
  };
  out.push(entry);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(out));
const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
const cats = {};
for (const e of out) cats[e.category] = (cats[e.category] || 0) + 1;
console.log(`Extracted ${out.length} original n-gon tech entries -> ${OUT_PATH} (${kb} KB)`);
console.log('Categories:', cats);
console.log('Sample:', out.slice(0, 5).map(x => `${x.name} [${x.category}]: ${x.description.slice(0, 70)}`));
