import * as THREE from 'three';

export interface MegastructureMaps {
  albedoMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates high-density 1024x1024 procedural megastructure hull plating textures:
 * - Hierarchical armor panels, bevel trenches & structural ribs
 * - Thousands of microscopic illuminated habitat/deck windows & energy conduits
 */
export function createMegastructureTextures(): MegastructureMaps {
  const size = 1024;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base dark gunmetal titanium
  aCtx.fillStyle = '#181e26';
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);

  // Hierarchical armor plating subdivisions
  const cols = 16;
  const rows = 16;
  const cw = size / cols;
  const ch = size / rows;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * cw;
      const y = gy * ch;
      const shade = 20 + Math.floor(Math.random() * 20);
      aCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      aCtx.fillRect(x + 2, y + 2, cw - 4, ch - 4);

      const rough = 75 + Math.floor(Math.random() * 65);
      rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
      rCtx.fillRect(x + 2, y + 2, cw - 4, ch - 4);

      // Sub-panels
      if ((gx + gy) % 3 === 0) {
        aCtx.strokeStyle = '#0c1015';
        aCtx.lineWidth = 2;
        aCtx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
      }

      // Microscopic illuminated deck window clusters (scales hull to multi-kilometer size!)
      if (Math.random() > 0.32) {
        const deckRows = 2 + Math.floor(Math.random() * 3);
        for (let dr = 0; dr < deckRows; dr++) {
          const wy = y + 10 + dr * 13;
          for (let wx = x + 8; wx < x + cw - 10; wx += 5) {
            if (Math.random() > 0.36) {
              const bright = 0.45 + Math.random() * 0.55;
              eCtx.fillStyle = `rgba(255,255,255,${bright.toFixed(2)})`;
              eCtx.fillRect(wx, wy, 3, 2);
            }
          }
        }
      }
    }
  }

  // Major structural trench seams & glowing plasma power conduits
  for (let i = 1; i < 4; i++) {
    const pos = (i * size) / 4;
    aCtx.fillStyle = '#090c10';
    aCtx.fillRect(0, pos - 4, size, 8);
    aCtx.fillRect(pos - 4, 0, 8, size);

    eCtx.fillStyle = 'rgba(255,255,255,0.65)';
    eCtx.fillRect(0, pos - 1, size, 2);
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(roughCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { albedoMap, emissiveMap, roughnessMap, bumpMap };
}
