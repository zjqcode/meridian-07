import * as THREE from 'three';
import type { ArtStyleConfig } from '../styles/themes';

const BLACKHOLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Render on far clip plane (z = 0.9999) so foreground 3D starships occlude cleanly
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const BLACKHOLE_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uYaw;
  uniform float uPitch;
  uniform float uCamDist;
  uniform vec2 uScreenOffset;
  uniform float uMass;
  uniform float uSpin;
  uniform float uJet;
  uniform float uSurge;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;
  uniform vec3 uHot;
  uniform vec3 uBg;
  uniform float uIsLight;

  varying vec2 vUv;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.08 + vec2(3.1, 5.7);
      a *= 0.5;
    }
    return v;
  }

  vec3 sampleCosmos(vec3 dir) {
    if (uIsLight > 0.5) {
      float g = smoothstep(-0.6, 0.8, dir.y);
      return mix(uBg * 0.94, uBg, g);
    }

    vec3 d = normalize(dir);
    // Subtle galactic dust band
    float band = exp(-abs(d.y * 0.84 - d.x * 0.42) * 4.5);
    float dust = fbm2(vec2(atan(d.z, d.x) * 2.2, d.y * 4.0) + vec2(uTime * 0.01, 0.0));
    vec3 col = uBg + vec3(0.02, 0.036, 0.065) * (band * 0.75 + dust * 0.35);
    col += mix(uAccent, uSecondary, dust) * (band * dust * 0.22);

    // Gravitationally bent background stars (naturally stretch into Einstein rings near horizon!)
    vec3 grid = floor(d * 145.0);
    float rnd = hash31(grid);
    if (rnd > 0.986) {
      vec3 cellCenter = normalize(grid + 0.5);
      float dist = length(d - cellCenter) * 145.0;
      float star = smoothstep(0.42, 0.0, dist);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + rnd * 90.0);
      vec3 starCol = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.93, 0.82), fract(rnd * 37.0));
      col += starCol * star * twinkle * 1.4;
    }
    return col;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 uv = (vUv - 0.5 - uScreenOffset) * vec2(aspect, 1.0) * 2.0;

    // Camera orbit around black hole origin
    float cy = cos(uYaw);
    float sy = sin(uYaw);
    float cp = cos(uPitch);
    float sp = sin(uPitch);

    vec3 ro = vec3(sy * cp, sp, cy * cp) * uCamDist;
    vec3 forward = normalize(-ro);
    vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, forward);

    vec3 rd = normalize(forward * 1.48 + right * uv.x + up * uv.y);

    float rs = 1.08 * uMass;
    vec3 p = ro;
    vec3 accum = vec3(0.0);
    float minR = 999.0;
    bool captured = false;

    // 52 adaptive geodesic raymarching steps
    for (int i = 0; i < 52; i++) {
      float r = length(p);
      minR = min(minR, r);

      if (r < rs) {
        captured = true;
        break;
      }
      if (r > 26.0 && dot(p, rd) > 0.0) {
        break;
      }

      float stepLen = clamp(0.11 * r, 0.075, 0.68);
      // Gravitational light deflection bends rays around the photon sphere
      float r2 = max(r * r, 0.25);
      vec3 grav = -1.65 * rs * rs * p / (r2 * r2);
      rd = normalize(rd + grav * stepLen);
      p += rd * stepLen;

      // Volumetric Swirling Accretion Disk (equatorial plane y ≈ 0)
      float diskMin = rs * 1.48;
      float diskMax = rs * 6.4;
      float diskH = 0.22 * uMass;
      if (abs(p.y) < diskH && r > diskMin && r < diskMax) {
        float tR = (r - diskMin) / (diskMax - diskMin);
        float angle = atan(p.z, p.x);
        float kepler = (uTime * uSpin * 2.6) / (0.42 + tR);
        float swirl = fbm2(vec2(r * 1.7, angle * 2.5 - kepler * 0.45));
        float spiral = sin(angle * 3.0 - r * 2.8 + kepler * 0.65) * 0.5 + 0.5;

        float vertical = exp(-abs(p.y) * (13.0 / max(uMass, 0.5)));
        float radial = smoothstep(0.0, 0.09, tR) * (1.0 - smoothstep(0.32, 1.0, tR));
        float density = vertical * radial * (0.35 + swirl * 0.72 + spiral * 0.28);

        // Relativistic Doppler Beaming (approaching left side brighter)
        vec3 tang = normalize(vec3(-p.z, 0.0, p.x));
        float doppler = clamp(1.0 + dot(tang, rd) * 0.55, 0.45, 1.75);
        float innerHot = exp(-tR * 4.0);

        vec3 outerEdge = mix(uAccent, uSecondary, smoothstep(0.18, 0.85, tR));
        vec3 diskCol = mix(outerEdge, uHot, innerHot * 0.78 + swirl * 0.22);
        accum += diskCol * density * doppler * stepLen * (1.45 + uSurge * 1.25);
      }

      // Twin Relativistic Quasar Polar Plasma Jets along +-Y
      if (uJet > 0.01) {
        float ay = abs(p.y);
        if (ay > rs * 0.9 && ay < 12.0) {
          float axialDist = length(p.xz);
          float coneR = 0.22 + ay * 0.075;
          if (axialDist < coneR * 2.2) {
            float core = exp(-pow(axialDist / coneR, 2.0) * 1.8);
            float streak = 0.65 + 0.35 * sin(ay * 4.5 - uTime * 18.0);
            float jFade = smoothstep(rs * 0.9, rs * 2.2, ay) * (1.0 - smoothstep(6.0, 12.0, ay));
            vec3 jetCol = mix(uAccent, uHot, core * 0.65);
            accum += jetCol * core * streak * jFade * uJet * stepLen * 1.15;
          }
        }
      }
    }

    // Razor-sharp glowing Photon Sphere Ring strictly OUTSIDE the pitch-black Event Horizon shadow
    float photonDist = max(minR - rs * 1.02, 0.0);
    float photonRing = captured ? 0.0 : exp(-photonDist * 13.5) * (1.05 + uSurge * 0.95);
    vec3 photonCol = mix(uSecondary, uHot, 0.58) * photonRing;

    vec3 bg = captured ? vec3(0.002, 0.003, 0.005) : sampleCosmos(rd);

    vec3 finalCol;
    if (uIsLight > 0.5) {
      // Crisp Daylight Architectural Blueprint Mode:
      // Deep ink-black singularity + cobalt gravitational flux curves on drafting paper
      float inkMask = clamp(length(accum) * 0.85 + photonRing * 0.9, 0.0, 1.0);
      vec3 fluxTint = mix(bg, uAccent, inkMask * 0.92);
      finalCol = captured ? mix(vec3(0.04, 0.05, 0.09), uAccent, clamp(length(accum) * 0.5, 0.0, 0.45)) : fluxTint;
      if (!captured) finalCol = mix(finalCol, uAccent, photonRing * 0.8);
    } else {
      finalCol = bg + accum + photonCol;
    }

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export class RaymarchedBlackHole {
  public readonly mesh: THREE.Mesh;
  public readonly uniforms: {
    uResolution: { value: THREE.Vector2 };
    uTime: { value: number };
    uYaw: { value: number };
    uPitch: { value: number };
    uCamDist: { value: number };
    uScreenOffset: { value: THREE.Vector2 };
    uMass: { value: number };
    uSpin: { value: number };
    uJet: { value: number };
    uSurge: { value: number };
    uAccent: { value: THREE.Color };
    uSecondary: { value: THREE.Color };
    uHot: { value: THREE.Color };
    uBg: { value: THREE.Color };
    uIsLight: { value: number };
  };

  constructor(width: number, height: number, screenOffset = new THREE.Vector2(0, 0)) {
    this.uniforms = {
      uResolution: { value: new THREE.Vector2(width, height) },
      uTime: { value: 0 },
      uYaw: { value: 0.25 },
      uPitch: { value: 0.24 },
      uCamDist: { value: 12.2 },
      uScreenOffset: { value: screenOffset },
      uMass: { value: 1.0 },
      uSpin: { value: 1.15 },
      uJet: { value: 0.0 },
      uSurge: { value: 0.0 },
      uAccent: { value: new THREE.Color(0x2b8cff) },
      uSecondary: { value: new THREE.Color(0x5cf2ff) },
      uHot: { value: new THREE.Color(0xeaf8ff) },
      uBg: { value: new THREE.Color(0x040814) },
      uIsLight: { value: 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: BLACKHOLE_VERTEX,
      fragmentShader: BLACKHOLE_FRAGMENT,
      depthWrite: false,
      depthTest: false,
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.uniforms.uAccent.value.setHex(cfg.accentHex);
    this.uniforms.uSecondary.value.setHex(cfg.secondaryHex);
    this.uniforms.uHot.value.setHex(cfg.hotHex);
    this.uniforms.uBg.value.setHex(cfg.sceneBgHex);
    this.uniforms.uIsLight.value = cfg.isLight ? 1.0 : 0.0;
  }

  public resize(width: number, height: number): void {
    this.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }
}
