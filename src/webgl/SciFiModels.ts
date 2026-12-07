import * as THREE from 'three';
import type { ArtStyleConfig } from '../styles/themes';
import type { BrushedMetalMaps } from './ProceduralTextures';

export interface SciFiPart {
  obj: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface SciFiModelInstance {
  group: THREE.Group;
  parts: SciFiPart[];
  update: (time: number, dt: number) => void;
}

export interface SciFiMaterialBank {
  armorMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  accentGlowMat: THREE.MeshStandardMaterial;
  coreEnergyMat: THREE.MeshBasicMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  holoMainMat: THREE.MeshBasicMaterial;
  holoAccentMat: THREE.MeshBasicMaterial;
  portalUniforms: {
    uTime: { value: number };
    uAccent: { value: THREE.Color };
  };
  allTracked: { mesh: THREE.Mesh; pbr: THREE.Material; holo: THREE.Material }[];
}

const PORTAL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccent;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;

    float angle = atan(p.y, p.x);
    float ripple1 = sin(d * 18.0 - uTime * 3.6 + sin(angle * 4.0 + uTime));
    float ripple2 = cos(d * 10.0 + uTime * 2.2 - angle * 3.0);
    float energy = smoothstep(-0.3, 0.9, ripple1 * 0.6 + ripple2 * 0.4);
    float rim = pow(d, 2.4);

    vec3 col = mix(uAccent * 0.22, uAccent * 1.45, energy * 0.55 + rim * 0.65);
    float alpha = (0.35 + energy * 0.35 + rim * 0.3) * smoothstep(1.0, 0.88, d);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createSciFiMaterialBank(metalMaps: BrushedMetalMaps): SciFiMaterialBank {
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1b212b,
    metalness: 0.92,
    roughness: 0.3,
    roughnessMap: metalMaps.roughnessMap,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.012,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc5cedb,
    metalness: 0.95,
    roughness: 0.18,
    roughnessMap: metalMaps.roughnessMap,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1eff36,
    emissive: 0x1eff36,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const coreEnergyMat = new THREE.MeshBasicMaterial({
    color: 0x1eff36,
    transparent: true,
    opacity: 0.9,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ab0c7,
    metalness: 0.15,
    roughness: 0.08,
    transmission: 0.55,
    ior: 1.5,
    transparent: true,
    opacity: 0.85,
  });

  const holoMainMat = new THREE.MeshBasicMaterial({
    color: 0xf5f8f6,
    wireframe: true,
    transparent: true,
    opacity: 0.4,
  });

  const holoAccentMat = new THREE.MeshBasicMaterial({
    color: 0x1eff36,
    wireframe: true,
    transparent: true,
    opacity: 0.9,
  });

  return {
    armorMat,
    steelMat,
    accentGlowMat,
    coreEnergyMat,
    glassMat,
    holoMainMat,
    holoAccentMat,
    portalUniforms: {
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    },
    allTracked: [],
  };
}

export function applyStyleToSciFiBank(bank: SciFiMaterialBank, cfg: ArtStyleConfig): void {
  bank.accentGlowMat.color.setHex(cfg.accentHex);
  bank.accentGlowMat.emissive.setHex(cfg.accentHex);
  bank.accentGlowMat.emissiveIntensity = cfg.isLight ? 0.45 : 1.45;
  bank.coreEnergyMat.color.setHex(cfg.accentHex);
  bank.portalUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.holoAccentMat.color.setHex(cfg.accentHex);
  bank.holoMainMat.color.setHex(cfg.inkHex);
  bank.steelMat.color.setHex(cfg.isLight ? 0x5c6982 : 0xc5cedb);
  bank.armorMat.color.setHex(cfg.isLight ? 0x263042 : 0x1b212b);
}

export function setSciFiHoloMode(bank: SciFiMaterialBank, holo: boolean): void {
  for (const item of bank.allTracked) {
    item.mesh.material = holo ? item.holo : item.pbr;
  }
}

function addPart(
  bank: SciFiMaterialBank,
  parts: SciFiPart[],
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
  bank.allTracked.push({
    mesh,
    pbr: mat,
    holo: isAccentHolo ? bank.holoAccentMat : bank.holoMainMat,
  });
  return mesh;
}

/**
 * 01 — INTERCEPTOR MK-IX (星际曲率侦察战机)
 */
export function buildInterceptorModel(bank: SciFiMaterialBank): SciFiModelInstance {
  const group = new THREE.Group();
  const parts: SciFiPart[] = [];

  // Central stealth fuselage spine
  addPart(
    bank,
    parts,
    group,
    new THREE.BoxGeometry(0.46, 0.34, 2.35),
    bank.armorMat,
    false,
    new THREE.Vector3(0, 0, -0.05),
    new THREE.Vector3(0, 0, 0),
  );

  // Sculpted needle nosecone
  addPart(
    bank,
    parts,
    group,
    new THREE.ConeGeometry(0.28, 1.35, 6),
    bank.steelMat,
    false,
    new THREE.Vector3(0, -0.02, 1.65),
    new THREE.Vector3(0, 0, 0.95),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );

  // Angular armored cockpit canopy
  addPart(
    bank,
    parts,
    group,
    new THREE.BoxGeometry(0.32, 0.22, 0.92),
    bank.glassMat,
    true,
    new THREE.Vector3(0, 0.24, 0.42),
    new THREE.Vector3(0, 0.72, 0.2),
    new THREE.Euler(-0.18, 0, 0),
  );

  // Hidden internal Quantum Warp Core (revealed on Explode!)
  const warpCore = addPart(
    bank,
    parts,
    group,
    new THREE.OctahedronGeometry(0.24, 0),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, 0.04, -0.15),
    new THREE.Vector3(0, 0.45, 0),
  );

  // Dorsal spine armor cowl
  addPart(
    bank,
    parts,
    group,
    new THREE.BoxGeometry(0.36, 0.14, 1.15),
    bank.steelMat,
    false,
    new THREE.Vector3(0, 0.24, -0.45),
    new THREE.Vector3(0, 0.85, -0.15),
  );

  // Swept Dual-Layer Delta Wings + Glowing Wingtip Pods
  for (const s of [-1, 1]) {
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(1.48, 0.055, 0.78),
      bank.armorMat,
      false,
      new THREE.Vector3(s * 0.95, 0.04, -0.35),
      new THREE.Vector3(s * 0.95, 0.28, -0.15),
      new THREE.Euler(0, s * -0.44, s * -0.12),
    );
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(1.18, 0.04, 0.42),
      bank.steelMat,
      false,
      new THREE.Vector3(s * 0.82, -0.1, -0.42),
      new THREE.Vector3(s * 0.82, -0.45, -0.2),
      new THREE.Euler(0, s * -0.35, s * 0.22),
    );
    // Leading-edge laser wingtip rail
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.06, 0.08, 1.15),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(s * 1.58, -0.02, -0.55),
      new THREE.Vector3(s * 1.25, 0, -0.2),
    );
    // Vertical twin tail stabilizers
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.05, 0.62, 0.56),
      bank.armorMat,
      false,
      new THREE.Vector3(s * 0.44, 0.34, -0.96),
      new THREE.Vector3(s * 0.55, 0.65, -0.4),
      new THREE.Euler(-0.35, 0, s * 0.25),
    );
  }

  // Twin Recessed Ion Thruster Nacelles + Glowing Nozzles + Plumes
  const plumes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.18, 0.21, 1.12, 16),
      bank.steelMat,
      false,
      new THREE.Vector3(s * 0.36, -0.02, -0.92),
      new THREE.Vector3(s * 0.45, -0.15, -0.75),
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
    addPart(
      bank,
      parts,
      group,
      new THREE.TorusGeometry(0.17, 0.035, 12, 24),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(s * 0.36, -0.02, -1.48),
      new THREE.Vector3(s * 0.45, -0.15, -1.05),
    );
    const plume = addPart(
      bank,
      parts,
      group,
      new THREE.ConeGeometry(0.14, 0.72, 14),
      bank.coreEnergyMat,
      true,
      new THREE.Vector3(s * 0.36, -0.02, -1.84),
      new THREE.Vector3(s * 0.45, -0.15, -1.25),
      new THREE.Euler(-Math.PI / 2, 0, 0),
    );
    plumes.push(plume);
  }

  group.rotation.y = 0.45;
  group.rotation.x = 0.14;

  return {
    group,
    parts,
    update: (time, dt) => {
      warpCore.rotation.y += dt * 1.8;
      const pulse = 0.85 + Math.sin(time * 12) * 0.18;
      plumes.forEach((p) => p.scale.set(1, pulse, 1));
    },
  };
}

/**
 * 02 — QUANTUM CITADEL CORE (量子主机巨塔)
 */
export function buildQuantumTowerModel(bank: SciFiMaterialBank): SciFiModelInstance {
  const group = new THREE.Group();
  const parts: SciFiPart[] = [];

  // 5-tier stepped brutalist mainframe chassis
  for (let tier = 0; tier < 5; tier++) {
    const w = 1.25 - tier * 0.14;
    const y = (tier - 2) * 0.52;
    addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(w * 0.88, w, 0.24, 8),
      tier % 2 === 0 ? bank.armorMat : bank.steelMat,
      false,
      new THREE.Vector3(0, y, 0),
      new THREE.Vector3(0, (tier - 2) * 0.35, 0),
    );
  }

  // 32 Radial Titanium Heatsink Louver Fins (8 per tier across 4 tiers)
  for (let t = 0; t < 4; t++) {
    const y = (t - 1.5) * 0.52;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.2;
      addPart(
        bank,
        parts,
        group,
        new THREE.BoxGeometry(0.1, 0.32, 0.38),
        bank.steelMat,
        false,
        new THREE.Vector3(Math.cos(a) * 1.05, y, Math.sin(a) * 1.05),
        new THREE.Vector3(Math.cos(a) * 0.72, (t - 1.5) * 0.22, Math.sin(a) * 0.72),
        new THREE.Euler(0, -a, 0),
      );
    }
  }

  // 4 Vertical Armored Buttress Pillars + Glowing Data Conduits
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.16, 2.75, 0.22),
      bank.armorMat,
      false,
      new THREE.Vector3(Math.cos(a) * 1.28, 0, Math.sin(a) * 1.28),
      new THREE.Vector3(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85),
      new THREE.Euler(0, -a, 0),
    );
    addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.032, 0.032, 2.65, 8),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15),
      new THREE.Vector3(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7),
    );
  }

  // Central Levitating Faceted Crystal Processor
  const crystal = addPart(
    bank,
    parts,
    group,
    new THREE.OctahedronGeometry(0.48, 0),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
  );

  return {
    group,
    parts,
    update: (time, dt) => {
      crystal.rotation.y += dt * 1.6;
      crystal.rotation.z = Math.sin(time * 2.0) * 0.2;
    },
  };
}

/**
 * 03 — WARP TURBINE ENGINE (曲率涡轮推进器)
 */
export function buildWarpTurbineModel(bank: SciFiMaterialBank): SciFiModelInstance {
  const group = new THREE.Group();
  const parts: SciFiPart[] = [];

  // Heavy cylindrical intake cowling + segmented outer ribs
  addPart(
    bank,
    parts,
    group,
    new THREE.CylinderGeometry(1.12, 1.0, 2.1, 32, 1, true),
    bank.armorMat,
    false,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -0.35),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );

  for (let r = 0; r < 4; r++) {
    const z = (r - 1.5) * 0.56;
    addPart(
      bank,
      parts,
      group,
      new THREE.TorusGeometry(1.14 - r * 0.03, 0.065, 14, 48),
      r === 3 ? bank.accentGlowMat : bank.steelMat,
      r === 3,
      new THREE.Vector3(0, 0, z),
      new THREE.Vector3(0, 0, (r - 1.5) * 0.55),
    );
  }

  // Spinning 18-blade compressor stator rotor
  const rotorGroup = new THREE.Group();
  group.add(rotorGroup);
  parts.push({ obj: rotorGroup, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3(0, 0, 0.9) });

  addPart(
    bank,
    parts,
    rotorGroup,
    new THREE.CylinderGeometry(0.32, 0.42, 0.55, 16),
    bank.steelMat,
    false,
    new THREE.Vector3(0, 0, 0.25),
    new THREE.Vector3(0, 0, 0),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );
  for (let b = 0; b < 18; b++) {
    const a = (b / 18) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.24), bank.steelMat);
    blade.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.25);
    blade.rotation.z = a;
    blade.rotation.x = 0.55;
    rotorGroup.add(blade);
    bank.allTracked.push({ mesh: blade, pbr: bank.steelMat, holo: bank.holoMainMat });
  }

  // Glowing Plasma Ignition Chamber Core
  addPart(
    bank,
    parts,
    group,
    new THREE.SphereGeometry(0.48, 24, 24),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, 0, -0.3),
    new THREE.Vector3(0, 0, 0),
  );

  // 6 External Cryo-Coolant Conduits
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.05, 0.05, 1.95, 10),
      i % 2 === 0 ? bank.accentGlowMat : bank.steelMat,
      i % 2 === 0,
      new THREE.Vector3(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0),
      new THREE.Vector3(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0),
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
  }

  group.rotation.y = 0.55;

  return {
    group,
    parts,
    update: (_time, dt) => {
      rotorGroup.rotation.z += dt * 3.8;
    },
  };
}

/**
 * 04 — CHEVRON STARGATE MK-IV (高维星门环阵)
 */
export function buildStargateModel(bank: SciFiMaterialBank): SciFiModelInstance {
  const group = new THREE.Group();
  const parts: SciFiPart[] = [];

  // Primary armored gate ring
  addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(1.45, 0.16, 20, 96),
    bank.armorMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0, -0.3),
  );

  // Concentric inner rotating encoder track
  const encoderRing = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(1.22, 0.055, 12, 84),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0, 0.45),
  );

  // 12 Protruding Chevron Lock Blocks with glowing accent glyphs
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.28, 0.32, 0.36),
      bank.steelMat,
      false,
      new THREE.Vector3(Math.cos(a) * 1.54, Math.sin(a) * 1.54, 0),
      new THREE.Vector3(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0),
      new THREE.Euler(0, 0, a),
    );
    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.14, 0.12, 0.39),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0),
      new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0),
      new THREE.Euler(0, 0, a),
    );
  }

  // Shimmering GLSL Event Horizon Portal Membrane
  const portalMat = new THREE.ShaderMaterial({
    uniforms: bank.portalUniforms,
    vertexShader: PORTAL_VERTEX,
    fragmentShader: PORTAL_FRAGMENT,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(1.18, 64), portalMat);
  group.add(portal);
  parts.push({ obj: portal, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3(0, 0, 0.75) });

  return {
    group,
    parts,
    update: (time, dt) => {
      bank.portalUniforms.uTime.value = time;
      encoderRing.rotation.z += dt * 0.45;
    },
  };
}

/**
 * 05 — DYSON AEGIS CORE (戴森装甲奇点核)
 */
export function buildDysonAegisModel(bank: SciFiMaterialBank): SciFiModelInstance {
  const group = new THREE.Group();
  const parts: SciFiPart[] = [];

  // Glowing singularity core
  addPart(
    bank,
    parts,
    group,
    new THREE.SphereGeometry(0.56, 32, 32),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(),
    new THREE.Vector3(),
  );

  // 16 Interlocking Orbital Shield Plates around core
  for (let i = 0; i < 16; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 16);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    const plate = addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.46, 0.36, 0.08),
      i % 4 === 0 ? bank.steelMat : bank.armorMat,
      false,
      dir.clone().multiplyScalar(0.92),
      dir.clone().multiplyScalar(0.68),
    );
    plate.lookAt(dir.clone().multiplyScalar(3));
  }

  // Dual Equatorial Stabilizer Rings
  const ringA = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(1.38, 0.04, 14, 72),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0.55, 0),
    new THREE.Euler(0.6, 0.3, 0),
  );
  const ringB = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(1.52, 0.028, 12, 72),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(),
    new THREE.Vector3(0, -0.55, 0),
    new THREE.Euler(-0.5, 0.8, 0),
  );

  return {
    group,
    parts,
    update: (_time, dt) => {
      ringA.rotation.z += dt * 0.65;
      ringB.rotation.x -= dt * 0.45;
    },
  };
}
