// Wires NgonLive3DRenderer on top of the untouched original landgreen/n-gon simulation.
// Provides 1P (First-Person) <-> 3P (Third-Person) toggle (V), 2.5D pixel-locked hybrid,
// pure 2D fallback, optional 2D custom FX overlay, and depth expansion toggle.
import { NgonLive3DRenderer } from './renderer-3d.js';

function boot() {
  if (!(typeof simulation !== "undefined" ? simulation : undefined) || !(typeof m !== "undefined" ? m : undefined) || !(typeof level !== "undefined" ? level : undefined)) {
    setTimeout(boot, 40);
    return;
  }

  const glCanvas = document.getElementById('gl-canvas');
  const origCanvas = document.getElementById('canvas');
  const crosshair = document.getElementById('crosshair-3d');
  const bar = document.getElementById('ngon-3d-bar');
  const btn1p = document.getElementById('btn-3d-1p');
  const btn3p = document.getElementById('btn-3d-3p');
  const btn25d = document.getElementById('btn-3d-25d');
  const btn2d = document.getElementById('btn-3d-2d');
  const btnFx = document.getElementById('btn-3d-fx');
  const btnDepth = document.getElementById('btn-3d-depth');

  let renderer3d;
  try {
    renderer3d = new NgonLive3DRenderer(glCanvas);
  } catch (err) {
    console.warn('WebGL unavailable, staying in original 2D mode:', err);
    if (bar) bar.hidden = true;
    return;
  }

  function applyModeStyles() {
    const mode = renderer3d.cameraMode;
    const isMenu = !!((typeof simulation !== "undefined" ? simulation : undefined).onTitlePage || (typeof simulation !== "undefined" ? simulation : undefined).paused || (typeof simulation !== "undefined" ? simulation : undefined).isChoosing || (typeof levelEditor !== "undefined" ? levelEditor : undefined)?.isActive);

    if (mode === '2D') {
      glCanvas.style.display = 'none';
      origCanvas.style.opacity = '1';
      origCanvas.style.mixBlendMode = 'normal';
      origCanvas.style.pointerEvents = 'auto';
    } else if (mode === '2.5D' || (typeof simulation !== "undefined" ? simulation : undefined).onTitlePage) {
      glCanvas.style.display = 'block';
      // Composite original 2D canvas FX cleanly on top of exact pixel-locked 3D geometry!
      origCanvas.style.opacity = renderer3d.showFx ? ((typeof simulation !== "undefined" ? simulation : undefined).onTitlePage ? '0.28' : '0.46') : '0';
      origCanvas.style.mixBlendMode = 'multiply';
      origCanvas.style.pointerEvents = 'auto';
    } else {
      // 1P & 3P true 3D perspectives
      glCanvas.style.display = 'block';
      origCanvas.style.opacity = '0';
      origCanvas.style.pointerEvents = 'auto';
    }

    if (crosshair) {
      crosshair.hidden = isMenu || (mode !== '1P' && mode !== '3P');
    }

    btn1p.classList.toggle('is-active', mode === '1P');
    btn3p.classList.toggle('is-active', mode === '3P');
    btn25d.classList.toggle('is-active', mode === '2.5D');
    btn2d.classList.toggle('is-active', mode === '2D');
    btnFx.classList.toggle('is-active', renderer3d.showFx);
    btnDepth.classList.toggle('is-active', renderer3d.depthExpand);

    // Release pointer lock automatically when entering original n-gon menus/choice screens!
    if (isMenu && document.pointerLockElement === origCanvas) {
      document.exitPointerLock?.();
    }
  }

  function setMode(mode) {
    renderer3d.cameraMode = mode;
    if (mode === '1P') {
      // Align camera along player's current facing direction cleanly!
      renderer3d.yaw = ((typeof m !== "undefined" ? m : undefined)?.angle !== undefined && Math.cos((typeof m !== "undefined" ? m : undefined).angle) < 0) ? Math.PI / 2 : -Math.PI / 2;
      renderer3d.pitch = 0;
    } else if (mode === '3P') {
      renderer3d.yaw = 0.24; // crisp 3/4 angled showcase view looking slightly down corridor
      renderer3d.pitch = 0.14;
    }
    if (mode !== '1P' && mode !== '3P' && document.pointerLockElement === origCanvas) {
      document.exitPointerLock?.();
    }
    applyModeStyles();
  }

  // Buttons
  btn1p.addEventListener('click', () => setMode('1P'));
  btn3p.addEventListener('click', () => setMode('3P'));
  btn25d.addEventListener('click', () => setMode('2.5D'));
  btn2d.addEventListener('click', () => setMode('2D'));
  btnFx.addEventListener('click', () => {
    renderer3d.showFx = !renderer3d.showFx;
    applyModeStyles();
  });
  btnDepth.addEventListener('click', () => {
    renderer3d.depthExpand = !renderer3d.depthExpand;
    applyModeStyles();
  });

  // Keyboard: V toggles directly between First-Person (1P) and Third-Person (3P)!
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyV') {
      setMode(renderer3d.cameraMode === '1P' ? '3P' : '1P');
    } else if (e.code === 'KeyB') {
      setMode(renderer3d.cameraMode === '2.5D' ? '2D' : '2.5D');
    }
  });

  // Mouse look in 1P & 3P (supports Pointer Lock AND right-drag/hover fallback!)
  let dragLook = false;
  let lastPtr = { x: 0, y: 0 };
  origCanvas.addEventListener('mousedown', (e) => {
    const isMenu = !!((typeof simulation !== "undefined" ? simulation : undefined).onTitlePage || (typeof simulation !== "undefined" ? simulation : undefined).paused || (typeof simulation !== "undefined" ? simulation : undefined).isChoosing || (typeof levelEditor !== "undefined" ? levelEditor : undefined)?.isActive);
    if (isMenu) return;
    if (renderer3d.cameraMode === '1P' && document.pointerLockElement !== origCanvas) {
      try {
        const res = origCanvas.requestPointerLock?.();
        if (res && res.catch) res.catch(() => {});
      } catch {
        // Ignore headless pointer-lock restrictions
      }
    }
    if (renderer3d.cameraMode === '3P' && e.button === 1) {
      dragLook = true;
      lastPtr = { x: e.clientX, y: e.clientY };
    }
  });
  window.addEventListener('mouseup', () => { dragLook = false; });
  window.addEventListener('mousemove', (e) => {
    const isMenu = !!((typeof simulation !== "undefined" ? simulation : undefined).onTitlePage || (typeof simulation !== "undefined" ? simulation : undefined).paused || (typeof simulation !== "undefined" ? simulation : undefined).isChoosing || (typeof levelEditor !== "undefined" ? levelEditor : undefined)?.isActive);
    if (isMenu) return;
    const sens = 0.0028;
    if ((renderer3d.cameraMode === '1P' || renderer3d.cameraMode === '3P') && document.pointerLockElement === origCanvas) {
      renderer3d.yaw -= e.movementX * sens;
      renderer3d.pitch = Math.max(-1.35, Math.min(1.35, renderer3d.pitch - e.movementY * sens));
    } else if (dragLook && renderer3d.cameraMode === '3P') {
      renderer3d.yaw -= (e.clientX - lastPtr.x) * sens * 1.4;
      renderer3d.pitch = Math.max(-1.2, Math.min(1.2, renderer3d.pitch - (e.clientY - lastPtr.y) * sens * 1.4));
      lastPtr = { x: e.clientX, y: e.clientY };
    } else if (renderer3d.cameraMode === '3P') {
      // Gentle responsive mouse tilt in 3P even without pointer lock!
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      renderer3d.yaw = nx * 0.45;
      renderer3d.pitch = -ny * 0.28 + 0.1;
    }
  });

  // Start in crisp pixel-locked 2.5D hybrid (exact 100% original parity + live 3D depth & shadows!)
  setMode('2.5D');

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    applyModeStyles();
    renderer3d.renderFrame(dt);
  }
  requestAnimationFrame(frame);

  window.__ngon3d = {
    renderer: renderer3d,
    setMode,
    get mode() { return renderer3d.cameraMode; },
  };
}

boot();
