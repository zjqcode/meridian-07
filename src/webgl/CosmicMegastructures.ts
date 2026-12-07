import * as THREE from 'three';
import type { ArtStyleConfig } from '../styles/themes';
import { createMegastructureTextures, type MegastructureMaps } from './MegastructureTextures';

export interface CosmicPart {
  obj: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface CosmicMegastructure {
  group: THREE.Group;
  parts: CosmicPart[];
  update: (time: number, dt: number, overdrive: number) => void;
}

export interface CosmicMaterialBank {
  hullMaps: MegastructureMaps;
  hullMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  accentGlowMat: THREE.MeshStandardMaterial;
  coreEnergyMat: THREE.MeshBasicMaterial;
  holoMainMat: THREE.MeshBasicMaterial;
  holoAccentMat: THREE.MeshBasicMaterial;
  starUniforms: {
    uTime: { value: number };
    uOverdrive: { value: number };
    uAccent: { value: THREE.Color };
  };
  wormholeUniforms: {
    uTime: { value: number };
    uOverdrive: { value: number };
    uAccent: { value: THREE.Color };
    uInk: { value: THREE.Color };
  };
  diskUniforms: {
    uTime: { value: number };
    uOverdrive: { value: number };
    uAccent: { value: THREE.Color };
    uInk: { value: THREE.Color };
  };
  tracked: { mesh: THREE.Mesh; pbr: THREE.Material; holo: THREE.Material }[];
}

const STAR_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOverdrive;
  uniform vec3 uAccent;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocal;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);

    float gran = sin(vLocal.x * 5.0 + uTime * 1.8)
               * cos(vLocal.y * 5.5 - uTime * 1.4)
               * sin(vLocal.z * 4.8 + uTime * 2.1);
    float cell = smoothstep(-0.35, 0.75, gran);

    vec3 hotCore = mix(uAccent, vec3(1.0, 0.96, 0.88), 0.45 + cell * 0.45);
    vec3 corona = uAccent * rim * (1.6 + uOverdrive * 1.4);
    gl_FragColor = vec4(hotCore * (1.05 + uOverdrive * 0.7) + corona, 1.0);
  }
`;

const WORMHOLE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WORMHOLE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOverdrive;
  uniform vec3 uAccent;
  uniform vec3 uInk;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;

    float a = atan(p.y, p.x);
    float vortex = sin(16.0 / (d + 0.14) - uTime * (4.5 + uOverdrive * 6.0) + a * 3.0);
    float rings = cos(d * 24.0 - uTime * 5.0);
    float energy = smoothstep(-0.2, 0.9, vortex * 0.6 + rings * 0.4);
    float abyss = smoothstep(0.05, 0.45, d);

    vec3 col = mix(vec3(0.01, 0.015, 0.02), mix(uAccent * 1.3, uInk, 0.35), energy * abyss);
    float rim = pow(d, 3.0);
    col += uAccent * rim * (1.2 + uOverdrive * 1.1);
    float alpha = smoothstep(1.0, 0.88, d) * (0.4 + 0.6 * abyss);
    gl_FragColor = vec4(col, alpha);
  }
`;

const DISK_VERT = /* glsl */ `
  varying vec2 vLocal;
  void main() {
    vLocal = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DISK_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOverdrive;
  uniform vec3 uAccent;
  uniform vec3 uInk;
  varying vec2 vLocal;

  void main() {
    float r = length(vLocal);
    float t = clamp((r - 1.55) / 3.25, 0.0, 1.0);
    if (t <= 0.0 || t >= 1.0) discard;

    float a = atan(vLocal.y, vLocal.x);
    float speed = (3.2 / (0.35 + t)) * uTime * (1.0 + uOverdrive * 0.8);
    float spiral = sin(a * 5.0 - r * 4.2 + speed) * 0.5 + 0.5;
    float doppler = 0.72 + 0.35 * cos(a + 0.9);
    float fade = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.35, 1.0, t));
    float hot = exp(-t * 4.2);

    vec3 col = mix(uAccent * 0.9, uInk * 1.3, hot * 0.75 + spiral * 0.25) * doppler * (1.15 + uOverdrive * 1.1);
    float alpha = fade * (0.35 + spiral * 0.55 + hot * 0.45);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createCosmicMaterialBank(): CosmicMaterialBank {
  const hullMaps = createMegastructureTextures();
  hullMaps.albedoMap.repeat.set(3, 2);
  hullMaps.emissiveMap.repeat.set(3, 2);
  hullMaps.roughnessMap.repeat.set(3, 2);
  hullMaps.bumpMap.repeat.set(3, 2);

  const hullMat = new THREE.MeshStandardMaterial({
    map: hullMaps.albedoMap,
    emissiveMap: hullMaps.emissiveMap,
    emissive: new THREE.Color(0x1eff36),
    emissiveIntensity: 1.05,
    roughnessMap: hullMaps.roughnessMap,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.03,
    metalness: 0.88,
    roughness: 0.34,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    metalness: 0.92,
    roughness: 0.32,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xbcc6d6,
    metalness: 0.94,
    roughness: 0.2,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1eff36,
    emissive: 0x1eff36,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const coreEnergyMat = new THREE.MeshBasicMaterial({
    color: 0x1eff36,
    transparent: true,
    opacity: 0.88,
  });

  const holoMainMat = new THREE.MeshBasicMaterial({
    color: 0xf5f8f6,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
  });

  const holoAccentMat = new THREE.MeshBasicMaterial({
    color: 0x1eff36,
    wireframe: true,
    transparent: true,
    opacity: 0.9,
  });

  return {
    hullMaps,
    hullMat,
    armorMat,
    steelMat,
    accentGlowMat,
    coreEnergyMat,
    holoMainMat,
    holoAccentMat,
    starUniforms: {
      uTime: { value: 0 },
      uOverdrive: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    },
    wormholeUniforms: {
      uTime: { value: 0 },
      uOverdrive: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
      uInk: { value: new THREE.Color(0xf5f8f6) },
    },
    diskUniforms: {
      uTime: { value: 0 },
      uOverdrive: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
      uInk: { value: new THREE.Color(0xf5f8f6) },
    },
    tracked: [],
  };
}

export function applyStyleToCosmicBank(bank: CosmicMaterialBank, cfg: ArtStyleConfig): void {
  bank.hullMat.emissive.setHex(cfg.accentHex);
  bank.hullMat.emissiveIntensity = cfg.isLight ? 0.35 : 1.05;
  bank.accentGlowMat.color.setHex(cfg.accentHex);
  bank.accentGlowMat.emissive.setHex(cfg.accentHex);
  bank.accentGlowMat.emissiveIntensity = cfg.isLight ? 0.5 : 1.5;
  bank.coreEnergyMat.color.setHex(cfg.accentHex);
  bank.holoAccentMat.color.setHex(cfg.accentHex);
  bank.holoMainMat.color.setHex(cfg.inkHex);
  bank.steelMat.color.setHex(cfg.isLight ? 0x5c6982 : 0xbcc6d6);
  bank.armorMat.color.setHex(cfg.isLight ? 0x263144 : 0x161c24);

  bank.starUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.wormholeUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.wormholeUniforms.uInk.value.setHex(cfg.inkHex);
  bank.diskUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.diskUniforms.uInk.value.setHex(cfg.inkHex);
}

export function setCosmicHoloMode(bank: CosmicMaterialBank, holo: boolean): void {
  for (const item of bank.tracked) {
    item.mesh.material = holo ? item.holo : item.pbr;
  }
}

function addPart(
  bank: CosmicMaterialBank,
  parts: CosmicPart[],
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  isAccentHolo: boolean,
  pos: THREE.Vector3,
  explodeOffset: THREE.Vector3,
  rot?: THREE.Euler,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(pos);
  if (rot) mesh.rotation.copy(rot);
  parent.add(mesh);
  parts.push({ obj: mesh, restPos: pos.clone(), explodeOffset });
  bank.tracked.push({
    mesh,
    pbr: mat,
    holo: isAccentHolo ? bank.holoAccentMat : bank.holoMainMat,
  });
  return mesh;
}

function createEscortFleet(
  bank: CosmicMaterialBank,
  count: number,
  orbitRadius: number,
): { inst: THREE.InstancedMesh; data: { a: number; speed: number; r: number; y: number }[] } {
  const inst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.032, 0.14, 4),
    bank.coreEnergyMat,
    count,
  );
  const data = [];
  for (let i = 0; i < count; i++) {
    data.push({
      a: (i / count) * Math.PI * 2 + Math.random() * 0.4,
      speed: (0.28 + Math.random() * 0.36) * (i % 2 === 0 ? 1 : -1),
      r: orbitRadius * (0.85 + Math.random() * 0.45),
      y: (Math.random() - 0.5) * 2.2,
    });
  }
  return { inst, data };
}

/**
 * 01 — HYPERION DREADNOUGHT (14.2 KM Capital Starship)
 */
export function buildHyperionDreadnought(bank: CosmicMaterialBank): CosmicMegastructure {
  const group = new THREE.Group();
  const parts: CosmicPart[] = [];
  const dummy = new THREE.Object3D();

  // Multi-tiered colossal wedge-shaped armored hull decks (illuminated micro-windows!)
  addPart(bank, parts, group, new THREE.BoxGeometry(1.15, 0.48, 5.4), bank.hullMat, false, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
  addPart(bank, parts, group, new THREE.BoxGeometry(0.84, 0.36, 4.2), bank.hullMat, false, new THREE.Vector3(0, 0.42, -0.35), new THREE.Vector3(0, 0.85, 0));
  addPart(bank, parts, group, new THREE.BoxGeometry(0.95, 0.32, 3.8), bank.hullMat, false, new THREE.Vector3(0, -0.38, -0.25), new THREE.Vector3(0, -0.85, 0));

  // Forward armored bow prow wedge
  addPart(
    bank,
    parts,
    group,
    new THREE.ConeGeometry(0.75, 2.5, 4),
    bank.hullMat,
    false,
    new THREE.Vector3(0, 0, 3.85),
    new THREE.Vector3(0, 0, 1.25),
    new THREE.Euler(Math.PI / 2, Math.PI / 4, 0),
  );

  // Monumental Dorsal Command Citadel Tower + Glowing Bridge Slit
  addPart(bank, parts, group, new THREE.BoxGeometry(0.46, 0.92, 1.15), bank.hullMat, false, new THREE.Vector3(0, 1.02, -1.45), new THREE.Vector3(0, 1.45, -0.2));
  addPart(bank, parts, group, new THREE.BoxGeometry(0.82, 0.14, 0.42), bank.steelMat, false, new THREE.Vector3(0, 1.38, -1.35), new THREE.Vector3(0, 1.75, -0.2));
  addPart(bank, parts, group, new THREE.BoxGeometry(0.72, 0.06, 0.45), bank.accentGlowMat, true, new THREE.Vector3(0, 1.38, -1.32), new THREE.Vector3(0, 1.75, -0.2));

  // Hidden Spinal Warp Reactor (revealed on Explode!)
  const spinalCore = addPart(
    bank,
    parts,
    group,
    new THREE.CylinderGeometry(0.18, 0.18, 4.4, 12),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, 0.04, 0),
    new THREE.Vector3(0, 0.42, 0),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );

  // Broadside Armored Hangar Sponsons + Glowing Trench Rails
  for (const s of [-1, 1]) {
    addPart(bank, parts, group, new THREE.BoxGeometry(0.62, 0.36, 3.6), bank.hullMat, false, new THREE.Vector3(s * 0.92, -0.04, -0.45), new THREE.Vector3(s * 1.15, 0, 0));
    addPart(bank, parts, group, new THREE.BoxGeometry(0.06, 0.1, 4.4), bank.accentGlowMat, true, new THREE.Vector3(s * 1.24, 0.02, -0.25), new THREE.Vector3(s * 1.35, 0, 0));
    // Lateral stabilizer fins
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(1.15, 0.06, 1.25),
      bank.armorMat,
      false,
      new THREE.Vector3(s * 1.48, -0.08, -1.5),
      new THREE.Vector3(s * 1.4, -0.25, -0.3),
      new THREE.Euler(0, s * -0.35, 0),
    );
  }

  // 6 Colossal Recessed Main Ion Thrusters + Volumetric Plumes
  const plumes: THREE.Mesh[] = [];
  const thrusterOffsets = [
    [-0.52, 0.14],
    [0.52, 0.14],
    [-0.52, -0.18],
    [0.52, -0.18],
    [0, 0.22],
    [0, -0.22],
  ];
  for (const [tx, ty] of thrusterOffsets) {
    addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.14, 0.19, 0.72, 14),
      bank.steelMat,
      false,
      new THREE.Vector3(tx, ty, -2.85),
      new THREE.Vector3(tx * 0.4, ty * 0.4, -1.05),
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
    const plume = addPart(
      bank,
      parts,
      group,
      new THREE.ConeGeometry(0.15, 1.1, 14),
      bank.coreEnergyMat,
      true,
      new THREE.Vector3(tx, ty, -3.65),
      new THREE.Vector3(tx * 0.4, ty * 0.4, -1.45),
      new THREE.Euler(-Math.PI / 2, 0, 0),
    );
    plumes.push(plume);
  }

  // 18 Orbiting Tiny Escort Fighter Specks (extreme scale anchor!)
  const fleet = createEscortFleet(bank, 18, 2.8);
  group.add(fleet.inst);

  group.rotation.set(0.18, -0.58, 0.06);

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      spinalCore.rotation.z += dt * 1.5;
      const thrustScale = 0.88 + Math.sin(time * 14) * 0.15 + overdrive * 0.8;
      plumes.forEach((p) => p.scale.set(1, thrustScale, 1));

      for (let i = 0; i < fleet.data.length; i++) {
        const f = fleet.data[i];
        f.a += f.speed * dt * (1 + overdrive * 1.8);
        dummy.position.set(Math.cos(f.a) * f.r, f.y * 0.45, Math.sin(f.a) * (f.r * 1.35));
        dummy.rotation.set(Math.PI / 2, 0, -f.a + (f.speed > 0 ? 0 : Math.PI));
        dummy.updateMatrix();
        fleet.inst.setMatrixAt(i, dummy.matrix);
      }
      fleet.inst.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 02 — DYSON SPHERE CITADEL (恒星级戴森能源穹顶)
 */
export function buildDysonCitadel(bank: CosmicMaterialBank): CosmicMegastructure {
  const group = new THREE.Group();
  const parts: CosmicPart[] = [];
  const dummy = new THREE.Object3D();

  // Blazing Procedural Solar Star Core
  const star = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 48, 48),
    new THREE.ShaderMaterial({
      uniforms: bank.starUniforms,
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
    }),
  );
  group.add(star);
  parts.push({ obj: star, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3() });

  // 36 Geodesic Hexagonal Hull-Textured Dyson Megapanels enclosing the Star
  for (let i = 0; i < 36; i++) {
    // Leave a dramatic viewing window facing +Z so the blazing star core shines through!
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 36);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    if (dir.z > 0.72 && Math.abs(dir.y) < 0.55) continue;

    const panel = addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.42, 0.46, 0.09, 6),
      i % 4 === 0 ? bank.steelMat : bank.hullMat,
      false,
      dir.clone().multiplyScalar(1.92),
      dir.clone().multiplyScalar(1.15),
    );
    panel.lookAt(dir.clone().multiplyScalar(5));
    panel.rotateX(Math.PI / 2);
  }

  // 4 Towering Equatorial Collector Spires + Dual Orbital Rings
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.ConeGeometry(0.24, 1.35, 6),
      bank.hullMat,
      false,
      new THREE.Vector3(Math.cos(a) * 2.55, 0, Math.sin(a) * 2.55),
      new THREE.Vector3(Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2),
      new THREE.Euler(0, 0, a - Math.PI / 2),
    );
  }

  const ringA = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(2.65, 0.06, 12, 96),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0.7, 0),
    new THREE.Euler(0.45, 0.25, 0),
  );
  const ringB = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(2.95, 0.045, 12, 96),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, -0.7, 0),
    new THREE.Euler(-0.55, 0.7, 0),
  );

  const fleet = createEscortFleet(bank, 24, 3.4);
  group.add(fleet.inst);

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      bank.starUniforms.uTime.value = time;
      bank.starUniforms.uOverdrive.value = overdrive;
      ringA.rotation.z += dt * (0.45 + overdrive * 0.9);
      ringB.rotation.x -= dt * (0.35 + overdrive * 0.7);

      for (let i = 0; i < fleet.data.length; i++) {
        const f = fleet.data[i];
        f.a += f.speed * dt * (1 + overdrive * 1.8);
        dummy.position.set(Math.cos(f.a) * f.r, f.y, Math.sin(f.a) * f.r);
        dummy.rotation.set(Math.PI / 2, 0, -f.a);
        dummy.updateMatrix();
        fleet.inst.setMatrixAt(i, dummy.matrix);
      }
      fleet.inst.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 03 — SOLARIS RINGWORLD (轨道环状世界巨构)
 */
export function buildSolarisRingworld(bank: CosmicMaterialBank): CosmicMegastructure {
  const group = new THREE.Group();
  const parts: CosmicPart[] = [];
  const dummy = new THREE.Object3D();

  // Miniature Central Beacon Star
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 32, 32),
    new THREE.ShaderMaterial({
      uniforms: bank.starUniforms,
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
    }),
  );
  group.add(sun);
  parts.push({ obj: sun, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3() });

  // 12 Massive Armored Orbital Ringworld Segments
  const R = 2.85;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const seg = addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(1.42, 0.72, 0.42),
      bank.hullMat,
      false,
      new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R),
      new THREE.Vector3(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1),
      new THREE.Euler(0, -a + Math.PI / 2, 0),
    );
    // Inner glowing sky-band wall
    const sky = addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(1.38, 0.24, 0.06),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * (R - 0.24), 0, Math.sin(a) * (R - 0.24)),
      new THREE.Vector3(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9),
      new THREE.Euler(0, -a + Math.PI / 2, 0),
    );
    void seg;
    void sky;
  }

  // 4 Towering Axial Docking Citadels
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.38, 1.85, 0.48),
      bank.steelMat,
      false,
      new THREE.Vector3(Math.cos(a) * (R + 0.15), 0, Math.sin(a) * (R + 0.15)),
      new THREE.Vector3(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35),
      new THREE.Euler(0, -a + Math.PI / 2, 0),
    );
  }

  const fleet = createEscortFleet(bank, 24, 3.6);
  group.add(fleet.inst);

  group.rotation.set(0.42, 0.25, -0.15);

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      bank.starUniforms.uTime.value = time;
      bank.starUniforms.uOverdrive.value = overdrive;
      for (let i = 0; i < fleet.data.length; i++) {
        const f = fleet.data[i];
        f.a += f.speed * dt * (1 + overdrive * 1.6);
        dummy.position.set(Math.cos(f.a) * f.r, f.y * 0.35, Math.sin(f.a) * f.r);
        dummy.rotation.set(Math.PI / 2, 0, -f.a);
        dummy.updateMatrix();
        fleet.inst.setMatrixAt(i, dummy.matrix);
      }
      fleet.inst.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 04 — GARGANTUA SINGULARITY (星环奇点黑洞引擎)
 */
export function buildGargantuaEngine(bank: CosmicMaterialBank): CosmicMegastructure {
  const group = new THREE.Group();
  const parts: CosmicPart[] = [];

  // Event Horizon Black Hole Core
  const bh = addPart(
    bank,
    parts,
    group,
    new THREE.SphereGeometry(1.18, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0x020305 }),
    false,
    new THREE.Vector3(),
    new THREE.Vector3(),
  );
  void bh;

  // Swirling Relativistic Accretion Disk
  const disk = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 4.8, 128, 6),
    new THREE.ShaderMaterial({
      uniforms: bank.diskUniforms,
      vertexShader: DISK_VERT,
      fragmentShader: DISK_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  disk.rotation.x = Math.PI * 0.43;
  group.add(disk);
  parts.push({ obj: disk, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3(0, -0.45, 0) });

  // Dual Tilted Dyson Containment Harvest Rings + 8 Magnetic Pylons
  const ring1 = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(2.55, 0.14, 14, 96),
    bank.hullMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0.85, 0),
    new THREE.Euler(0.38, 0.2, 0),
  );
  const ring2 = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(2.85, 0.08, 12, 96),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, -0.85, 0),
    new THREE.Euler(-0.48, 0.65, 0),
  );

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.24, 0.72, 0.28),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0),
      new THREE.Vector3(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0),
      new THREE.Euler(0, 0, a),
    );
  }

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      bank.diskUniforms.uTime.value = time;
      bank.diskUniforms.uOverdrive.value = overdrive;
      ring1.rotation.z += dt * (0.3 + overdrive * 0.8);
      ring2.rotation.x -= dt * (0.25 + overdrive * 0.6);
    },
  };
}

/**
 * 05 — INTERGALACTIC WORMHOLE GATE (跨星系曲率星门阵列)
 */
export function buildWormholeGate(bank: CosmicMaterialBank): CosmicMegastructure {
  const group = new THREE.Group();
  const parts: CosmicPart[] = [];

  // Triple Concentric Megastructure Portal Rings
  addPart(bank, parts, group, new THREE.TorusGeometry(2.85, 0.24, 18, 96), bank.hullMat, false, new THREE.Vector3(), new THREE.Vector3(0, 0, -0.5));
  const innerTrack = addPart(bank, parts, group, new THREE.TorusGeometry(2.35, 0.08, 14, 96), bank.steelMat, false, new THREE.Vector3(), new THREE.Vector3(0, 0, 0.55));
  addPart(bank, parts, group, new THREE.TorusGeometry(3.2, 0.045, 12, 96), bank.accentGlowMat, true, new THREE.Vector3(), new THREE.Vector3(0, 0, -0.9));

  // 12 Protruding Armored Chevron Monoliths
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.45, 0.56, 0.62),
      bank.hullMat,
      false,
      new THREE.Vector3(Math.cos(a) * 3.05, Math.sin(a) * 3.05, 0),
      new THREE.Vector3(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0),
      new THREE.Euler(0, 0, a),
    );
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.18, 0.16, 0.68),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * 2.88, Math.sin(a) * 2.88, 0),
      new THREE.Vector3(Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0),
      new THREE.Euler(0, 0, a),
    );
  }

  // Deep-Space Swirling Wormhole Vortex Shader Membrane
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(2.26, 72),
    new THREE.ShaderMaterial({
      uniforms: bank.wormholeUniforms,
      vertexShader: WORMHOLE_VERT,
      fragmentShader: WORMHOLE_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(portal);
  parts.push({ obj: portal, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3(0, 0, 0.9) });

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      bank.wormholeUniforms.uTime.value = time;
      bank.wormholeUniforms.uOverdrive.value = overdrive;
      innerTrack.rotation.z += dt * (0.45 + overdrive * 1.2);
    },
  };
}
