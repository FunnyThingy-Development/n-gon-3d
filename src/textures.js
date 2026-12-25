// Procedural canvas textures matching n-gon's clean brutalist architectural aesthetic
import * as THREE from 'three';

const cache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function getArchitecturalTexture(key, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const {
    base = '#e4e7ec',
    seam = '#b8c0cc',
    speck = 'rgba(0,0,0,0.035)',
    tiles = 4,
    accent = null,
    stripes = false,
  } = opts;

  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete/matte micro-grain
  ctx.fillStyle = speck;
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 2;
    ctx.fillRect(x, y, s, s);
  }

  // Soft panel bevel shading
  const step = size / tiles;
  ctx.lineWidth = 2;
  ctx.strokeStyle = seam;
  for (let i = 0; i <= tiles; i++) {
    const p = Math.round(i * step) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle recessed anchor rivets at panel corners
  ctx.fillStyle = seam;
  for (let ix = 0; ix < tiles; ix++) {
    for (let iy = 0; iy < tiles; iy++) {
      const px = ix * step;
      const py = iy * step;
      ctx.fillRect(px + 8, py + 8, 3, 3);
      ctx.fillRect(px + step - 11, py + 8, 3, 3);
      ctx.fillRect(px + 8, py + step - 11, 3, 3);
      ctx.fillRect(px + step - 11, py + step - 11, 3, 3);
    }
  }

  if (accent) {
    ctx.fillStyle = accent;
    ctx.fillRect(0, size - 22, size, 12);
  }

  if (stripes) {
    ctx.save();
    ctx.fillStyle = '#1f2329';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f2b705';
    for (let i = -size; i < size * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i - size + 32, size);
      ctx.lineTo(i - size, size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getHazardStripeTexture() {
  return getArchitecturalTexture('hazard-stripe', { stripes: true });
}

export function getFloorGridTexture(base = '#d4d8e0', seam = '#9aa3b2') {
  return getArchitecturalTexture(`floor-${base}-${seam}`, { base, seam, tiles: 2 });
}

export function getWallTexture(base = '#e4e7ec', seam = '#b4bcc8', accent = null) {
  return getArchitecturalTexture(`wall-${base}-${seam}-${accent || 'none'}`, {
    base,
    seam,
    tiles: 2,
    accent,
  });
}

export function getBlockTexture(base = '#b8bec7', seam = '#788290') {
  const key = `block-${base}-${seam}`;
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle diagonal cross-brace texture for movable physics blocks
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 220, 220);

  ctx.strokeStyle = seam;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 244);

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(28, 28, 200, 14);

  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(108, 108, 40, 40);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getFluidTexture(colorA = '#168d80', colorB = '#2dd4bf') {
  const key = `fluid-${colorA}-${colorB}`;
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = colorB;
  for (let i = 0; i < 42; i++) {
    ctx.globalAlpha = 0.14 + Math.random() * 0.22;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 14 + Math.random() * 28, 6 + Math.random() * 14, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}
