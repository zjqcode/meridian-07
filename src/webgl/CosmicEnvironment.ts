import * as THREE from 'three';
import type { ArtStyleConfig } from '../styles/themes';

const NEBULA_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBg;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;
  uniform float uIsLight;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec3(1.7, 9.2, 4.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uIsLight > 0.5) {
      float grad = smoothstep(-0.6, 0.8, vDir.y);
      vec3 paper = mix(uBg * 0.94, uBg, grad);
      gl_FragColor = vec4(paper, 1.0);
      return;
    }

    vec3 d = normalize(vDir);
    // Tilted galactic dust plane
    float band = exp(-abs(d.y * 0.82 - d.x * 0.42 + d.z * 0.15) * 4.2);
    float n1 = fbm(d * 3.4 + vec3(uTime * 0.008, 0.0, 0.0));
    float n2 = fbm(d * 7.2 - vec3(0.0, uTime * 0.005, 0.0));
    float dust = smoothstep(0.32, 0.82, n1 * 0.65 + n2 * 0.35);

    vec3 deepSlate = vec3(0.025, 0.042, 0.075);
    vec3 dualTone = mix(uAccent, uSecondary, n2);
    vec3 ionized = mix(deepSlate, dualTone * 0.48, 0.46);

    vec3 col = uBg;
    col += deepSlate * (band * 0.72 + dust * 0.35);
    col += ionized * (band * dust * 0.72);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.62 + 0.38 * sin(uTime * (1.2 + aSeed * 2.8) + aSeed * 42.0);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((aSize * uPixelRatio * 140.0) / max(-mvPos.z, 10.0), 1.0, 5.2);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform float uIsLight;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    if (uIsLight > 0.5) discard;
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.05, d) * vTwinkle;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Reusable deep-space cosmic skybox dome + 6,500 multi-temperature twinkling stars.
 */
export class CosmicEnvironment {
  public readonly group = new THREE.Group();
  private readonly skyUniforms: {
    uTime: { value: number };
    uBg: { value: THREE.Color };
    uAccent: { value: THREE.Color };
    uSecondary: { value: THREE.Color };
    uIsLight: { value: number };
  };
  private readonly starUniforms: {
    uTime: { value: number };
    uPixelRatio: { value: number };
    uIsLight: { value: number };
  };
  private readonly stars: THREE.Points;

  constructor(pixelRatio: number, radius = 155) {
    this.skyUniforms = {
      uTime: { value: 0 },
      uBg: { value: new THREE.Color(0x040814) },
      uAccent: { value: new THREE.Color(0x2b8cff) },
      uSecondary: { value: new THREE.Color(0x5cf2ff) },
      uIsLight: { value: 0 },
    };

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: NEBULA_VERTEX,
        fragmentShader: NEBULA_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.group.add(skyDome);

    // 6,500 Multi-Temperature Twinkling Stars
    const count = 6500;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color(0xdbe8ff), // hot O/B blue-white
      new THREE.Color(0xf5f8f6), // stark white
      new THREE.Color(0xfff1d6), // pale warm G-star
      new THREE.Color(0x9fc2ff), // cold sapphire
    ];

    for (let i = 0; i < count; i++) {
      const r = radius * (0.35 + Math.random() * 0.58);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      sizes[i] = 0.65 + Math.pow(Math.random(), 2.4) * 2.6;
      seeds[i] = Math.random();

      const col = palette[i % palette.length];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uIsLight: { value: 0 },
    };

    this.stars = new THREE.Points(
      starGeo,
      new THREE.ShaderMaterial({
        uniforms: this.starUniforms,
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.group.add(this.stars);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.skyUniforms.uBg.value.setHex(cfg.sceneBgHex);
    this.skyUniforms.uAccent.value.setHex(cfg.accentHex);
    this.skyUniforms.uSecondary.value.setHex(cfg.secondaryHex);
    this.skyUniforms.uIsLight.value = cfg.isLight ? 1 : 0;
    this.starUniforms.uIsLight.value = cfg.isLight ? 1 : 0;
  }

  public update(time: number): void {
    this.skyUniforms.uTime.value = time;
    this.starUniforms.uTime.value = time;
    this.stars.rotation.y = time * 0.004;
  }
}
