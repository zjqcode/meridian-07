import * as THREE from 'three';

export interface BrushedMetalMaps {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates crisp machined brushed-titanium roughness and bump maps
 * directly on offscreen canvases (zero external bitmap dependencies).
 */
export function createBrushedMetalTextures(): BrushedMetalMaps {
  const size = 512;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  rCtx.fillStyle = '#5a5a5a';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const lum = 68 + Math.floor(Math.random() * 52);
    rCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    rCtx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 30 + Math.random() * 140;
    const alpha = 0.08 + Math.random() * 0.12;
    rCtx.fillStyle = `rgba(220,225,235,${alpha})`;
    rCtx.fillRect(x, y, len, 1);
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.drawImage(roughCanvas, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 1);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);

  return { roughnessMap, bumpMap };
}

/**
 * Generates high-resolution engraved millimeter vernier degree markings
 * and aerospace vermilion alignment notches for cylindrical/ring bezels.
 */
export function createVernierRingTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle machined border hairlines
  ctx.strokeStyle = 'rgba(232, 236, 242, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(w, 8);
  ctx.moveTo(0, h - 8);
  ctx.lineTo(w, h - 8);
  ctx.stroke();

  const totalTicks = 360;
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let deg = 0; deg < totalTicks; deg++) {
    const x = (deg / totalTicks) * w;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 10 === 0;
    const isSub = deg % 2 === 0;

    if (!isSub && !isMid && !isMajor) continue;

    if (deg % 90 === 0) {
      ctx.strokeStyle = '#ff4a1c';
      ctx.lineWidth = 3;
    } else if (isMajor) {
      ctx.strokeStyle = 'rgba(232, 236, 242, 0.9)';
      ctx.lineWidth = 2;
    } else if (isMid) {
      ctx.strokeStyle = 'rgba(232, 236, 242, 0.55)';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(232, 236, 242, 0.24)';
      ctx.lineWidth = 1;
    }

    const tickLen = isMajor ? 28 : isMid ? 18 : 10;
    ctx.beginPath();
    ctx.moveTo(x, h - 10);
    ctx.lineTo(x, h - 10 - tickLen);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = deg % 90 === 0 ? '#ff4a1c' : 'rgba(232, 236, 242, 0.88)';
      const label = `${String(deg).padStart(3, '0')}°`;
      ctx.fillText(label, x, 36);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
