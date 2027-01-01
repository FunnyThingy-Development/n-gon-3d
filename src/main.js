// Bootstraps Ngon3DGame and wires authentic n-gon HUD, choice overlays,
// bottom-left console log, damage numbers, and tabbed Menu (30 maps / 12 guns / 12 fields / 610 original tech)
import { Ngon3DGame } from './game.js';
import { UNIQUE_MAPS, PLAYABLE_MAPS, getMapMeta } from './map-metadata.js';
import { DIFFICULTIES, WEAPONS, FIELDS } from './original-data.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('gl-canvas');
const titleOverlay = $('title-overlay');
const hud = $('hud');
const mapDialog = $('map-dialog');
const choiceDialog = $('choice-dialog');
const endDialog = $('end-dialog');
const toastEl = $('toast');
const consoleLogEl = $('console-log');
const dmgLayer = $('dmg-layer');

let toastTimeout = null;
const logLines = [];

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove('is-visible'), 2900);
}

function appendLog(html) {
  logLines.push(html);
  while (logLines.length > 7) logLines.shift();
  consoleLogEl.innerHTML = logLines.map((l) => `<div>${l}</div>`).join('');
}

function spawnDamageNum(x, y, val) {
  if (dmgLayer.childElementCount > 24) dmgLayer.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'dmg-num';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.textContent = val;
  dmgLayer.appendChild(el);
  setTimeout(() => el.remove(), 740);
}

function tagClassForCategory(cat) {
  return `map-tag tag-${cat || 'tech'}`;
}

// Weapon slots bar (all 12 original guns, showing owned clearly)
const weaponBar = $('hud-bottom');
const keyLabels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const weaponBtns = WEAPONS.map((w, i) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'weapon-slot';
  btn.title = w.desc;
  btn.innerHTML = `<span class="w-key">${keyLabels[i]}</span><span class="w-name">${w.name}</span><span class="w-ammo" id="w-ammo-${i}">${w.ammoStart}</span>`;
  btn.addEventListener('click', () => game.setWeapon(i));
  weaponBar.appendChild(btn);
  return btn;
});

// Tabbed Menu setup
const tabs = [
  { btn: $('tab-maps'), panel: $('panel-maps') },
  { btn: $('tab-arsenal'), panel: $('panel-arsenal') },
  { btn: $('tab-tech'), panel: $('panel-tech') },
];
function selectTab(idx) {
  tabs.forEach((t, i) => {
    const active = i === idx;
    t.btn.classList.toggle('is-active', active);
    t.btn.setAttribute('aria-selected', String(active));
    t.panel.hidden = !active;
  });
  if (idx === 1) renderArsenal();
  if (idx === 2) renderTechPool();
}
tabs.forEach((t, i) => t.btn.addEventListener('click', () => selectTab(i)));

function buildMapGrid(container, names) {
  container.innerHTML = '';
  for (const name of names) {
    const meta = getMapMeta(name);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-card';
    btn.dataset.map = name;
    const tag = meta.gravity < 0.9 ? `${meta.gravity}G` : meta.quirk.replace('-', ' ');
    btn.innerHTML = `
      <div class="map-card-top">
        <span>${meta.title}</span>
        <span class="map-tag">${tag}</span>
      </div>
      <p>${meta.summary}</p>
    `;
    btn.addEventListener('click', () => {
      if (mapDialog.open) mapDialog.close();
      game.jumpToMap(name);
    });
    container.appendChild(btn);
  }
}
buildMapGrid($('unique-maps-grid'), UNIQUE_MAPS);
buildMapGrid($('playable-maps-grid'), PLAYABLE_MAPS);

function highlightCurrentMap(name) {
  for (const el of document.querySelectorAll('[data-map]')) {
    el.classList.toggle('is-current', el.dataset.map === name);
  }
}

function renderArsenal() {
  const diffGrid = $('diff-grid');
  diffGrid.innerHTML = '';
  DIFFICULTIES.forEach((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `map-card${game.difficultyIdx === i ? ' is-current' : ''}`;
    b.innerHTML = `<div class="map-card-top"><span>${d.label}</span><span class="map-tag">${d.mobDmg}x dmg</span></div><p>${d.desc}</p>`;
    b.addEventListener('click', () => {
      game.setDifficulty(i);
      renderArsenal();
    });
    diffGrid.appendChild(b);
  });

  const gunsGrid = $('arsenal-guns-grid');
  gunsGrid.innerHTML = '';
  WEAPONS.forEach((w, i) => {
    const owned = game.ownedGuns.has(i);
    const active = game.player.weaponIdx === i;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `map-card${active ? ' is-current' : ''}`;
    b.innerHTML = `<div class="map-card-top"><span>${w.name}</span><span class="map-tag tag-gun">${owned ? (active ? 'equipped' : 'owned') : 'unlock'}</span></div><p>${w.desc}</p>`;
    b.addEventListener('click', () => {
      game.setWeapon(i, true);
      game.player.ammo[i] = Math.max(game.player.ammo[i], w.ammoStart);
      renderArsenal();
    });
    gunsGrid.appendChild(b);
  });

  const fieldsGrid = $('arsenal-fields-grid');
  fieldsGrid.innerHTML = '';
  FIELDS.forEach((f, i) => {
    const active = game.player.fieldIdx === i;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `map-card${active ? ' is-current' : ''}`;
    b.innerHTML = `<div class="map-card-top"><span>${f.name}</span><span class="map-tag tag-field">${active ? 'active' : 'equip'}</span></div><p>${f.desc}</p>`;
    b.addEventListener('click', () => {
      game.setField(i);
      renderArsenal();
    });
    fieldsGrid.appendChild(b);
  });
}

function renderTechPool() {
  const q = $('tech-search').value.trim().toLowerCase();
  const owned = game.tech.ownedList;
  $('tech-owned-badge').textContent = `${owned.reduce((a, x) => a + x.count, 0)} owned / ${game.tech.catalog.length} total`;
  const strip = $('owned-tech-strip');
  strip.innerHTML = owned.map((x) => `<span class="owned-chip">${x.name}${x.count > 1 ? ` ×${x.count}` : ''}</span>`).join('');

  const grid = $('all-tech-grid');
  grid.innerHTML = '';
  const list = q
    ? game.tech.catalog.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.category.includes(q))
    : game.tech.catalog;

  for (const t of list.slice(0, 90)) {
    const c = game.tech.count(t.name);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `map-card${c > 0 ? ' is-current' : ''}`;
    b.innerHTML = `
      <div class="map-card-top">
        <span>${t.name}</span>
        <span class="${tagClassForCategory(t.category)}">${t.category}${c > 0 ? ` ${c}/${t.maxCount}` : ''}</span>
      </div>
      <p>${t.description}</p>
    `;
    b.addEventListener('click', () => {
      game.tech.giveTech(t.name, game.stats, (k) => game._spawnCompanionBot(k), (h) => game.log(h));
      toast(`tech.giveTech("${t.name}")`);
      renderTechPool();
    });
    grid.appendChild(b);
  }
}
$('tech-search').addEventListener('input', renderTechPool);

const ui = {
  toast,
  log: appendLog,
  spawnDamageNum,
  onMapLoaded(meta) {
    $('map-name').textContent = meta.title;
    $('active-map-summary').textContent = `${meta.title}: ${meta.summary}`;
    highlightCurrentMap(meta.name);
  },
  onModeChange(mode) {
    titleOverlay.hidden = mode !== 'title';
    hud.hidden = mode !== 'playing' && mode !== 'paused' && mode !== 'choice';

    if (mode === 'paused') {
      if (!mapDialog.open) mapDialog.showModal();
    } else if (mapDialog.open) {
      mapDialog.close();
    }

    if (mode === 'win' || mode === 'dead') {
      $('end-dialog-title').textContent = mode === 'win' ? 'Simulation Complete — Victory' : 'Simulation Terminated';
      const totalTech = game.tech.ownedList.reduce((a, x) => a + x.count, 0);
      $('end-summary').textContent = `Difficulty: ${game.difficulty.name} · Levels cleared: ${game.levelsCleared} · Enemies neutralized: ${game.kills} · Original tech collected: ${totalTech}`;
      if (!endDialog.open) endDialog.showModal();
    } else if (endDialog.open) {
      endDialog.close();
    }
  },
  showChoiceOverlay(choice, researchCount) {
    const titleMap = {
      tech: 'choose a tech',
      gun: 'choose a gun',
      field: 'choose a field',
      difficulty: 'choose difficulty',
    };
    $('choice-dialog-title').textContent = titleMap[choice.kind] || 'choose';
    $('choice-dialog-sub').textContent = choice.kind === 'tech'
      ? `drawn from all ${game.tech.catalog.length} original landgreen/n-gon tech entries`
      : choice.kind === 'difficulty'
        ? 'select simulation difficulty tier'
        : `original landgreen/n-gon ${choice.kind} upgrade`;

    const rerollBtn = $('btn-choice-reroll');
    rerollBtn.hidden = choice.kind === 'difficulty';
    rerollBtn.textContent = `reroll (${researchCount} research)`;
    rerollBtn.disabled = researchCount <= 0;

    const grid = $('choice-grid');
    grid.innerHTML = '';
    choice.items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tech-card';
      if (choice.kind === 'tech') {
        const c = game.tech.count(item.name);
        btn.innerHTML = `
          <div class="tech-card-head">
            <strong>${item.name}</strong>
            <span class="${tagClassForCategory(item.category)}">${item.category}${c > 0 ? ` ${c}/${item.maxCount}` : ''}</span>
          </div>
          <p>${item.description}</p>
        `;
      } else if (choice.kind === 'gun') {
        btn.innerHTML = `<div class="tech-card-head"><strong>${item.w.name}</strong><span class="map-tag tag-gun">gun</span></div><p>${item.w.desc}</p>`;
      } else if (choice.kind === 'field') {
        btn.innerHTML = `<div class="tech-card-head"><strong>${item.f.name}</strong><span class="map-tag tag-field">field</span></div><p>${item.f.desc}</p>`;
      } else {
        btn.innerHTML = `<div class="tech-card-head"><strong>${item.d.label}</strong><span class="map-tag">${item.d.mobDmg}x dmg</span></div><p>${item.d.desc}</p>`;
      }
      btn.addEventListener('click', () => game.selectChoiceItem(idx));
      grid.appendChild(btn);
    });

    if (!choiceDialog.open) choiceDialog.showModal();
  },
  hideChoiceOverlay() {
    if (choiceDialog.open) choiceDialog.close();
  },
  updateHud(g, isSlow = false) {
    const hpPct = Math.max(0, Math.min(100, (g.stats.health / g.stats.maxHealth) * 100));
    const enPct = Math.max(0, Math.min(100, (g.stats.energy / g.stats.maxEnergy) * 100));
    $('hp-bar').style.width = `${hpPct}%`;
    $('hp-val').textContent = Math.ceil(g.stats.health);
    $('en-bar').style.width = `${enPct}%`;
    $('en-val').textContent = Math.ceil(g.stats.energy);

    const field = FIELDS[g.player.fieldIdx];
    $('field-name').textContent = field.name;
    $('field-desc').textContent = g.player.heldBody ? 'HOLDING (release to throw)' : field.desc;

    $('stat-research').textContent = g.tech.mods.research;
    $('stat-coupling').textContent = g.tech.mods.coupling;
    $('stat-tech').textContent = g.tech.ownedList.reduce((a, x) => a + x.count, 0);
    $('stat-diff').textContent = g.difficulty.name;

    const aliveMobs = g.mobs.filter((m) => m.alive).length;
    const gravTxt = (g.world.meta.gravity * g.world.gravityDir).toFixed(g.world.meta.gravity < 1 ? 2 : 0);
    $('map-meta').textContent = `${gravTxt}G · ${aliveMobs} mobs · ${g.levelsCleared} cleared`;

    const boss = g.mobs.find((m) => m.isBoss && m.alive);
    $('boss-wrap').hidden = !boss;
    if (boss) $('boss-bar').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;

    $('btn-hud-1p').classList.toggle('is-active', g.cameraMode === '1P');
    $('btn-hud-3p').classList.toggle('is-active', g.cameraMode === '3P');
    $('btn-hud-25d').classList.toggle('is-active', g.cameraMode === '2.5D');
    $('btn-fly').textContent = g.freeFly ? 'Fly' : 'Walk';
    $('btn-fly').classList.toggle('is-active', g.freeFly);
    $('btn-toggle-expansion').textContent = `3D Expansion: ${g.expansion ? 'ON' : 'CLASSIC'}`;
    $('crosshair').style.display = g.cameraMode === '2.5D' ? 'none' : 'block';

    $('damage-vignette').style.opacity = Math.min(1, g.damageFlash * 2.2);
    $('time-vignette').style.opacity = isSlow ? '1' : '0';

    weaponBtns.forEach((btn, i) => {
      const owned = g.ownedGuns.has(i);
      btn.hidden = !owned && i !== g.player.weaponIdx;
      btn.classList.toggle('is-active', i === g.player.weaponIdx);
      btn.classList.toggle('is-locked', !owned);
      const ammoEl = $(`w-ammo-${i}`);
      if (ammoEl) ammoEl.textContent = Math.floor(g.player.ammo[i]);
    });
  },
};

let game;
try {
  game = new Ngon3DGame(canvas, ui);
} catch (err) {
  console.error(err);
  document.body.innerHTML = `<div style="padding:40px;font-family:sans-serif"><h1>WebGL unavailable</h1><p>${err.message || 'Please enable WebGL hardware acceleration to play n-gon 3D.'}</p></div>`;
  throw err;
}

// Button handlers
$('btn-start').addEventListener('click', () => game.startNewRun());
$('btn-browse-maps').addEventListener('click', () => {
  sfx.unlock();
  selectTab(0);
  mapDialog.showModal();
});
$('btn-resume').addEventListener('click', () => {
  mapDialog.close();
  if (game.mode === 'paused') game.resume();
});
$('btn-menu').addEventListener('click', () => game.pause());
$('btn-hud-1p').addEventListener('click', () => game.setCameraMode('1P'));
$('btn-hud-3p').addEventListener('click', () => game.setCameraMode('3P'));
$('btn-hud-25d').addEventListener('click', () => game.setCameraMode('2.5D'));
$('btn-fly').addEventListener('click', () => game.toggleFreeFly());
$('btn-mute').addEventListener('click', (e) => {
  sfx.setMuted(!sfx.muted);
  e.currentTarget.textContent = sfx.muted ? 'Mute' : 'SFX';
  e.currentTarget.classList.toggle('is-active', sfx.muted);
});
$('btn-toggle-expansion').addEventListener('click', () => game.toggleExpansion());
$('btn-cam-1p').addEventListener('click', () => game.setCameraMode('1P'));
$('btn-cam-3p').addEventListener('click', () => game.setCameraMode('3P'));
$('btn-cam-25d').addEventListener('click', () => game.setCameraMode('2.5D'));
$('btn-restart-run').addEventListener('click', () => {
  mapDialog.close();
  game.startNewRun();
});
$('btn-choice-reroll').addEventListener('click', () => game.rerollChoice());
$('btn-choice-cancel').addEventListener('click', () => game.closeChoice());
$('btn-end-restart').addEventListener('click', () => {
  endDialog.close();
  game.startNewRun();
});
$('btn-end-maps').addEventListener('click', () => {
  endDialog.close();
  selectTab(0);
  mapDialog.showModal();
});

mapDialog.addEventListener('close', () => {
  mapDialog.returnValue = '';
  if (game.mode === 'paused') {
    game.mode = 'playing';
    ui.onModeChange('playing');
  }
});
