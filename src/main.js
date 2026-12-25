// Bootstraps Ngon3DGame and wires HUD + native <dialog> map browser & tech picker
import { Ngon3DGame } from './game.js';
import { UNIQUE_MAPS, PLAYABLE_MAPS, getMapMeta } from './map-metadata.js';
import { WEAPONS, FIELDS } from './entities.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('gl-canvas');
const titleOverlay = $('title-overlay');
const hud = $('hud');
const mapDialog = $('map-dialog');
const techDialog = $('tech-dialog');
const endDialog = $('end-dialog');
const toastEl = $('toast');

let toastTimeout = null;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove('is-visible'), 2900);
}

// Build weapon slots once
const weaponBar = $('hud-bottom');
const weaponBtns = WEAPONS.map((w, i) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'weapon-slot';
  btn.innerHTML = `<span class="w-key">${i + 1}</span><span class="w-name">${w.name}</span><span class="w-ammo" id="w-ammo-${i}">${w.ammoMax}</span>`;
  btn.addEventListener('click', () => game.setWeapon(i));
  weaponBar.appendChild(btn);
  return btn;
});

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
  for (const el of document.querySelectorAll('.map-card')) {
    el.classList.toggle('is-current', el.dataset.map === name);
  }
}

const ui = {
  toast,
  onMapLoaded(meta) {
    $('map-name').textContent = meta.title;
    $('active-map-summary').textContent = `${meta.title}: ${meta.summary}`;
    highlightCurrentMap(meta.name);
  },
  onModeChange(mode) {
    titleOverlay.hidden = mode !== 'title';
    hud.hidden = mode !== 'playing' && mode !== 'paused';

    if (mode === 'paused') {
      if (!mapDialog.open) mapDialog.showModal();
    } else if (mapDialog.open) {
      mapDialog.close();
    }

    if (mode === 'win' || mode === 'dead') {
      $('end-dialog-title').textContent = mode === 'win' ? 'Simulation Complete — Victory' : 'Simulation Terminated';
      $('end-summary').textContent = `Levels cleared: ${game.levelsCleared} · Enemies neutralized: ${game.kills} · Techs: ${game.techs.length}`;
      if (!endDialog.open) endDialog.showModal();
    } else if (endDialog.open) {
      endDialog.close();
    }
  },
  showTechChoices(choices) {
    const grid = $('tech-grid');
    grid.innerHTML = '';
    for (const tech of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tech-card';
      btn.innerHTML = `<strong>${tech.name}</strong><span>${tech.desc}</span>`;
      btn.addEventListener('click', () => {
        techDialog.close();
        game.applyTech(tech);
      });
      grid.appendChild(btn);
    }
    if (!techDialog.open) techDialog.showModal();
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

    const aliveMobs = g.mobs.filter((m) => m.alive).length;
    const gravTxt = (g.world.meta.gravity * g.world.gravityDir).toFixed(g.world.meta.gravity < 1 ? 2 : 0);
    $('map-meta').textContent = `${gravTxt}G · ${aliveMobs} mobs · ${g.levelsCleared} cleared`;

    const boss = g.mobs.find((m) => m.isBoss && m.alive);
    $('boss-wrap').hidden = !boss;
    if (boss) {
      $('boss-bar').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    }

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
      btn.classList.toggle('is-active', i === g.player.weaponIdx);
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

// UI Button handlers
$('btn-start').addEventListener('click', () => game.startNewRun());
$('btn-browse-maps').addEventListener('click', () => {
  sfx.unlock();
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
$('btn-end-restart').addEventListener('click', () => {
  endDialog.close();
  game.startNewRun();
});
$('btn-end-maps').addEventListener('click', () => {
  endDialog.close();
  mapDialog.showModal();
});

mapDialog.addEventListener('close', () => {
  mapDialog.returnValue = '';
  if (game.mode === 'paused') {
    game.mode = 'playing';
    ui.onModeChange('playing');
  }
});
