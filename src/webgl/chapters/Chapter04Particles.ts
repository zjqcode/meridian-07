import * as THREE from 'three';
import type { ArtStyleConfig } from '../../styles/themes';

const PARTICLE_COUNT = 28000;

const PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aPos0;
  attribute vec3 aPos1;
  attribute vec3 aPos2;
  attribute vec3 aPos3;
  attribute vec3 aRandom; // x: seed, y: sizeScale, z: stagger

  uniform float uTime;
  uniform float uFrom;
  uniform float uTo;
  uniform float uMorph;
  uniform vec3 uCursorLocal;
  uniform float uCursorActive;
  uniform float uPolarity; // +1 repel, -1 attract
  uniform float uPixelRatio;

  varying float vSpeed;
  varying float vSeed;

  vec3 getShapePos(float idx) {
    if (idx < 0.5) return aPos0;
    if (idx < 1.5) return aPos1;
    if (idx < 2.5) return aPos2;
    return aPos3;
  }

  void main() {
    vec3 fromPos = getShapePos(uFrom);
    vec3 toPos = getShapePos(uTo);

    // Staggered GPU morph curve with mid-flight curl expansion
    float localT = clamp((uMorph - aRandom.z * 0.28) / 0.72, 0.0, 1.0);
    float easeT = smoothstep(0.0, 1.0, localT);
    vec3 pos = mix(fromPos, toPos, easeT);

    float arc = sin(easeT * 3.14159265);
    pos += normalize(pos + vec3(0.001)) * arc * (0.4 + aRandom.x * 0.9);

    // Subtle organic orbital breathing
    float drift = sin(uTime * 0.85 + aRandom.x * 6.2831) * 0.045;
    pos += normalOrOrigin(pos) * drift;

    // Interactive cursor magnetic repulsion / attraction + vortex swirl
    float speed = arc * 0.65;
    if (uCursorActive > 0.01) {
      vec3 diff = pos - uCursorLocal;
      float d = length(diff);
      float influence = exp(-d * 0.68) * uCursorActive;
      vec3 dir = d > 0.001 ? diff / d : vec3(0.0, 1.0, 0.0);
      vec3 tangent = normalize(cross(dir, vec3(0.0, 0.0, 1.0)) + vec3(0.0001));

      pos += dir * influence * 1.45 * uPolarity;
      pos += tangent * influence * 0.78;
      speed += influence * 1.35;
    }

    vSpeed = clamp(speed, 0.0, 1.0);
    vSeed = aRandom.x;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((13.0 * aRandom.y * uPixelRatio) / max(-mvPos.z, 1.2), 1.4, 7.5);
  }
`;

// Helper injected cleanly into vertex shader
const VERTEX_SRC = PARTICLE_VERTEX.replace(
  'void main() {',
  /* glsl */ `
  vec3 normalOrOrigin(vec3 p) {
    float l = length(p);
    return l > 0.001 ? p / l : vec3(0.0, 1.0, 0.0);
  }
  void main() {`,
);

const PARTICLE_FRAGMENT = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;
  varying float vSpeed;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float alpha = smoothstep(0.5, 0.08, d);
    vec3 col = mix(uBaseColor * (0.72 + vSeed * 0.35), uAccentColor * 1.3, smoothstep(0.18, 0.85, vSpeed));

    gl_FragColor = vec4(col, alpha * 0.88);
  }
`;

export class Chapter04Particles {
  public readonly group = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly colliderCore = new THREE.Group();
  private readonly colliderGlowMat: THREE.MeshBasicMaterial;
  private readonly uniforms: {
    uTime: { value: number };
    uFrom: { value: number };
    uTo: { value: number };
    uMorph: { value: number };
    uCursorLocal: { value: THREE.Vector3 };
    uCursorActive: { value: number };
    uPolarity: { value: number };
    uPixelRatio: { value: number };
    uBaseColor: { value: THREE.Color };
    uAccentColor: { value: THREE.Color };
  };

  private currentShape = 0;
  private targetShape = 0;
  private morphProgress = 1;
  private polarity = 1; // +1 repel, -1 attract

  constructor(pixelRatio: number) {
    this.group.position.set(window.innerWidth < 900 ? 0 : 0.45, -54.0, 0);

    const pos0 = new Float32Array(PARTICLE_COUNT * 3); // Orbital Double-Shell
    const pos1 = new Float32Array(PARTICLE_COUNT * 3); // Toroidal Flux Coil
    const pos2 = new Float32Array(PARTICLE_COUNT * 3); // 3D Crystal Lattice
    const pos3 = new Float32Array(PARTICLE_COUNT * 3); // Logarithmic Spiral
    const randoms = new Float32Array(PARTICLE_COUNT * 3);

    const side = Math.cbrt(PARTICLE_COUNT);
    const gridN = Math.round(side);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      randoms[i3] = Math.random();
      randoms[i3 + 1] = 0.65 + Math.random() * 0.85;
      randoms[i3 + 2] = Math.random();

      // Formation 0: Dual Orbital Sphere + Equatorial Ring
      if (i < PARTICLE_COUNT * 0.72) {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const r = i % 3 === 0 ? 2.15 : 2.95 + (Math.random() - 0.5) * 0.14;
        pos0[i3] = r * Math.sin(phi) * Math.cos(theta);
        pos0[i3 + 1] = r * Math.cos(phi);
        pos0[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = 3.45 + (Math.random() - 0.5) * 0.55;
        pos0[i3] = Math.cos(a) * r;
        pos0[i3 + 1] = (Math.random() - 0.5) * 0.18;
        pos0[i3 + 2] = Math.sin(a) * r;
      }

      // Formation 1: Toroidal Flux Coil
      const uT = (i / PARTICLE_COUNT) * Math.PI * 2 * 18;
      const vT = ((i * 1.6180339) % 1) * Math.PI * 2;
      const R = 2.45;
      const rT = 0.92 + (Math.random() - 0.5) * 0.22;
      pos1[i3] = (R + rT * Math.cos(vT)) * Math.cos(uT);
      pos1[i3 + 1] = rT * Math.sin(vT);
      pos1[i3 + 2] = (R + rT * Math.cos(vT)) * Math.sin(uT);

      // Formation 2: 3D Cubic Crystal Lattice
      const gx = (i % gridN) / (gridN - 1) - 0.5;
      const gy = (Math.floor(i / gridN) % gridN) / (gridN - 1) - 0.5;
      const gz = (Math.floor(i / (gridN * gridN)) % gridN) / (gridN - 1) - 0.5;
      pos2[i3] = gx * 4.4 + (Math.random() - 0.5) * 0.04;
      pos2[i3 + 1] = gy * 4.4 + (Math.random() - 0.5) * 0.04;
      pos2[i3 + 2] = gz * 4.4 + (Math.random() - 0.5) * 0.04;

      // Formation 3: Logarithmic Spiral Galaxy
      const arm = i % 3;
      const rad = Math.pow(Math.random(), 0.7) * 4.3;
      const spin = rad * 1.45 + (arm * Math.PI * 2) / 3;
      const scatter = (Math.random() - 0.5) * (0.28 + rad * 0.08);
      pos3[i3] = Math.cos(spin) * rad + scatter;
      pos3[i3 + 1] = (Math.random() - 0.5) * (0.55 - rad * 0.07);
      pos3[i3 + 2] = Math.sin(spin) * rad + scatter;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
    geo.setAttribute('aPos0', new THREE.BufferAttribute(pos0, 3));
    geo.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
    geo.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
    geo.setAttribute('aPos3', new THREE.BufferAttribute(pos3, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3));

    this.uniforms = {
      uTime: { value: 0 },
      uFrom: { value: 0 },
      uTo: { value: 0 },
      uMorph: { value: 1 },
      uCursorLocal: { value: new THREE.Vector3() },
      uCursorActive: { value: 0 },
      uPolarity: { value: 1 },
      uPixelRatio: { value: pixelRatio },
      uBaseColor: { value: new THREE.Color(0xdce3ee) },
      uAccentColor: { value: new THREE.Color(0xff4a1c) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX_SRC,
      fragmentShader: PARTICLE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(geo, mat);
    this.group.add(this.points);

    // Central Magnetic Containment Spire & Dual Equatorial Collider Rings
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x1b212b,
      metalness: 0.92,
      roughness: 0.28,
    });
    this.colliderGlowMat = new THREE.MeshBasicMaterial({
      color: 0x1eff36,
      transparent: true,
      opacity: 0.72,
    });
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 3.6, 8), spireMat);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.028, 12, 72), this.colliderGlowMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.02, 12, 72), spireMat);
    ringA.rotation.x = Math.PI / 2;
    ringB.rotation.set(0.45, 0.3, 0);
    this.colliderCore.add(spire, ringA, ringB);
    this.group.add(this.colliderCore);
  }

  public setFormation(index: number): void {
    const next = THREE.MathUtils.clamp(index, 0, 3);
    if (next === this.targetShape) return;
    this.currentShape = this.targetShape;
    this.targetShape = next;
    this.uniforms.uFrom.value = this.currentShape;
    this.uniforms.uTo.value = this.targetShape;
    this.morphProgress = 0;
  }

  public togglePolarity(): number {
    this.polarity = -this.polarity;
    this.uniforms.uPolarity.value = this.polarity;
    return this.polarity;
  }

  public setCursorWorld(worldPos: THREE.Vector3 | null, amplified: boolean): void {
    if (!worldPos) {
      this.uniforms.uCursorActive.value = THREE.MathUtils.lerp(
        this.uniforms.uCursorActive.value,
        0,
        0.1,
      );
      return;
    }
    const local = this.points.worldToLocal(worldPos.clone());
    this.uniforms.uCursorLocal.value.lerp(local, 0.25);
    const targetStrength = amplified ? 1.55 : 0.92;
    this.uniforms.uCursorActive.value = THREE.MathUtils.lerp(
      this.uniforms.uCursorActive.value,
      targetStrength,
      0.18,
    );
  }

  public setAccentHex(hex: number): void {
    this.uniforms.uAccentColor.value.setHex(hex);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.uniforms.uAccentColor.value.setHex(cfg.accentHex);
    this.uniforms.uBaseColor.value.setHex(cfg.inkHex);
    this.colliderGlowMat.color.setHex(cfg.accentHex);
    const mat = this.points.material as THREE.ShaderMaterial;
    mat.blending = cfg.isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    mat.needsUpdate = true;
  }

  public setPixelRatio(pr: number): void {
    this.uniforms.uPixelRatio.value = pr;
  }

  public resize(width: number): void {
    this.group.position.x = width < 900 ? 0 : 0.45;
  }

  public setLabOrigin(): void {
    this.group.position.set(0, 0, 0);
  }

  public update(time: number, dt: number): void {
    this.uniforms.uTime.value = time;

    if (this.morphProgress < 1) {
      this.morphProgress = Math.min(1, this.morphProgress + dt * 0.72);
      this.uniforms.uMorph.value = this.morphProgress;
    }

    this.points.rotation.y += dt * 0.085;
    this.points.rotation.x = 0.34 + Math.sin(time * 0.22) * 0.1;
    this.colliderCore.rotation.y -= dt * 0.45;
  }
}
