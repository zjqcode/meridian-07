import * as THREE from 'three';
import type { ArtStyleConfig } from '../../styles/themes';
import type { BrushedMetalMaps } from '../ProceduralTextures';

const CORE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  uniform float uPulse;
  uniform vec2 uPointer;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;

  // Compact 3D simplex-like harmonic noise
  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float fbm(vec3 p) {
    float v = 0.0;
    v += 0.55 * gyroid(p * 1.45 + vec3(uTime * 0.32));
    v += 0.30 * gyroid(p * 2.95 - vec3(uTime * 0.48));
    v += 0.15 * gyroid(p * 5.80 + vec3(uTime * 0.65));
    return v;
  }

  void main() {
    vec3 dir = normalize(position);
    float n = fbm(dir * 1.35);

    // Cursor directional proximity ripple
    vec3 cursorDir = normalize(vec3(uPointer.x * 1.2, uPointer.y * 1.2, 0.75));
    float cursorAlign = pow(max(dot(dir, cursorDir), 0.0), 4.0);

    float disp = n * (0.08 + uCharge * 0.07 + uPulse * 0.14)
               + cursorAlign * 0.11
               + sin(length(position) * 8.0 - uTime * 3.0) * uPulse * 0.06;

    vec3 displaced = position + normal * disp;
    vDisplacement = disp;

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CORE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  uniform float uPulse;
  uniform vec3 uAccentColor;
  uniform vec3 uIceColor;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    // Physical basalt-obsidian internal core with crisp specular facets
    vec3 keyLight = normalize(vec3(3.5, 4.5, 5.0));
    vec3 rimLight = normalize(vec3(-4.0, -2.0, -3.5));

    float diff = max(dot(N, keyLight), 0.0);
    vec3 H = normalize(keyLight + V);
    float spec = pow(max(dot(N, H), 0.0), 56.0);
    float rimDiff = max(dot(N, rimLight), 0.0);

    vec3 baseObsidian = vec3(0.04, 0.05, 0.07);
    vec3 coldRefract = uIceColor * (0.18 + 0.82 * fresnel);

    // Subtle prism split along edges (non-rainbow, pure glacial silver-blue)
    vec3 dispTint = vec3(
      fresnel * 0.88,
      fresnel * 0.94,
      fresnel * 1.06
    ) * uIceColor;

    // Harmonic vermilion excitation inside facets during charge / shockwave
    float crest = smoothstep(0.02, 0.14, vDisplacement);
    float heat = clamp(uCharge * 0.85 + uPulse * 1.25, 0.0, 1.5);
    vec3 accentGlow = uAccentColor * (crest * heat * 0.9 + fresnel * heat * 0.55);

    vec3 color = baseObsidian
               + uIceColor * diff * 0.22
               + uIceColor * rimDiff * 0.12
               + coldRefract * 0.45
               + dispTint * 0.35
               + vec3(1.0) * spec * 0.85
               + accentGlow;

    gl_FragColor = vec4(color, 1.0);
  }
`;

const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uActive;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    if (uActive < 0.01) discard;
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float radius = mix(0.18, 0.96, uProgress);
    float width = mix(0.06, 0.015, uProgress);
    float ring = smoothstep(width, 0.0, abs(d - radius));
    float fade = (1.0 - smoothstep(0.5, 1.0, uProgress)) * uActive;
    gl_FragColor = vec4(uColor * ring * 1.45, ring * fade);
  }
`;

export class Chapter01Core {
  public readonly group = new THREE.Group();
  private readonly anchor = new THREE.Group();

  private readonly outerRing = new THREE.Group();
  private readonly midRing = new THREE.Group();
  private readonly innerRing = new THREE.Group();
  private readonly innerLattice: THREE.LineSegments;
  private readonly radiatorFins: THREE.InstancedMesh;
  private readonly finDummy = new THREE.Object3D();
  private readonly clampGlowMat: THREE.MeshBasicMaterial;

  private readonly coreUniforms: {
    uTime: { value: number };
    uCharge: { value: number };
    uPulse: { value: number };
    uPointer: { value: THREE.Vector2 };
    uAccentColor: { value: THREE.Color };
    uIceColor: { value: THREE.Color };
  };

  private readonly waveUniforms: {
    uProgress: { value: number };
    uActive: { value: number };
    uColor: { value: THREE.Color };
  };

  private readonly motes: THREE.Points;
  private readonly domeCage: THREE.LineSegments;

  private isCharging = false;
  private charge = 0;
  private pulseEnergy = 0;
  private waveProgress = 0;
  private waveActive = 0;

  private onPulseFire?: (intensity: number) => void;

  constructor(
    metalMaps: BrushedMetalMaps,
    vernierTex: THREE.CanvasTexture,
    onPulseFire?: (intensity: number) => void,
  ) {
    this.onPulseFire = onPulseFire;
    this.group.position.set(0, 0, 0);
    this.anchor.position.set(window.innerWidth < 900 ? 0 : 1.05, 0, 0);
    this.group.add(this.anchor);

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      metalness: 0.92,
      roughness: 0.34,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.012,
    });

    const brightSteelMat = new THREE.MeshStandardMaterial({
      color: 0xa6b0bf,
      metalness: 0.95,
      roughness: 0.22,
      roughnessMap: metalMaps.roughnessMap,
    });

    const vermilionMat = new THREE.MeshBasicMaterial({
      color: 0xff4a1c,
    });

    // 1. Outer Precision Gimbal Ring + Engraved Vernier Sleeve
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.075, 24, 140), titaniumMat);
    const outerBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(3.24, 3.24, 0.26, 128, 1, true),
      new THREE.MeshBasicMaterial({
        map: vernierTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    outerBezel.rotation.x = Math.PI / 2;
    this.outerRing.add(outerTorus, outerBezel);

    // 24 Instanced Titanium Fastener Pins on Outer Ring
    const pinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.19, 8);
    const pins = new THREE.InstancedMesh(pinGeo, brightSteelMat, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.15, Math.sin(a) * 3.15, 0);
      dummy.rotation.set(0, 0, a + Math.PI / 2);
      dummy.updateMatrix();
      pins.setMatrixAt(i, dummy.matrix);
    }
    this.outerRing.add(pins);

    // 4 Cardinal Vermilion Alignment Notches + Vertical Docking Clamp Pylons
    this.clampGlowMat = new THREE.MeshBasicMaterial({ color: 0x1eff36 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const notch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.17), vermilionMat);
      notch.position.set(Math.cos(a) * 3.15, Math.sin(a) * 3.15, 0);
      notch.rotation.z = a;
      this.outerRing.add(notch);

      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.34), titaniumMat);
      clamp.position.set(Math.cos(a) * 3.55, Math.sin(a) * 3.55, 0);
      clamp.rotation.z = a + Math.PI / 2;
      this.outerRing.add(clamp);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.37), this.clampGlowMat);
      strip.position.copy(clamp.position);
      strip.rotation.copy(clamp.rotation);
      this.outerRing.add(strip);
    }

    // 24 Instanced Armored Titanium Radiator Fins fanning outward during charge
    this.radiatorFins = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.56, 0.24),
      brightSteelMat,
      24,
    );
    this.outerRing.add(this.radiatorFins);

    // Dual Polar Plasma Emitter Needles
    for (const dir of [-1, 1]) {
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1.35, 8), brightSteelMat);
      needle.position.set(0, dir * 2.15, 0);
      if (dir < 0) needle.rotation.x = Math.PI;
      this.anchor.add(needle);
    }
    this.anchor.add(this.outerRing);

    // 2. Middle Gimbal Ring
    const midTorus = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.052, 20, 120), titaniumMat);
    const midEdge = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.01, 12, 120), brightSteelMat);
    this.midRing.add(midTorus, midEdge);
    this.midRing.rotation.set(0.45, 0.35, 0);
    this.anchor.add(this.midRing);

    // 3. Inner Precision Bezel Ring
    const innerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.036, 16, 100), brightSteelMat);
    this.innerRing.add(innerTorus);
    this.innerRing.rotation.set(-0.6, 0.25, 0.4);
    this.anchor.add(this.innerRing);

    // 4. Custom GLSL Dichroic Cryo-Quartz Core
    this.coreUniforms = {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uPulse: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccentColor: { value: new THREE.Color(0xff4a1c) },
      uIceColor: { value: new THREE.Color(0xdbe4f0) },
    };

    const coreGeo = new THREE.IcosahedronGeometry(1.26, 6);
    const coreMat = new THREE.ShaderMaterial({
      uniforms: this.coreUniforms,
      vertexShader: CORE_VERTEX,
      fragmentShader: CORE_FRAGMENT,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.anchor.add(coreMesh);

    // Internal Geometric Wireframe Lattice
    const latticeGeo = new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.48, 1));
    this.innerLattice = new THREE.LineSegments(
      latticeGeo,
      new THREE.LineBasicMaterial({
        color: 0x9aa6b8,
        transparent: true,
        opacity: 0.22,
      }),
    );
    this.anchor.add(this.innerLattice);

    // 5. Harmonic Shockwave Ring Plane
    this.waveUniforms = {
      uProgress: { value: 0 },
      uActive: { value: 0 },
      uColor: { value: new THREE.Color(0xff4a1c) },
    };
    const wavePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 11.5),
      new THREE.ShaderMaterial({
        uniforms: this.waveUniforms,
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.anchor.add(wavePlane);

    // 6. Background Meridian Dome Architecture + Cryo Silica Motes
    const domeGeo = new THREE.WireframeGeometry(new THREE.SphereGeometry(16, 24, 14));
    this.domeCage = new THREE.LineSegments(
      domeGeo,
      new THREE.LineBasicMaterial({
        color: 0x4b5566,
        transparent: true,
        opacity: 0.1,
      }),
    );
    this.group.add(this.domeCage);

    const moteCount = 1500;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const r = 4.2 + Math.random() * 11.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      motePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      motePositions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      motePositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xc5cedb,
        size: 0.032,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.group.add(this.motes);
  }

  public setAccentHex(hex: number): void {
    this.coreUniforms.uAccentColor.value.setHex(hex);
    this.waveUniforms.uColor.value.setHex(hex);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.coreUniforms.uAccentColor.value.setHex(cfg.accentHex);
    this.coreUniforms.uIceColor.value.setHex(cfg.inkHex);
    this.waveUniforms.uColor.value.setHex(cfg.accentHex);
    this.clampGlowMat.color.setHex(cfg.accentHex);
    (this.innerLattice.material as THREE.LineBasicMaterial).color.setHex(
      cfg.isLight ? cfg.inkHex : 0x9aa6b8,
    );
    (this.motes.material as THREE.PointsMaterial).color.setHex(cfg.isLight ? cfg.accentHex : cfg.inkHex);
  }

  public resize(width: number): void {
    this.anchor.position.x = width < 900 ? 0 : 1.05;
  }

  public setCentered(centered: boolean): void {
    this.anchor.position.x = centered ? 0 : window.innerWidth < 900 ? 0 : 1.05;
  }

  public startCharge(): void {
    this.isCharging = true;
  }

  public releaseCharge(): void {
    if (!this.isCharging) return;
    this.isCharging = false;
    const power = Math.max(0.45, this.charge);
    this.firePulse(power);
  }

  public firePulse(intensity = 0.85): void {
    this.isCharging = false;
    this.charge = 0;
    this.pulseEnergy = Math.min(1.4, intensity);
    this.waveProgress = 0;
    this.waveActive = 1.0;
    this.onPulseFire?.(intensity);
  }

  public getChargeLevel(): number {
    return this.charge;
  }

  public update(time: number, dt: number, pointer: THREE.Vector2): void {
    if (this.isCharging) {
      this.charge = Math.min(1.0, this.charge + dt * 0.85);
      if (this.charge >= 0.995) {
        this.firePulse(1.15);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 1.6);
    }

    this.pulseEnergy = Math.max(0, this.pulseEnergy - dt * 1.15);

    if (this.waveActive > 0) {
      this.waveProgress += dt * 1.15;
      if (this.waveProgress >= 1.0) {
        this.waveActive = 0;
        this.waveProgress = 0;
      }
    }

    this.coreUniforms.uTime.value = time;
    this.coreUniforms.uCharge.value = this.charge;
    this.coreUniforms.uPulse.value = this.pulseEnergy;
    this.coreUniforms.uPointer.value.lerp(pointer, 0.12);

    this.waveUniforms.uProgress.value = this.waveProgress;
    this.waveUniforms.uActive.value = this.waveActive;

    // Torque gimbal rings toward pointer + charge tightening
    const spinBoost = 1 + this.charge * 3.4 + this.pulseEnergy * 2.2;
    this.outerRing.rotation.z += dt * 0.08 * spinBoost;
    this.outerRing.rotation.x = THREE.MathUtils.lerp(this.outerRing.rotation.x, pointer.y * 0.28, 0.06);
    this.outerRing.rotation.y = THREE.MathUtils.lerp(this.outerRing.rotation.y, pointer.x * 0.34, 0.06);

    this.midRing.rotation.y += dt * 0.24 * spinBoost;
    this.midRing.rotation.x += dt * 0.14 * spinBoost;

    this.innerRing.rotation.z -= dt * 0.38 * spinBoost;
    this.innerRing.rotation.x -= dt * 0.19 * spinBoost;

    const ringTighten = 1.0 - this.charge * 0.08 + this.pulseEnergy * 0.05;
    this.midRing.scale.setScalar(ringTighten);
    this.innerRing.scale.setScalar(1.0 - this.charge * 0.11 + this.pulseEnergy * 0.07);

    // Fan open 24 outer titanium radiator fins with charge/pulse
    const finSpread = 3.45 + this.charge * 0.35 + this.pulseEnergy * 0.25;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      this.finDummy.position.set(Math.cos(a) * finSpread, Math.sin(a) * finSpread, 0);
      this.finDummy.rotation.set(0, 0, a + Math.PI / 2 + this.charge * 0.35);
      this.finDummy.updateMatrix();
      this.radiatorFins.setMatrixAt(i, this.finDummy.matrix);
    }
    this.radiatorFins.instanceMatrix.needsUpdate = true;

    this.innerLattice.rotation.y -= dt * 0.22;
    this.innerLattice.rotation.x += dt * 0.12;
    this.motes.rotation.y = time * 0.018;
    this.domeCage.rotation.y = -time * 0.012;
  }
}
