import * as THREE from 'three';
import type { ArtStyleConfig } from '../styles/themes';
import { createMegastructureTextures, type MegastructureMaps } from './MegastructureTextures';

export interface SculptedPart {
  obj: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface SculptedModelInstance {
  group: THREE.Group;
  parts: SculptedPart[];
  triggerShield?: () => void;
  triggerIgnite?: () => void;
  update: (time: number, dt: number, overdrive: number) => void;
}

export interface SculptedMaterialBank {
  hullMaps: MegastructureMaps;
  hullMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  accentGlowMat: THREE.MeshStandardMaterial;
  tetherMat: THREE.MeshBasicMaterial;
  holoMainMat: THREE.MeshBasicMaterial;
  holoAccentMat: THREE.MeshBasicMaterial;
  plumeUniforms: {
    uTime: { value: number };
    uOverdrive: { value: number };
    uAccent: { value: THREE.Color };
  };
  shieldUniforms: {
    uTime: { value: number };
    uPulse: { value: number };
    uAccent: { value: THREE.Color };
  };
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
  tracked: { mesh: THREE.Mesh; pbr: THREE.Material; holo: THREE.Material }[];
}

const PLUME_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLUME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOverdrive;
  uniform vec3 uAccent;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edge = pow(abs(dot(N, V)), 1.5);

    // Mach shock diamonds along exhaust length (vUv.y: 0=tip -> 1=nozzle)
    float axial = vUv.y;
    float mach = pow(0.5 + 0.5 * cos(axial * 26.0 + uTime * 28.0), 3.0);
    float fade = smoothstep(0.0, 0.85, axial) * edge;

    vec3 col = mix(uAccent, vec3(1.0, 0.98, 0.94), mach * 0.72 + axial * 0.25);
    col *= (1.25 + uOverdrive * 1.45);
    float alpha = clamp(fade * (0.65 + mach * 0.55) * (0.85 + uOverdrive * 0.5), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SHIELD_VERT = /* glsl */ `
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

const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uAccent;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocal;

  void main() {
    if (uPulse < 0.01) discard;
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    // Hexagonal/geodesic interference grid across shield shell
    float gridA = abs(sin(vLocal.x * 9.0 + vLocal.z * 5.0));
    float gridB = abs(sin(vLocal.y * 11.0 - vLocal.z * 6.0));
    float hex = smoothstep(0.86, 0.98, max(gridA, gridB));
    float ripple = 0.65 + 0.35 * sin(vLocal.z * 5.0 - uTime * 14.0);

    vec3 col = mix(uAccent, vec3(1.0), hex * 0.55) * (fresnel * 1.3 + hex * 0.7) * ripple;
    float alpha = clamp((fresnel * 0.75 + hex * 0.45) * uPulse, 0.0, 0.95);
    gl_FragColor = vec4(col, alpha);
  }
`;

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

    float gran = sin(vLocal.x * 5.5 + uTime * 1.9)
               * cos(vLocal.y * 5.8 - uTime * 1.5)
               * sin(vLocal.z * 5.2 + uTime * 2.2);
    float cell = smoothstep(-0.3, 0.8, gran);

    vec3 hotCore = mix(uAccent, vec3(1.0, 0.95, 0.84), 0.48 + cell * 0.42);
    vec3 corona = uAccent * rim * (1.7 + uOverdrive * 1.5);
    gl_FragColor = vec4(hotCore * (1.05 + uOverdrive * 0.75) + corona, 1.0);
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
    float vortex = sin(18.0 / (d + 0.14) - uTime * (4.8 + uOverdrive * 7.0) + a * 4.0);
    float rings = cos(d * 26.0 - uTime * 5.5);
    float energy = smoothstep(-0.2, 0.9, vortex * 0.6 + rings * 0.4);
    float abyss = smoothstep(0.05, 0.42, d);

    vec3 col = mix(vec3(0.01, 0.015, 0.02), mix(uAccent * 1.35, uInk, 0.35), energy * abyss);
    col += uAccent * pow(d, 2.8) * (1.25 + uOverdrive * 1.2);
    float alpha = smoothstep(1.0, 0.88, d) * (0.42 + 0.58 * abyss);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createSculptedMaterialBank(): SculptedMaterialBank {
  const hullMaps = createMegastructureTextures();
  hullMaps.albedoMap.repeat.set(2, 2);
  hullMaps.emissiveMap.repeat.set(2, 2);
  hullMaps.roughnessMap.repeat.set(2, 2);
  hullMaps.bumpMap.repeat.set(2, 2);

  const hullMat = new THREE.MeshStandardMaterial({
    map: hullMaps.albedoMap,
    emissiveMap: hullMaps.emissiveMap,
    emissive: new THREE.Color(0x1eff36),
    emissiveIntensity: 1.0,
    roughnessMap: hullMaps.roughnessMap,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.028,
    metalness: 0.88,
    roughness: 0.32,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    metalness: 0.92,
    roughness: 0.28,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d2e0,
    metalness: 0.95,
    roughness: 0.16,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1eff36,
    emissive: 0x1eff36,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });

  const tetherMat = new THREE.MeshBasicMaterial({
    color: 0x1eff36,
    transparent: true,
    opacity: 0.72,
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
    tetherMat,
    holoMainMat,
    holoAccentMat,
    plumeUniforms: {
      uTime: { value: 0 },
      uOverdrive: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    },
    shieldUniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    },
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
    tracked: [],
  };
}

export function applyStyleToSculptedBank(bank: SculptedMaterialBank, cfg: ArtStyleConfig): void {
  bank.hullMat.emissive.setHex(cfg.accentHex);
  bank.hullMat.emissiveIntensity = cfg.isLight ? 0.35 : 1.05;
  bank.accentGlowMat.color.setHex(cfg.accentHex);
  bank.accentGlowMat.emissive.setHex(cfg.accentHex);
  bank.accentGlowMat.emissiveIntensity = cfg.isLight ? 0.5 : 1.5;
  bank.tetherMat.color.setHex(cfg.accentHex);
  bank.holoAccentMat.color.setHex(cfg.accentHex);
  bank.holoMainMat.color.setHex(cfg.inkHex);
  bank.steelMat.color.setHex(cfg.isLight ? 0x5c6982 : 0xc8d2e0);
  bank.armorMat.color.setHex(cfg.isLight ? 0x263144 : 0x161c24);

  bank.plumeUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.shieldUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.starUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.wormholeUniforms.uAccent.value.setHex(cfg.accentHex);
  bank.wormholeUniforms.uInk.value.setHex(cfg.inkHex);
}

export function setSculptedHoloMode(bank: SculptedMaterialBank, holo: boolean): void {
  for (const item of bank.tracked) {
    item.mesh.material = holo ? item.holo : item.pbr;
  }
}

function addPart(
  bank: SculptedMaterialBank,
  parts: SculptedPart[],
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

/**
 * 01 — ARK-09 LEVIATHAN (分体式悬浮曲率方舟母舰)
 * Sculpted swept ExtrudeGeometry stealth hull + 4 detached anti-gravity wing blades +
 * Alcubierre spinning warp ring + LatheGeometry engine bells + GLSL Mach-diamond plumes + Hex Shield!
 */
export function buildLeviathanArk(bank: SculptedMaterialBank): SculptedModelInstance {
  const group = new THREE.Group();
  const parts: SculptedPart[] = [];
  const dummy = new THREE.Object3D();

  // 1. Sculpted Aerodynamic Arrowhead Stealth Fuselage (ExtrudeGeometry with multi-segment bevels)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 3.6);
  hullShape.lineTo(0.85, 0.7);
  hullShape.lineTo(1.15, -1.6);
  hullShape.lineTo(0.65, -2.55);
  hullShape.lineTo(-0.65, -2.55);
  hullShape.lineTo(-1.15, -1.6);
  hullShape.lineTo(-0.85, 0.7);
  hullShape.closePath();

  const mainHullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.11,
    bevelSegments: 4,
  });
  mainHullGeo.center();
  addPart(
    bank,
    parts,
    group,
    mainHullGeo,
    bank.hullMat,
    false,
    new THREE.Vector3(0, 0.06, 0.25),
    new THREE.Vector3(0, 0.65, 0),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );

  // Ventral Armored Keel Shell
  const keelGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  keelGeo.center();
  keelGeo.scale(0.82, 0.85, 1.0);
  addPart(
    bank,
    parts,
    group,
    keelGeo,
    bank.armorMat,
    false,
    new THREE.Vector3(0, -0.34, 0.15),
    new THREE.Vector3(0, -0.85, 0),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );

  // Sculpted Angular Command Bridge Crest + Optical Visor
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, 0);
  crestShape.lineTo(1.5, 0);
  crestShape.lineTo(1.1, 0.62);
  crestShape.lineTo(0.25, 0.68);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  crestGeo.center();
  addPart(
    bank,
    parts,
    group,
    crestGeo,
    bank.steelMat,
    false,
    new THREE.Vector3(0, 0.56, -0.85),
    new THREE.Vector3(0, 1.25, -0.2),
    new THREE.Euler(0, Math.PI / 2, 0),
  );
  addPart(
    bank,
    parts,
    group,
    new THREE.BoxGeometry(0.42, 0.07, 0.55),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, 0.66, -0.55),
    new THREE.Vector3(0, 1.35, -0.1),
  );

  // Exposed Antimatter Warp Core inside split-hull waist (glows brightly on Explode!)
  const reactorCore = addPart(
    bank,
    parts,
    group,
    new THREE.OctahedronGeometry(0.36, 1),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(0, -0.1, -0.1),
    new THREE.Vector3(0, 0, 0),
  );

  // 2. 4 Detached Floating Anti-Gravity Wing Blades + Magnetic Plasma Tethers!
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.5);
  wingShape.lineTo(1.95, -0.75);
  wingShape.lineTo(1.75, -1.65);
  wingShape.lineTo(0.25, -0.95);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });

  const floatingWings: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  for (const s of [-1, 1]) {
    for (const tier of [-1, 1]) {
      const baseY = tier * 0.42;
      const wMesh = addPart(
        bank,
        parts,
        group,
        wingGeo,
        tier > 0 ? bank.hullMat : bank.steelMat,
        false,
        new THREE.Vector3(s * 1.55, baseY, -0.4),
        new THREE.Vector3(s * 1.45, tier * 0.65, -0.15),
        new THREE.Euler(Math.PI / 2, s > 0 ? 0 : Math.PI, s * tier * 0.24),
      );
      floatingWings.push({ mesh: wMesh, baseY, phase: s + tier });

      // Glowing magnetic plasma tether bridging the air gap between hull & floating wing
      addPart(
        bank,
        parts,
        group,
        new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8),
        bank.tetherMat,
        true,
        new THREE.Vector3(s * 1.25, baseY * 0.65, -0.65),
        new THREE.Vector3(s * 0.75, tier * 0.35, -0.1),
        new THREE.Euler(0, 0, Math.PI / 2 - s * tier * 0.35),
      );
    }
  }

  // 3. Spinning Midship Alcubierre Warp-Drive Ring + 16 Magnetic Containment Coils
  const warpRingGroup = new THREE.Group();
  warpRingGroup.position.set(0, 0, -0.75);
  group.add(warpRingGroup);
  parts.push({ obj: warpRingGroup, restPos: warpRingGroup.position.clone(), explodeOffset: new THREE.Vector3(0, 0, -0.45) });

  const warpTorus = addPart(
    bank,
    parts,
    warpRingGroup,
    new THREE.TorusGeometry(2.15, 0.075, 16, 96),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(),
  );
  addPart(
    bank,
    parts,
    warpRingGroup,
    new THREE.TorusGeometry(2.04, 0.026, 10, 96),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(),
    new THREE.Vector3(),
  );
  void warpTorus;

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.22), bank.armorMat);
    coil.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
    coil.rotation.z = a;
    warpRingGroup.add(coil);
    bank.tracked.push({ mesh: coil, pbr: bank.armorMat, holo: bank.holoMainMat });
  }

  // 4. 4 Lathe-Turned Parabolic Antimatter Engine Bells + GLSL Mach-Diamond Plumes
  const bellPts = [
    new THREE.Vector2(0.06, 0.45),
    new THREE.Vector2(0.18, 0.35),
    new THREE.Vector2(0.24, 0.12),
    new THREE.Vector2(0.32, -0.22),
    new THREE.Vector2(0.26, -0.22),
    new THREE.Vector2(0.16, 0.12),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 24);
  const plumeGeo = new THREE.ConeGeometry(0.26, 1.85, 24, 1, true);
  const plumeMat = new THREE.ShaderMaterial({
    uniforms: bank.plumeUniforms,
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const enginePos: [number, number][] = [
    [-0.58, 0.18],
    [0.58, 0.18],
    [-0.58, -0.28],
    [0.58, -0.28],
  ];
  const plumes: THREE.Mesh[] = [];
  for (const [ex, ey] of enginePos) {
    addPart(
      bank,
      parts,
      group,
      bellGeo,
      bank.steelMat,
      false,
      new THREE.Vector3(ex, ey, -2.55),
      new THREE.Vector3(ex * 0.45, ey * 0.45, -1.1),
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.position.set(ex, ey, -3.65);
    plume.rotation.x = -Math.PI / 2;
    group.add(plume);
    parts.push({ obj: plume, restPos: plume.position.clone(), explodeOffset: new THREE.Vector3(ex * 0.45, ey * 0.45, -1.35) });
    plumes.push(plume);
  }

  // 5. Interactive Hexagonal Fresnel Energy Shield Dome
  const shieldMat = new THREE.ShaderMaterial({
    uniforms: bank.shieldUniforms,
    vertexShader: SHIELD_VERT,
    fragmentShader: SHIELD_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(3.45, 36, 24), shieldMat);
  shieldMesh.scale.set(0.88, 0.56, 1.38);
  group.add(shieldMesh);

  // 6. 32 Orbiting Escort Drone Specks
  const fleetInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.036, 0.16, 4),
    bank.tetherMat,
    32,
  );
  const fleetData = Array.from({ length: 32 }, (_, i) => ({
    a: (i / 32) * Math.PI * 2,
    speed: (0.28 + Math.random() * 0.34) * (i % 2 === 0 ? 1 : -1),
    r: 2.6 + Math.random() * 1.4,
    y: (Math.random() - 0.5) * 1.6,
  }));
  group.add(fleetInst);

  let shieldEnergy = 0;

  return {
    group,
    parts,
    triggerShield: () => {
      shieldEnergy = 1.2;
    },
    update: (time, dt, overdrive) => {
      bank.plumeUniforms.uTime.value = time;
      bank.plumeUniforms.uOverdrive.value = overdrive;
      bank.shieldUniforms.uTime.value = time;

      shieldEnergy = Math.max(0, shieldEnergy - dt * 0.85);
      bank.shieldUniforms.uPulse.value = Math.min(1, shieldEnergy + overdrive * 0.75);

      reactorCore.rotation.y += dt * 2.2;
      warpRingGroup.rotation.z += dt * (0.65 + overdrive * 2.8);

      for (const fw of floatingWings) {
        fw.mesh.position.y = fw.baseY + Math.sin(time * 2.1 + fw.phase) * 0.055;
      }

      const exhaustStretch = 1.0 + overdrive * 1.2;
      for (const p of plumes) {
        p.scale.set(1, exhaustStretch, 1);
      }

      for (let i = 0; i < fleetData.length; i++) {
        const f = fleetData[i];
        f.a += f.speed * dt * (1 + overdrive * 2.0);
        dummy.position.set(Math.cos(f.a) * f.r, f.y, Math.sin(f.a) * (f.r * 1.3));
        dummy.rotation.set(Math.PI / 2, 0, -f.a);
        dummy.updateMatrix();
        fleetInst.setMatrixAt(i, dummy.matrix);
      }
      fleetInst.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 02 — HELIOS DYSON MEGA-ARRAY (日冕弧光戴森恒星穹顶)
 * Boiling GLSL star core + 6 arched solar prominence plasma loops + 48 beveled collector mirror plates!
 */
export function buildHeliosDyson(bank: SculptedMaterialBank): SculptedModelInstance {
  const group = new THREE.Group();
  const parts: SculptedPart[] = [];
  const dummy = new THREE.Object3D();

  const star = new THREE.Mesh(
    new THREE.SphereGeometry(1.22, 48, 48),
    new THREE.ShaderMaterial({
      uniforms: bank.starUniforms,
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
    }),
  );
  group.add(star);
  parts.push({ obj: star, restPos: new THREE.Vector3(), explodeOffset: new THREE.Vector3() });

  // 6 Arched Solar Coronal Prominence Loops erupting from Star Surface
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(ang) * 1.15, -0.35, Math.sin(ang) * 1.15);
    const pMid = new THREE.Vector3(Math.cos(ang + 0.2) * 1.85, 0.25, Math.sin(ang + 0.2) * 1.85);
    const p1 = new THREE.Vector3(Math.cos(ang + 0.45) * 1.15, 0.45, Math.sin(ang + 0.45) * 1.15);
    const curve = new THREE.CatmullRomCurve3([p0, pMid, p1]);
    addPart(
      bank,
      parts,
      group,
      new THREE.TubeGeometry(curve, 24, 0.045, 8, false),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(),
      new THREE.Vector3(),
    );
  }

  // 48 Beveled Interlocking Geodesic Collector Megapanels (front window open to star)
  for (let i = 0; i < 48; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 48);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    if (dir.z > 0.68 && Math.abs(dir.y) < 0.55) continue;

    const panel = addPart(
      bank,
      parts,
      group,
      new THREE.CylinderGeometry(0.38, 0.44, 0.08, 6),
      i % 4 === 0 ? bank.steelMat : bank.hullMat,
      false,
      dir.clone().multiplyScalar(2.05),
      dir.clone().multiplyScalar(1.25),
    );
    panel.lookAt(dir.clone().multiplyScalar(5));
    panel.rotateX(Math.PI / 2);
  }

  // Twin Axial Polar Collector Spires + Dual Gimbal Rings
  for (const s of [-1, 1]) {
    addPart(
      bank,
      parts,
      group,
      new THREE.ConeGeometry(0.28, 1.55, 8),
      bank.hullMat,
      false,
      new THREE.Vector3(0, s * 2.95, 0),
      new THREE.Vector3(0, s * 1.15, 0),
      new THREE.Euler(s < 0 ? Math.PI : 0, 0, 0),
    );
  }

  const ringA = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(2.75, 0.065, 14, 96),
    bank.accentGlowMat,
    true,
    new THREE.Vector3(),
    new THREE.Vector3(0, 0.75, 0),
    new THREE.Euler(0.45, 0.25, 0),
  );
  const ringB = addPart(
    bank,
    parts,
    group,
    new THREE.TorusGeometry(3.05, 0.045, 14, 96),
    bank.steelMat,
    false,
    new THREE.Vector3(),
    new THREE.Vector3(0, -0.75, 0),
    new THREE.Euler(-0.55, 0.7, 0),
  );

  const fleetInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.14, 4), bank.tetherMat, 28);
  const fleetData = Array.from({ length: 28 }, (_, i) => ({
    a: (i / 28) * Math.PI * 2,
    speed: (0.3 + Math.random() * 0.35) * (i % 2 === 0 ? 1 : -1),
    r: 3.3 + Math.random() * 0.8,
    y: (Math.random() - 0.5) * 2.0,
  }));
  group.add(fleetInst);

  return {
    group,
    parts,
    update: (time, dt, overdrive) => {
      bank.starUniforms.uTime.value = time;
      bank.starUniforms.uOverdrive.value = overdrive;
      ringA.rotation.z += dt * (0.45 + overdrive * 1.1);
      ringB.rotation.x -= dt * (0.35 + overdrive * 0.85);

      for (let i = 0; i < fleetData.length; i++) {
        const f = fleetData[i];
        f.a += f.speed * dt * (1 + overdrive * 1.8);
        dummy.position.set(Math.cos(f.a) * f.r, f.y, Math.sin(f.a) * f.r);
        dummy.rotation.set(Math.PI / 2, 0, -f.a);
        dummy.updateMatrix();
        fleetInst.setMatrixAt(i, dummy.matrix);
      }
      fleetInst.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 03 — EINSTEIN-ROSEN STARGATE (十二爪高维曲率星门)
 * Articulated 12-chevron claws clamping inward on Ignition + swirling hyperspace portal vortex!
 */
export function buildQuantumStargate(bank: SculptedMaterialBank): SculptedModelInstance {
  const group = new THREE.Group();
  const parts: SculptedPart[] = [];

  addPart(bank, parts, group, new THREE.TorusGeometry(2.75, 0.22, 18, 96), bank.hullMat, false, new THREE.Vector3(), new THREE.Vector3(0, 0, -0.5));
  const encoder = addPart(bank, parts, group, new THREE.TorusGeometry(2.28, 0.08, 14, 96), bank.steelMat, false, new THREE.Vector3(), new THREE.Vector3(0, 0, 0.55));
  const outerRing = addPart(bank, parts, group, new THREE.TorusGeometry(3.18, 0.048, 12, 96), bank.accentGlowMat, true, new THREE.Vector3(), new THREE.Vector3(0, 0, -0.9));

  const claws: { obj: THREE.Object3D; a: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const claw = addPart(
      bank,
      parts,
      group,
      new THREE.ConeGeometry(0.28, 0.85, 4),
      bank.steelMat,
      false,
      new THREE.Vector3(Math.cos(a) * 2.95, Math.sin(a) * 2.95, 0),
      new THREE.Vector3(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0),
      new THREE.Euler(0, 0, a + Math.PI / 2),
    );
    claws.push({ obj: claw, a });

    addPart(
      bank,
      parts,
      group,
      new THREE.BoxGeometry(0.16, 0.16, 0.55),
      bank.accentGlowMat,
      true,
      new THREE.Vector3(Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0),
      new THREE.Vector3(Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0),
      new THREE.Euler(0, 0, a),
    );
  }

  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 72),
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

  let igniteEnergy = 0;

  return {
    group,
    parts,
    triggerIgnite: () => {
      igniteEnergy = 1.2;
    },
    update: (time, dt, overdrive) => {
      bank.wormholeUniforms.uTime.value = time;
      bank.wormholeUniforms.uOverdrive.value = Math.max(overdrive, igniteEnergy);

      igniteEnergy = Math.max(0, igniteEnergy - dt * 0.7);
      encoder.rotation.z += dt * (0.45 + overdrive * 1.6 + igniteEnergy * 1.5);
      outerRing.rotation.z -= dt * 0.25;

      const clampOffset = (igniteEnergy + overdrive * 0.5) * 0.35;
      for (const c of claws) {
        const r = 2.95 - clampOffset;
        c.obj.position.set(Math.cos(c.a) * r, Math.sin(c.a) * r, c.obj.position.z);
      }
    },
  };
}
