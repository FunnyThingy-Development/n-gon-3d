// Lightweight, rock-solid 3D physics engine tuned for n-gon's crisp movement,
// extruded sloped polygons, moving platforms, dynamic blocks, and mirror raycasts.
import * as THREE from 'three';

const _tmpV = new THREE.Vector3();

// Point-in-2D-polygon (ray casting)
export function pointInPoly2D(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Closest point on 2D segment AB to P
function closestPointSeg2D(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-9) return [ax, ay];
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return [ax + t * dx, ay + t * dy];
}

// Resolve circle (center cx,cy, radius r) in XY against extruded 2D polygon prism
export function resolveCirclePoly2D(cx, cy, r, poly) {
  const { pts, minX, maxX, minY, maxY } = poly;
  if (cx + r < minX || cx - r > maxX || cy + r < minY || cy - r > maxY) return null;

  let bestDist2 = Infinity;
  let bestPx = cx, bestPy = cy;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const [qx, qy] = closestPointSeg2D(cx, cy, ax, ay, bx, by);
    const dx = cx - qx, dy = cy - qy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestPx = qx;
      bestPy = qy;
    }
  }

  const inside = pointInPoly2D(cx, cy, pts);
  const dist = Math.sqrt(bestDist2);
  if (!inside && dist >= r) return null;

  let nx = 0, ny = 1, pen = 0;
  if (dist > 1e-5) {
    nx = (cx - bestPx) / dist;
    ny = (cy - bestPy) / dist;
    if (inside) { nx = -nx; ny = -ny; pen = r + dist; }
    else { pen = r - dist; }
  } else {
    // Fallback push out vertically toward nearest horizontal edge
    ny = cy > (minY + maxY) * 0.5 ? 1 : -1;
    pen = r;
  }
  return { nx, ny, pen };
}

// Resolve entity AABB (x, y, z center; hw, hh, hd half-extents) against solid box AABB
export function resolveAABB(ent, solid, stepUp = 0) {
  if (!solid.active) return null;
  const dx = ent.x - solid.x;
  const dy = ent.y - solid.y;
  const dz = ent.z - solid.z;
  const ox = ent.hw + solid.w * 0.5 - Math.abs(dx);
  const oy = ent.hh + solid.h * 0.5 - Math.abs(dy);
  const oz = ent.hd + solid.d * 0.5 - Math.abs(dz);
  if (ox <= 0 || oy <= 0 || oz <= 0) return null;

  // Small step-up allowance when walking horizontally onto low lips/stairs
  if (stepUp > 0 && oy > 0 && oy <= stepUp && dy > 0 && Math.min(ox, oz) > 0.03) {
    ent.y += oy;
    return { nx: 0, ny: 1, nz: 0, pen: oy };
  }

  if (oy <= ox && oy <= oz) {
    const sign = dy >= 0 ? 1 : -1;
    ent.y += sign * oy;
    return { nx: 0, ny: sign, nz: 0, pen: oy };
  } else if (ox <= oz) {
    const sign = dx >= 0 ? 1 : -1;
    ent.x += sign * ox;
    return { nx: sign, ny: 0, nz: 0, pen: ox };
  } else {
    const sign = dz >= 0 ? 1 : -1;
    ent.z += sign * oz;
    return { nx: 0, ny: 0, nz: sign, pen: oz };
  }
}

// Resolve entity against all world solids + sloped extruded polygons
export function resolveWorldCollisions(ent, world, opts = {}) {
  const { gravDir = 1, stepUp = 0.42, onTouchSolid = null } = opts;
  let grounded = false;
  let carryX = 0, carryY = 0;

  // Solid boxes (static, doors, movers, elevators, mirrors, vanishes)
  for (let i = 0; i < world.solids.length; i++) {
    const s = world.solids[i];
    if (!s.active) continue;
    const hit = resolveAABB(ent, s, stepUp);
    if (!hit) continue;
    if (onTouchSolid) onTouchSolid(s, hit);
    if (hit.ny * gravDir > 0.55) {
      grounded = true;
      if (ent.vy * gravDir < 0) ent.vy = 0;
      carryX = s.vx || 0;
      carryY = s.vy || 0;
    } else if (hit.ny * gravDir < -0.55) {
      if (ent.vy * gravDir > 0) ent.vy = 0;
    }
    if (Math.abs(hit.nx) > 0.5 && ent.vx * hit.nx < 0) ent.vx = 0;
    if (Math.abs(hit.nz) > 0.5 && ent.vz * hit.nz < 0) ent.vz = 0;
  }

  // Rotating mechanical bars (approximate as rotated bounding test in XY)
  for (let i = 0; i < world.rotors.length; i++) {
    const rt = world.rotors[i];
    if (Math.abs(ent.z - rt.z) > ent.hd + rt.d * 0.5) continue;
    const dx = ent.x - rt.x;
    const dy = ent.y - rt.y;
    const ca = Math.cos(-rt.angle);
    const sa = Math.sin(-rt.angle);
    const lx = dx * ca - dy * sa;
    const ly = dx * sa + dy * ca;
    const ox = ent.hw + rt.w * 0.5 - Math.abs(lx);
    const oy = ent.hh + rt.h * 0.5 - Math.abs(ly);
    if (ox > 0 && oy > 0) {
      let nxl = 0, nyl = 0, pen = 0;
      if (oy < ox) { nyl = ly >= 0 ? 1 : -1; pen = oy; }
      else { nxl = lx >= 0 ? 1 : -1; pen = ox; }
      const nx = nxl * ca + nyl * sa;
      const ny = -nxl * sa + nyl * ca;
      ent.x += nx * pen;
      ent.y += ny * pen;
      if (ny * gravDir > 0.45) {
        grounded = true;
        if (ent.vy * gravDir < 0) ent.vy = 0;
      }
      // Tangential push from rotor spin!
      const tangX = -dy * rt.av;
      const tangY = dx * rt.av;
      ent.vx += tangX * 0.04;
      ent.vy += tangY * 0.04;
    }
  }

  // Extruded sloped polygon prisms (`mapVertex`)
  const r = Math.max(ent.hw, ent.hh * 0.85);
  for (let i = 0; i < world.polys.length; i++) {
    const poly = world.polys[i];
    if (ent.z + ent.hd < poly.zMin || ent.z - ent.hd > poly.zMax) continue;
    // Approximate capsule vertically with two circle samples (feet & torso) for super smooth slope walking!
    for (const yOff of [-ent.hh * 0.45, ent.hh * 0.45]) {
      const hit = resolveCirclePoly2D(ent.x, ent.y + yOff, Math.min(r, ent.hh * 0.62), poly);
      if (!hit) continue;
      ent.x += hit.nx * hit.pen;
      ent.y += hit.ny * hit.pen;
      if (hit.ny * gravDir > 0.42) {
        grounded = true;
        if (ent.vy * gravDir < 0) ent.vy = 0;
      } else if (hit.ny * gravDir < -0.42) {
        if (ent.vy * gravDir > 0) ent.vy = 0;
      }
      const vn = ent.vx * hit.nx + ent.vy * hit.ny;
      if (vn < 0) {
        ent.vx -= hit.nx * vn * 0.9;
        ent.vy -= hit.ny * vn * 0.9;
      }
    }
  }

  return { grounded, carryX, carryY };
}

// Fast ray-vs-AABB intersection returning distance t and outward normal
export function raycastAABB(origin, dir, box, maxDist = 120) {
  const minX = box.x - box.w * 0.5, maxX = box.x + box.w * 0.5;
  const minY = box.y - box.h * 0.5, maxY = box.y + box.h * 0.5;
  const minZ = box.z - box.d * 0.5, maxZ = box.z + box.d * 0.5;

  let tmin = -Infinity, tmax = Infinity;
  let nx = 0, ny = 0, nz = 0;

  if (Math.abs(dir.x) > 1e-6) {
    const t1 = (minX - origin.x) / dir.x;
    const t2 = (maxX - origin.x) / dir.x;
    const tNear = Math.min(t1, t2), tFar = Math.max(t1, t2);
    if (tNear > tmin) { tmin = tNear; nx = dir.x > 0 ? -1 : 1; ny = 0; nz = 0; }
    tmax = Math.min(tmax, tFar);
  } else if (origin.x < minX || origin.x > maxX) return null;

  if (Math.abs(dir.y) > 1e-6) {
    const t1 = (minY - origin.y) / dir.y;
    const t2 = (maxY - origin.y) / dir.y;
    const tNear = Math.min(t1, t2), tFar = Math.max(t1, t2);
    if (tNear > tmin) { tmin = tNear; nx = 0; ny = dir.y > 0 ? -1 : 1; nz = 0; }
    tmax = Math.min(tmax, tFar);
  } else if (origin.y < minY || origin.y > maxY) return null;

  if (Math.abs(dir.z) > 1e-6) {
    const t1 = (minZ - origin.z) / dir.z;
    const t2 = (maxZ - origin.z) / dir.z;
    const tNear = Math.min(t1, t2), tFar = Math.max(t1, t2);
    if (tNear > tmin) { tmin = tNear; nx = 0; ny = 0; nz = dir.z > 0 ? -1 : 1; }
    tmax = Math.min(tmax, tFar);
  } else if (origin.z < minZ || origin.z > maxZ) return null;

  if (tmax < Math.max(0, tmin) || tmin > maxDist || tmin < 0.01) return null;
  return {
    t: tmin,
    point: origin.clone().addScaledVector(dir, tmin),
    normal: new THREE.Vector3(nx, ny, nz),
    box,
  };
}

// Raycast against all world solids + dynamic blocks + mobs
export function raycastWorld(origin, dir, world, maxDist = 110, mobs = []) {
  let best = null;
  for (let i = 0; i < world.solids.length; i++) {
    const s = world.solids[i];
    if (!s.active || s.noMesh) continue;
    const hit = raycastAABB(origin, dir, s, best ? best.t : maxDist);
    if (hit) best = { ...hit, kind: s.isMirror ? 'mirror' : 'solid', target: s };
  }
  for (let i = 0; i < world.bodies.length; i++) {
    const b = world.bodies[i];
    if (!b.active) continue;
    const hit = raycastAABB(origin, dir, b, best ? best.t : maxDist);
    if (hit) best = { ...hit, kind: 'body', target: b };
  }
  for (let i = 0; i < mobs.length; i++) {
    const mob = mobs[i];
    if (!mob.alive) continue;
    const box = { x: mob.pos.x, y: mob.pos.y, z: mob.pos.z, w: mob.radius * 2, h: mob.radius * 2.1, d: mob.radius * 2 };
    const hit = raycastAABB(origin, dir, box, best ? best.t : maxDist);
    if (hit) best = { ...hit, kind: 'mob', target: mob };
  }
  return best;
}

// Segment distance to point (for lasers, fizzlers, etc.)
export function distToSegment3D(p, a, b) {
  const ab = _tmpV.subVectors(b, a);
  const len2 = ab.lengthSq();
  if (len2 < 1e-6) return p.distanceTo(a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / len2));
  const cx = a.x + ab.x * t;
  const cy = a.y + ab.y * t;
  const cz = a.z + ab.z * t;
  return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
}
