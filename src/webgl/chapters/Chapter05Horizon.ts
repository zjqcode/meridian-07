import * as THREE from 'three';
import type { ArtStyleConfig } from '../../styles/themes';
import type { BrushedMetalMaps } from '../ProceduralTextures';

const CORONA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uAccent;
  uniform vec3 uSilver;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);

    float halo = exp(-abs(d - 0.56) * 14.0);
    float outerGlow = exp(-max(d - 0.56, 0.0) * 4.5) * step(0.54, d);
    float angle = atan(p.y, p.x);
    float ripple = 0.85 + 0.15 * sin(angle * 8.0 + uTime * 1.4);

    vec3 col = mix(uSilver, uAccent, 0.35 + uPulse * 0.6) * (halo * 0.75 + outerGlow * 0.35) * ripple;
    float alpha = clamp((halo + outerGlow * 0.6) * (0.65 + uPulse * 0.5), 0.0, 1.0);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CORE_FLASH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORE_FLASH_FRAGMENT = /* glsl */ `
  uniform float uEnergy;
  uniform vec3 uAccent;
  varying vec2 vUv;

  void main() {
    if (uEnergy < 0.01) discard;
    float d = length(vUv * 2.0 - 1.0);
    float core = exp(-d * 4.8);
    vec3 col = mix(uAccent, vec3(1.0, 0.98, 0.94), core * 0.7) * 1.45;
    float alpha = core * pow(uEnergy, 1.1) * 0.92;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vBeamDist;

  void main() {
    vBeamDist = position.y;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uEnergy;
  uniform vec3 uAccent;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vBeamDist;

  void main() {
    if (uEnergy < 0.01) discard;

    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFade = pow(abs(dot(N, V)), 2.3);

    float originFade = smoothstep(0.0, 1.8, vBeamDist);
    float farFade = 1.0 - smoothstep(28.0, 52.0, vBeamDist);
    float wave = 0.74 + 0.26 * sin(vBeamDist * 1.8 - uTime * 20.0);

    vec3 col = mix(uAccent, vec3(1.0, 0.97, 0.92), edgeFade * 0.6) * 1.45;
    float alpha = edgeFade * originFade * farFade * wave * pow(uEnergy, 1.15) * 0.95;

    gl_FragColor = vec4(col, alpha);
  }
`;

export class Chapter05Horizon {
  public readonly group = new THREE.Group();
  private readonly apertureGroup = new THREE.Group();
  private readonly blades: THREE.Mesh[] = [];
  private readonly outerRing: THREE.Mesh;
  private readonly bezel: THREE.Mesh;
  private readonly beam: THREE.Mesh;
  private readonly focusingRings: THREE.Mesh[] = [];
  private readonly focusMat: THREE.MeshBasicMaterial;

  private readonly coronaUniforms: {
    uTime: { value: number };
    uPulse: { value: number };
    uAccent: { value: THREE.Color };
    uSilver: { value: THREE.Color };
  };
  private readonly coreFlashUniforms: {
    uEnergy: { value: number };
    uAccent: { value: THREE.Color };
  };
  private readonly beamUniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uAccent: { value: THREE.Color };
  };

  private transmitEnergy = 0;
  private irisOpen = 0;

  constructor(metalMaps: BrushedMetalMaps, vernierTex: THREE.CanvasTexture) {
    this.group.position.set(0, 0, 0);

    this.apertureGroup.position.set(0, -0.35, 0);
    this.apertureGroup.rotation.x = -0.82;
    this.apertureGroup.scale.setScalar(0.84);
    this.group.add(this.apertureGroup);

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x202630,
      metalness: 0.92,
      roughness: 0.32,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.012,
    });

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x161a22,
      metalness: 0.95,
      roughness: 0.28,
      roughnessMap: metalMaps.roughnessMap,
    });

    this.outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.14, 24, 140), titaniumMat);
    this.apertureGroup.add(this.outerRing);

    this.bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 0.34, 128, 1, true),
      new THREE.MeshBasicMaterial({
        map: vernierTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    this.bezel.rotation.x = Math.PI / 2;
    this.apertureGroup.add(this.bezel);

    const bladeGeo = new THREE.BoxGeometry(1.55, 0.56, 0.045);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(Math.cos(a) * 2.25, Math.sin(a) * 2.25, (i % 2) * 0.05 - 0.025);
      blade.rotation.z = a + 0.52;
      blade.userData = { baseAngle: a };
      this.blades.push(blade);
      this.apertureGroup.add(blade);
    }

    this.coronaUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
      uSilver: { value: new THREE.Color(0xdbe4f0) },
    };
    const corona = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 11.6),
      new THREE.ShaderMaterial({
        uniforms: this.coronaUniforms,
        vertexShader: CORONA_VERTEX,
        fragmentShader: CORONA_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    corona.position.z = -0.25;
    this.apertureGroup.add(corona);

    this.coreFlashUniforms = {
      uEnergy: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    };
    const coreFlash = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.ShaderMaterial({
        uniforms: this.coreFlashUniforms,
        vertexShader: CORE_FLASH_VERTEX,
        fragmentShader: CORE_FLASH_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    coreFlash.position.z = 0.02;
    this.apertureGroup.add(coreFlash);

    this.beamUniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uAccent: { value: new THREE.Color(0x1eff36) },
    };
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.58, 52, 32, 1, true);
    beamGeo.translate(0, 26, 0);
    this.beam = new THREE.Mesh(
      beamGeo,
      new THREE.ShaderMaterial({
        uniforms: this.beamUniforms,
        vertexShader: BEAM_VERTEX,
        fragmentShader: BEAM_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.beam.rotation.x = Math.PI / 2;
    this.apertureGroup.add(this.beam);

    // 24 Segmented Armored Turret Housing Blocks + 3 Coaxial Magnetic Focusing Rings
    const turretBlockGeo = new THREE.BoxGeometry(0.44, 0.32, 0.48);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const blk = new THREE.Mesh(turretBlockGeo, titaniumMat);
      blk.position.set(Math.cos(a) * 3.85, Math.sin(a) * 3.85, -0.05);
      blk.rotation.z = a;
      this.apertureGroup.add(blk);
    }

    this.focusMat = new THREE.MeshBasicMaterial({
      color: 0x1eff36,
      transparent: true,
      opacity: 0.48,
    });
    const focusDistances = [1.8, 3.6, 5.4];
    for (let i = 0; i < focusDistances.length; i++) {
      const fr = new THREE.Mesh(
        new THREE.TorusGeometry(1.15 - i * 0.18, 0.032, 12, 64),
        this.focusMat,
      );
      fr.position.z = focusDistances[i];
      this.focusingRings.push(fr);
      this.apertureGroup.add(fr);
    }
  }

  public triggerTransmit(): void {
    this.transmitEnergy = 1.0;
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.coronaUniforms.uAccent.value.setHex(cfg.accentHex);
    this.coronaUniforms.uSilver.value.setHex(cfg.inkHex);
    this.coreFlashUniforms.uAccent.value.setHex(cfg.accentHex);
    this.beamUniforms.uAccent.value.setHex(cfg.accentHex);
    this.focusMat.color.setHex(cfg.accentHex);
  }

  public update(time: number, dt: number): void {
    this.coronaUniforms.uTime.value = time;
    this.beamUniforms.uTime.value = time;

    if (this.transmitEnergy > 0) {
      this.transmitEnergy = Math.max(0, this.transmitEnergy - dt * 0.42);
    }

    this.irisOpen = THREE.MathUtils.lerp(
      this.irisOpen,
      this.transmitEnergy > 0.15 ? 1 : 0,
      1 - Math.exp(-dt * 6.0),
    );
    this.coronaUniforms.uPulse.value = this.transmitEnergy;
    this.coreFlashUniforms.uEnergy.value = this.transmitEnergy;
    this.beamUniforms.uEnergy.value = this.transmitEnergy;

    for (let i = 0; i < this.blades.length; i++) {
      const blade = this.blades[i];
      const a = blade.userData.baseAngle as number;
      const radial = 2.25 + this.irisOpen * 0.58;
      blade.position.x = Math.cos(a) * radial;
      blade.position.y = Math.sin(a) * radial;
      blade.rotation.z = a + 0.52 - this.irisOpen * 0.42;
    }

    this.bezel.rotation.y += dt * 0.08;
    this.outerRing.rotation.z -= dt * 0.04;

    const beamWidth = 0.45 + this.transmitEnergy * 0.85;
    this.beam.scale.set(beamWidth, 1, beamWidth);

    for (let i = 0; i < this.focusingRings.length; i++) {
      const fr = this.focusingRings[i];
      const wave = 1.0 + this.transmitEnergy * (0.25 + i * 0.1) + Math.sin(time * 3 + i) * 0.03;
      fr.scale.setScalar(wave);
    }
  }
}
