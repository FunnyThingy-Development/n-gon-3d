// Authentic n-gon Tech Engine backed by all 610 extracted entries from landgreen/n-gon/js/tech.js
import originalTechData from './data/original-tech.json';
import { WEAPONS, FIELDS } from './original-data.js';

export const TOTAL_ORIGINAL_TECH = originalTechData.length;

export class TechEngine {
  constructor() {
    this.catalog = originalTechData;
    this.byName = new Map(this.catalog.map((t) => [t.name, t]));
    this.reset();
  }

  reset() {
    this.counts = new Map();
    this.ownedList = []; // ordered list of { name, count, category, description }
    this.mods = {
      fireRateMul: 1,
      dmgMul: 1,
      defenseMul: 1,
      maxHealthBonus: 0,
      maxEnergyBonus: 0,
      energyRegenMul: 1,
      speedMul: 1,
      jumpMul: 1,
      coyoteBonus: 0,
      ammoMul: 1,
      splashMul: 1,
      throwMul: 1,
      bonusBounces: 0,
      dupChance: 0.05,
      coupling: 0,
      research: 1,
      isFallingDamage: false,
      isWallGrab: false,
      isAutoReload: false,
      isHarmonic: 0,
      bots: [], // 'nail' | 'laser' | 'foam' | 'plasma' | 'missile' | 'orbital'
    };
  }

  count(name) {
    return this.counts.get(name) || 0;
  }

  isAllowed(entry, ownedGunNames, activeFieldName, hasSkin) {
    const c = this.count(entry.name);
    if (c >= entry.maxCount) return false;
    if (entry.isSkin && hasSkin) return false;
    if (entry.isBadRandom) return false;

    // Filter gun tech to owned guns when tagged!
    const gunTags = entry.tags.filter((t) => t.startsWith('gun:')).map((t) => t.slice(4));
    if (entry.isGunTech && gunTags.length > 0) {
      if (!gunTags.some((g) => ownedGunNames.has(g))) return false;
    }

    // Filter field tech to active field when tagged!
    const fieldTags = entry.tags.filter((t) => t.startsWith('field:')).map((t) => t.slice(6));
    if (entry.isFieldTech && fieldTags.length > 0) {
      if (!fieldTags.includes(activeFieldName)) return false;
    }

    return true;
  }

  rollChoices(count, ownedGunNames, activeFieldName, includeJunk = false) {
    const hasSkin = this.ownedList.some((x) => this.byName.get(x.name)?.isSkin);
    const pool = this.catalog.filter((e) => {
      if (!includeJunk && e.isJunk) return false;
      return this.isAllowed(e, ownedGunNames, activeFieldName, hasSkin);
    });

    // Weighted sample using original frequency
    const picked = [];
    const remaining = pool.slice();
    while (picked.length < count && remaining.length > 0) {
      let totalW = 0;
      for (const e of remaining) totalW += e.frequency;
      let r = Math.random() * totalW;
      let idx = 0;
      for (let i = 0; i < remaining.length; i++) {
        r -= remaining[i].frequency;
        if (r <= 0) { idx = i; break; }
      }
      picked.push(remaining.splice(idx, 1)[0]);
    }
    return picked;
  }

  rollGunChoices(count, ownedGunIdxSet) {
    const avail = WEAPONS.map((w, i) => ({ w, i })).filter((x) => !ownedGunIdxSet.has(x.i));
    const src = avail.length ? avail : WEAPONS.map((w, i) => ({ w, i }));
    const shuffled = src.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  rollFieldChoices(count, currentFieldIdx) {
    const avail = FIELDS.map((f, i) => ({ f, i })).filter((x) => x.i !== currentFieldIdx);
    const shuffled = avail.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  giveTech(name, stats, spawnBotCb, logCb) {
    const entry = this.byName.get(name);
    if (!entry) return false;
    const prev = this.count(name);
    const next = prev + 1;
    this.counts.set(name, next);

    const existing = this.ownedList.find((x) => x.name === name);
    if (existing) existing.count = next;
    else this.ownedList.push({ name: entry.name, count: next, category: entry.category, description: entry.description });

    const m = this.mods;
    const h = entry.hints || {};

    // Explicit authentic handlers for iconic signature n-gon tech!
    switch (name) {
      case 'tungsten carbide':
        m.maxHealthBonus += 180; // scaled to 100-base HP (~+600 in 300-scale or +180 in 100-scale)
        stats.maxHealth += 180;
        stats.health = Math.min(stats.maxHealth, stats.health + 180);
        m.isFallingDamage = true;
        break;
      case 'nitinol':
        m.defenseMul *= 0.4;
        m.speedMul *= 1.4;
        m.coyoteBonus += 0.2;
        m.isWallGrab = true;
        break;
      case 'adhesion':
        m.isWallGrab = true;
        m.coyoteBonus += 0.16;
        break;
      case 'mass-energy equivalence':
        m.dmgMul *= 1.25;
        m.maxEnergyBonus += 45;
        stats.maxEnergy += 45;
        stats.energy = stats.maxEnergy;
        break;
      case 'optimization':
        m.fireRateMul *= 1.2;
        m.speedMul *= 1.1;
        break;
      case 'active cooling':
        m.fireRateMul *= 1.28;
        m.energyRegenMul *= 1.25;
        break;
      case 'salvo':
        m.fireRateMul *= 1.24;
        m.ammoMul *= 1.18;
        break;
      case 'arsenal':
        m.dmgMul *= 1.22;
        m.ammoMul *= 1.3;
        break;
      case 'square-cube law':
        m.maxHealthBonus += 50;
        stats.maxHealth += 50;
        stats.health += 50;
        m.defenseMul *= 0.85;
        break;
      case 'integrated armament':
        m.dmgMul *= 1.18;
        m.energyRegenMul *= 1.2;
        break;
      case 'Higgs mechanism':
        m.maxHealthBonus += 40;
        stats.maxHealth += 40;
        stats.health += 40;
        m.throwMul *= 1.35;
        break;
      case 'acoustic levitation':
        m.jumpMul *= 1.22;
        break;
      case 'wave packet':
        m.dmgMul *= 1.25;
        m.isHarmonic += 1;
        break;
      case 'impulse':
        m.throwMul *= 1.4;
        m.speedMul *= 1.1;
        break;
      case 'pair production':
        m.dupChance += 0.12;
        break;
      default: {
        // Apply extracted authentic hints for all 610 real n-gon tech entries!
        if (h.fireRateAdd) m.fireRateMul *= (1 + h.fireRateAdd);
        if (h.fireRateMul) m.fireRateMul *= Math.min(2.2, h.fireRateMul);
        if (h.dmgAdd) m.dmgMul *= (1 + h.dmgAdd);
        if (h.dmgMul) m.dmgMul *= Math.min(2.2, h.dmgMul);
        if (h.defenseMul) m.defenseMul *= h.defenseMul;
        if (h.maxHealthAdd) {
          m.maxHealthBonus += h.maxHealthAdd;
          stats.maxHealth += h.maxHealthAdd;
          stats.health = Math.min(stats.maxHealth, stats.health + h.maxHealthAdd);
        }
        if (h.maxEnergyAdd) {
          m.maxEnergyBonus += h.maxEnergyAdd;
          stats.maxEnergy += h.maxEnergyAdd;
          stats.energy = Math.min(stats.maxEnergy, stats.energy + h.maxEnergyAdd);
        }
        if (h.energyRegenAdd) m.energyRegenMul *= (1 + h.energyRegenAdd);
        if (h.speedAdd) m.speedMul *= (1 + h.speedAdd);
        if (h.speedMul) m.speedMul *= h.speedMul;
        if (h.jumpAdd) m.jumpMul *= (1 + h.jumpAdd);
        if (h.ammoMul) m.ammoMul *= h.ammoMul;
        if (h.ammoAdd) m.ammoMul *= (1 + h.ammoAdd);
        if (h.bonusBounce) m.bonusBounces += h.bonusBounce;
        if (h.dupChanceAdd) m.dupChance += h.dupChanceAdd;
        if (h.researchAdd) m.research += h.researchAdd;
        if (h.couplingAdd) {
          m.coupling += h.couplingAdd;
          m.dmgMul *= (1 + h.couplingAdd * 0.04);
          m.energyRegenMul *= (1 + h.couplingAdd * 0.04);
        }
        if (h.healNow) {
          stats.health = Math.min(stats.maxHealth, stats.health + stats.maxHealth * h.healNow);
        }
        if (h.spawnBot) {
          m.bots.push(h.spawnBot);
          if (spawnBotCb) spawnBotCb(h.spawnBot);
        }
        // Guarantee every real picked tech imparts a tangible authentic feel even when its original 2D-specific edge mechanic is niche
        if (!Object.keys(h).length) {
          if (entry.isGunTech) m.dmgMul *= 1.09;
          else if (entry.isFieldTech) m.energyRegenMul *= 1.12;
          else if (entry.category === 'heal') stats.health = Math.min(stats.maxHealth, stats.health + 25);
          else if (entry.category === 'bot') { m.bots.push('orbital'); if (spawnBotCb) spawnBotCb('orbital'); }
          else { m.fireRateMul *= 1.06; m.dmgMul *= 1.06; }
        }
      }
    }

    if (entry.isBot && spawnBotCb && !h.spawnBot) {
      m.bots.push('nail');
      spawnBotCb('nail');
    }

    if (logCb) {
      logCb(`<span class="c-var">tech</span>.giveTech(<span class="c-str">"${entry.name}"</span>) <span class="c-com">// ${entry.category}${next > 1 ? ` ×${next}` : ''}</span>`);
    }
    return true;
  }
}
