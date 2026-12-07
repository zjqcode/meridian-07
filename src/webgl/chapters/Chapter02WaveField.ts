import * as THREE from 'three';
import type { ArtStyleConfig } from '../../styles/themes';
import type { SpatialBeacon } from '../../types';

const WAVE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uGain;
  uniform vec4 uRipples[8]; // xy: local pos, z: startTime, w: amplitude

  varying float vElev;
  varying vec2 vLocalPos;
  varying float vDist;

  void main() {
    vec3 pos = position;
    vec2 p = pos.xy;

    // Base gravitational interferometry harmonics
    float w1 = sin(p.x * 0.85 + uTime * 1.15) * cos(p.y * 0.72 - uTime * 0.92);
    float w2 = sin(length(p - vec2(2.4, -1.8)) * 1.65 - uTime * 1.8) * 0.45;
    float w3 = cos(p.x * 1.9 - p.y * 1.5 + uTime * 0.85) * 0.22;
    float elev = (w1 * 0.34 + w2 + w3) * uGain;

    // Interactive probe ripples
    for (int i = 0; i < 8; i++) {
      vec4 rip = uRipples[i];
      if (rip.w > 0.001) {
        float age = max(0.0, uTime - rip.z);
        float d = length(p - rip.xy);
        float wavefront = age * 4.2;
        float envelope = exp(-abs(d - wavefront) * 0.95) * exp(-age * 0.65);
        elev += sin((d - wavefront) * 6.5) * envelope * rip.w * uGain;
      }
    }

    pos.z += elev;
    vElev = elev;
    vLocalPos = p;
    vDist = length(p);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const WAVE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform int uMode; // 0 = INTERFERE, 1 = TOPO, 2 = WIRE
  uniform vec3 uAccent;
  uniform vec3 uSecondary;
  uniform vec3 uInk;
  uniform vec3 uVoid;

  varying float vElev;
  varying vec2 vLocalPos;
  varying float vDist;

  void main() {
    // Crisp screen-space derivative topographic contour lines
    float contourStep = uMode == 1 ? 6.5 : 4.8;
    float f = vElev * contourStep;
    float fw = max(fwidth(f), 0.001);
    float contour = 1.0 - smoothstep(0.0, fw * 1.35, abs(fract(f - 0.5) - 0.5));

    // Precision Cartesian millimeter grid
    vec2 g = vLocalPos * 1.0;
    vec2 gFw = max(fwidth(g), 0.001);
    vec2 gridLines = 1.0 - smoothstep(vec2(0.0), gFw * 1.25, abs(fract(g - 0.5) - 0.5));
    float grid = max(gridLines.x, gridLines.y);

    float peak = smoothstep(0.28, 0.88, abs(vElev));
    float trough = smoothstep(0.15, 0.78, -vElev);
    vec3 basinBase = mix(uVoid, uInk, 0.035);
    vec3 col = basinBase;

    if (uMode == 0) {
      // INTERFERE: Dual-tone interference contours with crisp luminance-safe mixing
      col = mix(col, mix(uInk, uSecondary, 0.45), grid * 0.16);
      col = mix(col, mix(uInk, uSecondary, 0.65), contour * 0.58);
      col = mix(col, uSecondary, trough * 0.24);
      col = mix(col, uAccent, contour * peak * 0.92);
      col = mix(col, mix(uAccent, uInk, 0.35), pow(peak, 2.0) * 0.36);
    } else if (uMode == 1) {
      // TOPO: Stepped elevation bands shaded between deep base and dual-tone isolines
      float band = clamp(floor(vElev * 5.0) * 0.065 + 0.22, 0.0, 0.55);
      col = mix(basinBase, mix(uAccent, uSecondary, 0.5), band * 0.42);
      col = mix(col, mix(uInk, uSecondary, 0.35), contour * 0.68);
      col = mix(col, uAccent, smoothstep(0.45, 0.95, vElev) * 0.62);
    } else {
      // WIRE: Precision metrology scan grid
      col = mix(col, mix(uInk, uSecondary, 0.4), grid * 0.62);
      col = mix(col, uAccent, contour * (0.28 + peak * 0.68));
    }

    // Circular fade into dark void horizon
    float alpha = 1.0 - smoothstep(7.2, 11.8, vDist);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

export class Chapter02WaveField {
  public readonly group = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly uniforms: {
    uTime: { value: number };
    uGain: { value: number };
    uMode: { value: number };
    uRipples: { value: THREE.Vector4[] };
    uAccent: { value: THREE.Color };
    uSecondary: { value: THREE.Color };
    uInk: { value: THREE.Color };
    uVoid: { value: THREE.Color };
  };

  private readonly scanLaser: THREE.Mesh;
  private readonly overheadScanner: THREE.Mesh;
  private readonly pylonBeaconMat: THREE.MeshBasicMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly beaconMeshes: THREE.Mesh[] = [];
  private readonly beaconOffsets: [number, number][] = [
    [-2.8, 1.4],
    [1.6, -1.6],
    [3.1, 2.2],
  ];

  private rippleCursor = 0;
  private lastHoverTime = 0;
  private currentTime = 0;

  constructor() {
    this.group.position.set(0, -18.5, 0);

    const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));

    this.uniforms = {
      uTime: { value: 0 },
      uGain: { value: 1.0 },
      uMode: { value: 0 },
      uRipples: { value: ripples },
      uAccent: { value: new THREE.Color(0x2b8cff) },
      uSecondary: { value: new THREE.Color(0x5cf2ff) },
      uInk: { value: new THREE.Color(0xeef5ff) },
      uVoid: { value: new THREE.Color(0x040814) },
    };

    const basinGeo = new THREE.PlaneGeometry(24, 24, 160, 160);
    const basinMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: WAVE_VERTEX,
      fragmentShader: WAVE_FRAGMENT,
      transparent: true,
      depthWrite: true,
    });

    this.hitMesh = new THREE.Mesh(basinGeo, basinMat);
    this.hitMesh.rotation.x = -Math.PI / 2;
    this.group.add(this.hitMesh);

    // Sweeping vertical optical laser hairline
    this.scanLaser = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 0.035),
      new THREE.MeshBasicMaterial({
        color: 0x2b8cff,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scanLaser.position.set(0, 0.55, 0);
    this.group.add(this.scanLaser);

    // 3 Floating Telemetry Diamond Beacons
    const beaconGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xeef5ff,
      metalness: 0.85,
      roughness: 0.2,
      emissive: 0x5cf2ff,
      emissiveIntensity: 0.45,
    });

    for (const [bx, bz] of this.beaconOffsets) {
      const mesh = new THREE.Mesh(beaconGeo, this.beaconMat);
      mesh.position.set(bx, 0.6, bz);
      this.beaconMeshes.push(mesh);
      this.group.add(mesh);
    }

    // Hexagonal Orbital Perimeter Telemetry Pylons + Overhead Scanner Ring
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      metalness: 0.9,
      roughness: 0.32,
    });
    this.pylonBeaconMat = new THREE.MeshBasicMaterial({ color: 0x2b8cff });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 6.2;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 2.2, 6), pylonMat);
      pylon.position.set(px, 0.65, pz);
      this.group.add(pylon);

      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.pylonBeaconMat);
      cap.position.set(px, 1.9, pz);
      this.group.add(cap);
    }

    this.overheadScanner = new THREE.Mesh(
      new THREE.TorusGeometry(6.2, 0.032, 12, 6),
      this.pylonBeaconMat,
    );
    this.overheadScanner.rotation.x = Math.PI / 2;
    this.overheadScanner.position.y = 1.9;
    this.group.add(this.overheadScanner);
  }

  public setMode(mode: number): void {
    this.uniforms.uMode.value = mode;
  }

  public setGain(gain: number): void {
    this.uniforms.uGain.value = gain;
  }

  public setAccentHex(hex: number): void {
    this.uniforms.uAccent.value.setHex(hex);
    (this.scanLaser.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.uniforms.uAccent.value.setHex(cfg.accentHex);
    this.uniforms.uSecondary.value.setHex(cfg.secondaryHex);
    this.uniforms.uInk.value.setHex(cfg.inkHex);
    this.uniforms.uVoid.value.setHex(cfg.sceneBgHex);
    (this.scanLaser.material as THREE.MeshBasicMaterial).color.setHex(cfg.secondaryHex);
    this.pylonBeaconMat.color.setHex(cfg.accentHex);
    this.beaconMat.color.setHex(cfg.inkHex);
    this.beaconMat.emissive.setHex(cfg.secondaryHex);
  }

  public injectRipple(worldPoint: THREE.Vector3, amplitude: number, isHover = false): void {
    if (isHover && this.currentTime - this.lastHoverTime < 0.08) return;
    if (isHover) this.lastHoverTime = this.currentTime;

    const localX = worldPoint.x - this.group.position.x;
    // Plane was rotated -PI/2 around X, so world Z corresponds to -localY on PlaneGeometry
    const localY = -(worldPoint.z - this.group.position.z);

    this.uniforms.uRipples.value[this.rippleCursor].set(
      localX,
      localY,
      this.currentTime,
      amplitude,
    );
    this.rippleCursor = (this.rippleCursor + 1) % 8;
  }

  public dropCenterProbe(): void {
    const rx = (Math.random() - 0.5) * 3.5;
    const rz = (Math.random() - 0.5) * 3.5;
    this.injectRipple(new THREE.Vector3(rx, -18.5, rz), 0.95, false);
  }

  public getBeacons(isActiveChapter: boolean): SpatialBeacon[] {
    const labels = [
      { id: 'b0', label: 'NODE-A1', value: '14.2 nHz' },
      { id: 'b1', label: 'NODE-B4', value: 'PHASE LOCK' },
      { id: 'b2', label: 'NODE-C9', value: 'Δ0.004 λ' },
    ];
    return this.beaconMeshes.map((mesh, idx) => {
      const wp = new THREE.Vector3();
      mesh.getWorldPosition(wp);
      return {
        id: labels[idx].id,
        label: labels[idx].label,
        value: labels[idx].value,
        worldPos: [wp.x, wp.y + 0.25, wp.z],
        visible: isActiveChapter,
      };
    });
  }

  public update(time: number, dt: number): void {
    this.currentTime = time;
    this.uniforms.uTime.value = time;

    this.scanLaser.position.z = Math.sin(time * 0.42) * 6.5;
    this.overheadScanner.rotation.z += dt * 0.12;

    for (let i = 0; i < this.beaconMeshes.length; i++) {
      const m = this.beaconMeshes[i];
      const [bx, bz] = this.beaconOffsets[i];
      const waveY =
        Math.sin(bx * 0.85 + time * 1.15) *
        Math.cos(-bz * 0.72 - time * 0.92) *
        0.34 *
        this.uniforms.uGain.value;
      m.position.y = waveY + 0.65 + Math.sin(time * 2.1 + i) * 0.08;
      m.rotation.y += dt * 0.95;
    }
  }
}
