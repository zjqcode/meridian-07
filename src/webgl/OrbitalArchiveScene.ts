import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArtStyleConfig } from '../styles/themes';
import { BloomPipeline } from './BloomPipeline';
import { CosmicEnvironment } from './CosmicEnvironment';
import { createMegastructureTextures } from './MegastructureTextures';
import { createBrushedMetalTextures, createVernierRingTexture } from './ProceduralTextures';

export type OrbitalCategory = 'all' | 'singularity' | 'starships' | 'shaders' | 'optics';

export interface OrbitalPosterSpec {
  id: number;
  workIdx: number;
  category: Exclude<OrbitalCategory, 'all'>;
  code: string;
  title: string;
  sub: string;
  angle: number;
  baseY: number;
  radius: number;
  tiltZ: number;
  seed: number;
}

const POSTER_SPECS: OrbitalPosterSpec[] = [
  { id: 0, workIdx: 0, category: 'singularity', code: 'ARC // 01', title: 'GARGANTUA', sub: '52-STEP RAYMARCH', angle: 0.0, baseY: 0.95, radius: 5.95, tiltZ: -0.04, seed: 1.1 },
  { id: 1, workIdx: 2, category: 'starships', code: 'ARC // 02', title: 'ARK-09 LEVIATHAN', sub: 'ALCUBIERRE WARP ARK', angle: (Math.PI * 2 * 1) / 12, baseY: -1.35, radius: 6.45, tiltZ: 0.05, seed: 2.3 },
  { id: 2, workIdx: 4, category: 'optics', code: 'ARC // 03', title: 'CTRL+Z // REBOOT', sub: 'OPTICAL TIME REWIND', angle: (Math.PI * 2 * 2) / 12, baseY: 0.35, radius: 5.85, tiltZ: -0.03, seed: 3.7 },
  { id: 3, workIdx: 1, category: 'optics', code: 'ARC // 04', title: 'VISUAL FIRST', sub: 'BIONIC SPIDER OPTIC', angle: (Math.PI * 2 * 3) / 12, baseY: 1.65, radius: 6.65, tiltZ: 0.04, seed: 4.9 },
  { id: 4, workIdx: 2, category: 'starships', code: 'ARC // 05', title: 'SOLARIS RING', sub: '320KM MEGA-ORBITAL', angle: (Math.PI * 2 * 4) / 12, baseY: -0.95, radius: 6.05, tiltZ: -0.05, seed: 5.4 },
  { id: 5, workIdx: 3, category: 'shaders', code: 'ARC // 06', title: 'PHOTON 28K', sub: 'MAGNETIC TORUS SWARM', angle: (Math.PI * 2 * 5) / 12, baseY: 1.15, radius: 6.7, tiltZ: 0.04, seed: 6.2 },
  { id: 6, workIdx: 2, category: 'starships', code: 'ARC // 07', title: 'HELIOS DYSON', sub: '48 SOLAR COLLECTORS', angle: (Math.PI * 2 * 6) / 12, baseY: -1.55, radius: 6.25, tiltZ: -0.04, seed: 7.8 },
  { id: 7, workIdx: 4, category: 'singularity', code: 'ARC // 08', title: 'WORMHOLE XII', sub: 'EINSTEIN-ROSEN GATE', angle: (Math.PI * 2 * 7) / 12, baseY: 0.55, radius: 5.9, tiltZ: 0.05, seed: 8.5 },
  { id: 8, workIdx: 1, category: 'shaders', code: 'ARC // 09', title: 'WAVE BASIN', sub: '160×160 FWIDTH FIELD', angle: (Math.PI * 2 * 8) / 12, baseY: -0.55, radius: 6.55, tiltZ: -0.03, seed: 9.1 },
  { id: 9, workIdx: 4, category: 'optics', code: 'ARC // 10', title: 'HORIZON 12', sub: '12-BLADE IRIS CANNON', angle: (Math.PI * 2 * 9) / 12, baseY: 1.5, radius: 6.0, tiltZ: 0.04, seed: 10.6 },
  { id: 10, workIdx: 0, category: 'shaders', code: 'ARC // 11', title: 'DYSON GYRO', sub: '24 THERMAL FINS CORE', angle: (Math.PI * 2 * 10) / 12, baseY: -1.25, radius: 6.6, tiltZ: -0.05, seed: 11.4 },
  { id: 11, workIdx: 3, category: 'singularity', code: 'ARC // 12', title: 'KINETIX // 09', sub: 'FUTURE TECH ENGINE', angle: (Math.PI * 2 * 11) / 12, baseY: 0.15, radius: 6.1, tiltZ: 0.03, seed: 12.9 },
];

const POSTER_VERTEX = /* glsl */ `
  uniform float uSpinVel;
  uniform float uHover;
  uniform float uActive;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float xNorm = pos.x;
    pos.z -= (xNorm * xNorm) * 0.13;

    float vel = clamp(uSpinVel, -2.5, 2.5);
    pos.z += sin(uv.y * 3.14159265) * xNorm * vel * 0.24;
    pos.y += xNorm * vel * 0.06;

    // Gentle forward bulge when active or hovered
    pos.z += (uHover * 0.16 + uActive * 0.12) * (1.0 - xNorm * xNorm * 0.35);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const POSTER_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;
  uniform vec3 uBg;
  uniform float uHover;
  uniform float uActive;
  uniform float uFocus;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = sdRoundedBox(centered, vec2(0.492, 0.492), 0.046);
    if (dist > 0.0) discard;

    float borderMask = smoothstep(-0.02, -0.002, dist);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.4);
    vec3 rimCol = mix(uAccent, uSecondary, vUv.y * 0.6 + uActive * 0.4);
    float rimIntensity = borderMask * (0.36 + uHover * 0.36 + uActive * 0.32);

    if (gl_FrontFacing) {
      vec4 tex = texture2D(uMap, vUv);
      vec3 col = tex.rgb;
      col = mix(col, rimCol, rimIntensity);
      col += rimCol * fresnel * (0.14 + uHover * 0.28 + uActive * 0.16);

      float alpha = mix(0.24, 1.0, uFocus) * (1.0 - smoothstep(-0.004, 0.0, dist));
      col *= mix(0.42, 0.94 + uHover * 0.12 + uActive * 0.08, uFocus);
      gl_FragColor = vec4(col, alpha);
    } else {
      // Frosted dark-carbon holographic backplate (ZERO mirrored text!)
      vec2 gridUv = fract(vUv * vec2(12.0, 16.0));
      float grid = smoothstep(0.92, 0.99, max(gridUv.x, gridUv.y));
      float scan = 0.5 + 0.5 * sin(vUv.y * 38.0 - uTime * 2.2);

      vec3 backCol = mix(uBg, vec3(0.03, 0.05, 0.1), 0.62);
      backCol += rimCol * grid * 0.16;
      backCol += uSecondary * scan * 0.025;
      backCol = mix(backCol, rimCol, borderMask * 0.58);
      backCol += rimCol * fresnel * 0.24;

      float alpha = mix(0.2, 0.78, uFocus) * (1.0 - smoothstep(-0.004, 0.0, dist));
      gl_FragColor = vec4(backCol, alpha);
    }
  }
`;

const CORE_SHELL_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  void main() {
    vPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_SHELL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  void main() {
    float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float fresnel = pow(1.0 - ndotv, 2.4);
    float bands = 0.5 + 0.5 * sin(vPos.y * 14.0 - uTime * 5.2 + atan(vPos.z, vPos.x) * 3.0);
    vec3 col = mix(uAccent, uSecondary, bands * 0.65 + uPulse * 0.35);
    float alpha = clamp(fresnel * (0.72 + uPulse * 0.6) + bands * 0.14, 0.0, 0.95);
    gl_FragColor = vec4(col * (1.2 + uPulse * 1.4), alpha);
  }
`;

const RADAR_FLOOR_VERTEX = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RADAR_FLOOR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;

  varying vec2 vPos;

  void main() {
    float r = length(vPos);
    if (r > 9.5) discard;

    // Concentric range circles
    float ringFreq = abs(fract(r * 0.65) - 0.5);
    float rings = 1.0 - smoothstep(0.0, 0.032, ringFreq);

    // Angular degree spokes
    float ang = atan(vPos.y, vPos.x);
    float spokeFreq = abs(fract(ang / 6.2831853 * 36.0) - 0.5);
    float spokes = (1.0 - smoothstep(0.0, 0.045, spokeFreq)) * step(1.6, r);

    // Sweeping radar beam sector
    float sweepAng = mod(-ang + uTime * 0.75, 6.2831853);
    float sweep = exp(-sweepAng * 1.65) * 0.55;

    float fade = (1.0 - smoothstep(4.5, 9.4, r)) * smoothstep(0.8, 1.8, r);
    vec3 col = mix(uAccent, uSecondary, smoothstep(2.0, 8.5, r));
    float alpha = (rings * 0.26 + spokes * 0.14 + sweep * 0.22) * fade;

    gl_FragColor = vec4(col * 0.92, alpha);
  }
`;

export interface OrbitalCallbacks {
  onOpenWork?: (workIdx: number) => void;
  onActiveChange?: (spec: OrbitalPosterSpec) => void;
  onHoverCard?: (label: string | null) => void;
  onOrbitTelemetry?: (azimuthDeg: number) => void;
  onCursorState?: (hoveringStage: boolean, dragging: boolean, cursorMode: 'drag' | 'focus' | 'open') => void;
}

interface PosterEntry {
  spec: OrbitalPosterSpec;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  currentY: number;
  currentRadius: number;
  hoverAmt: number;
  activeAmt: number;
  focusAmt: number;
}

function shortestAngleDelta(from: number, to: number): number {
  const tau = Math.PI * 2;
  return ((((to - from + Math.PI) % tau) + tau) % tau) - Math.PI;
}

function drawOrbitalPoster(
  canvas: HTMLCanvasElement,
  spec: OrbitalPosterSpec,
  accentCss: string,
  secondaryCss: string,
  bgCss: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.46;

  // Determine layout archetype cleanly per poster ID for genuine variety
  const mode = spec.id % 4;

  if (mode === 0) {
    // Deep Obsidian Hologram Chamber Plate
    const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 380);
    bgGrad.addColorStop(0, '#0F1830');
    bgGrad.addColorStop(0.55, bgCss);
    bgGrad.addColorStop(1, '#02040A');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Blueprint grid
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (spec.id === 0) {
      // Gargantua Event Horizon + Multi-Band Lensing Rings
      const glow = ctx.createRadialGradient(cx, cy, 52, cx, cy, 240);
      glow.addColorStop(0, '#000000');
      glow.addColorStop(0.28, accentCss);
      glow.addColorStop(0.55, secondaryCss);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#020308';
      ctx.beginPath();
      ctx.arc(cx, cy, 78, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.8;
      for (let r = 92; r <= 230; r += 26) {
        ctx.globalAlpha = 0.9 - (r - 92) / 180;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.18, r * 0.34, -0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (spec.id === 4) {
      // Solaris Orbital Ringworld Arcs
      ctx.strokeStyle = secondaryCss;
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, 220 - i * 24, 72 + i * 16, -0.35 + i * 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = accentCss;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Wave Basin / Concentric Telemetry Harmonics
      ctx.lineWidth = 2.8;
      for (let row = 0; row < 12; row++) {
        ctx.strokeStyle = row % 2 === 0 ? accentCss : secondaryCss;
        ctx.beginPath();
        const by = 140 + row * 34;
        for (let x = 32; x <= w - 32; x += 12) {
          const y = by + Math.sin(x * 0.02 + row * 0.65 + spec.seed) * 26;
          if (x === 32) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  } else if (mode === 1) {
    // Matte Gunmetal Titanium Stealth Plate (restrained futuristic finish)
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0F1624');
    grad.addColorStop(0.55, '#172033');
    grad.addColorStop(1, '#080C16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle diagonal accent wash (no oversaturated glare!)
    ctx.fillStyle = accentCss;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.16);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.56);
    ctx.lineTo(0, h * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spec.id % 2 === 0 ? 0.25 : -0.3);

    if (spec.id === 1) {
      // Ark-09 Leviathan Stealth Delta Silhouette
      ctx.fillStyle = 'rgba(5, 8, 18, 0.92)';
      ctx.strokeStyle = secondaryCss;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -195);
      ctx.lineTo(54, -24);
      ctx.lineTo(188, 108);
      ctx.lineTo(66, 86);
      ctx.lineTo(32, 172);
      ctx.lineTo(-32, 172);
      ctx.lineTo(-66, 86);
      ctx.lineTo(-188, 108);
      ctx.lineTo(-54, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = accentCss;
      ctx.beginPath();
      ctx.ellipse(0, 14, 165, 52, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (spec.id === 5) {
      // Photon 28K Golden-Ratio Particle Swarm
      for (let i = 0; i < 420; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / 420) * 215;
        ctx.fillStyle = i % 3 === 0 ? '#C8D8EE' : i % 2 === 0 ? accentCss : secondaryCss;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2 + (i % 3) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Horizon 12 Mechanical Aperture Blades
      ctx.strokeStyle = secondaryCss;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
        ctx.lineTo(Math.cos(a + 0.45) * 195, Math.sin(a + 0.45) * 195);
        ctx.stroke();
      }
      ctx.fillStyle = '#070B16';
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (mode === 2) {
    // Deep Aerospace Slate Blueprint Plate (ZERO blinding pure-white blowout!)
    const sGrad = ctx.createLinearGradient(0, 0, w, h);
    sGrad.addColorStop(0, '#121C2E');
    sGrad.addColorStop(1, '#09101E');
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(165, 205, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (spec.id === 2) {
      // Crisp Split Chromatic Typography CTRL+Z
      ctx.font = '900 96px "Anton", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accentCss;
      ctx.fillText('CTRL+Z', cx - 8, cy - 6, w - 72);
      ctx.fillStyle = secondaryCss;
      ctx.fillText('CTRL+Z', cx + 8, cy + 6, w - 72);
      ctx.fillStyle = '#D5E3F5';
      ctx.fillText('CTRL+Z', cx, cy, w - 72);
    } else if (spec.id === 6) {
      // Helios Dyson Solar Core + 32 Corona Spikes
      ctx.strokeStyle = secondaryCss;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
        ctx.lineTo(cx + Math.cos(a) * 205, cy + Math.sin(a) * 205);
        ctx.stroke();
      }
      ctx.fillStyle = accentCss;
      ctx.beginPath();
      ctx.arc(cx, cy, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C9DAEE';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      // Gyro 3-Axis Gimbal Ring Vector Diagram
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 === 0 ? '#B7CBE6' : accentCss;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 185 - i * 26, 120 - i * 16, i * 0.55, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = secondaryCss;
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Bold Brutalist Dual-Tone Concentric Matrix
    ctx.fillStyle = '#060A16';
    ctx.fillRect(0, 0, w, h);

    // Bold diagonal band
    ctx.fillStyle = accentCss;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.08);
    ctx.lineTo(w, h * 0.58);
    ctx.lineTo(0, h * 0.75);
    ctx.closePath();
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1;

    for (let r = 38; r <= 210; r += 26) {
      ctx.strokeStyle = r % 52 === 0 ? secondaryCss : accentCss;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frameless Smoked Holographic Glass Footer
  const grad = ctx.createLinearGradient(0, h - 180, 0, h);
  grad.addColorStop(0, 'rgba(4, 8, 18, 0)');
  grad.addColorStop(0.35, 'rgba(4, 8, 18, 0.68)');
  grad.addColorStop(1, 'rgba(4, 8, 18, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - 180, w, 180);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, h - 134);
  ctx.lineTo(w - 28, h - 134);
  ctx.stroke();

  ctx.strokeRect(1, 1, w - 2, h - 2);

  ctx.fillStyle = secondaryCss;
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(spec.code, 38, 34);

  ctx.fillStyle = '#E5EEF9';
  ctx.font = '900 46px "Anton", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.title, 36, h - 94, w - 72);

  ctx.fillStyle = secondaryCss;
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText(`${spec.category.toUpperCase()} · ${spec.sub}`, 36, h - 46, w - 72);
}

export class OrbitalArchiveScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bloom: BloomPipeline;
  private readonly cosmicEnv: CosmicEnvironment;

  private readonly orbitGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly gimbals: THREE.Group[] = [];
  private readonly coreShellUniforms: {
    uTime: { value: number };
    uPulse: { value: number };
    uAccent: { value: THREE.Color };
    uSecondary: { value: THREE.Color };
  };
  private readonly radarUniforms: {
    uTime: { value: number };
    uAccent: { value: THREE.Color };
    uSecondary: { value: THREE.Color };
  };

  private readonly accentLight: THREE.PointLight;
  private readonly secondaryLight: THREE.PointLight;
  private readonly accentGlowMat: THREE.MeshStandardMaterial;
  private readonly secondaryGlowMat: THREE.MeshStandardMaterial;
  private readonly railEquatorialMat: THREE.MeshBasicMaterial;
  private readonly railZenithMat: THREE.MeshBasicMaterial;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPoints: THREE.Points;

  private readonly tetherGeom: THREE.BufferGeometry;
  private readonly tetherLine: THREE.Line;
  private readonly tetherMat: THREE.LineBasicMaterial;
  private readonly targetBeacon: THREE.Mesh;

  private readonly posters: PosterEntry[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private callbacks: OrbitalCallbacks = {};
  private zeroGravity = true;
  private activeCategory: OrbitalCategory = 'all';
  private activePosterId = 0;

  private rotY = 0;
  private velY = 0;
  private scrollImpulse = 0;
  private lockedTargetRotY: number | null = 0;
  private rotX = 0.06;
  private targetRotX = 0.06;
  private pointerX = 0;
  private pointerY = 0;
  private corePulse = 0;

  private isHoveringStage = false;
  private isDragging = false;
  private hasCapture = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private travelDist = 0;
  private hoveredPosterId = -1;

  private accentCss = '#2B8CFF';
  private secondaryCss = '#5CF2FF';
  private bgCss = '#040814';

  private rafId = 0;
  private isVisible = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly io: IntersectionObserver;

  constructor(canvas: HTMLCanvasElement, callbacks: OrbitalCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 760;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.scene.background = new THREE.Color(0x040814);
    this.scene.fog = new THREE.FogExp2(0x040814, 0.026);

    this.camera = new THREE.PerspectiveCamera(48, w / Math.max(1, h), 0.1, 180);
    this.camera.position.set(0, 2.2, 14.8);
    this.camera.lookAt(0, -0.1, 0);

    this.bloom = new BloomPipeline(this.renderer, this.scene, this.camera, w, h, 0.24, 0.88);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();

    // Deep-Space Skybox & 6,500 Stars
    this.cosmicEnv = new CosmicEnvironment(dpr, 95);
    this.scene.add(this.cosmicEnv.group);

    // Lights
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(4, 6, 7);
    this.scene.add(keyLight);

    this.accentLight = new THREE.PointLight(0x2b8cff, 24, 28);
    this.accentLight.position.set(-4.5, 2.2, 4.5);
    this.scene.add(this.accentLight);

    this.secondaryLight = new THREE.PointLight(0x5cf2ff, 22, 28);
    this.secondaryLight.position.set(4.5, -2.0, 3.5);
    this.scene.add(this.secondaryLight);

    this.accentGlowMat = new THREE.MeshStandardMaterial({
      color: 0x2b8cff,
      emissive: 0x2b8cff,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.45,
    });

    this.secondaryGlowMat = new THREE.MeshStandardMaterial({
      color: 0x5cf2ff,
      emissive: 0x5cf2ff,
      emissiveIntensity: 0.78,
      roughness: 0.25,
      metalness: 0.45,
    });

    this.railEquatorialMat = new THREE.MeshBasicMaterial({
      color: 0x2b8cff,
      transparent: true,
      opacity: 0.34,
    });
    this.railZenithMat = new THREE.MeshBasicMaterial({
      color: 0x5cf2ff,
      transparent: true,
      opacity: 0.26,
    });

    this.coreShellUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uAccent: { value: new THREE.Color(0x2b8cff) },
      uSecondary: { value: new THREE.Color(0x5cf2ff) },
    };

    this.radarUniforms = {
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(0x2b8cff) },
      uSecondary: { value: new THREE.Color(0x5cf2ff) },
    };

    this.buildQuantumAstrolabe();
    this.buildAtriumTracksAndRadar();
    this.scene.add(this.coreGroup);

    // 2,200 Swirling Orbital Dust Motes
    const dustCount = 2200;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 3.4 + Math.random() * 6.8;
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 7.2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0x5cf2ff,
      size: 0.036,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);

    // Lock-On Laser Tether + Beacon
    this.tetherGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 5.8),
    ]);
    this.tetherMat = new THREE.LineBasicMaterial({
      color: 0x5cf2ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    this.tetherLine = new THREE.Line(this.tetherGeom, this.tetherMat);
    this.scene.add(this.tetherLine);

    this.targetBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      this.secondaryGlowMat,
    );
    this.scene.add(this.targetBeacon);

    this.buildOrbitalPosters();
    this.scene.add(this.orbitGroup);

    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    this.io = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? false;
        if (this.isVisible) {
          this.lastTime = performance.now();
          this.bloom.render();
        }
      },
      { threshold: 0.02 },
    );
    this.io.observe(canvas);

    this.startLoop();
  }

  public setCallbacks(callbacks: OrbitalCallbacks): void {
    this.callbacks = callbacks;
    this.callbacks.onActiveChange?.(POSTER_SPECS[this.activePosterId]);
  }

  private buildQuantumAstrolabe(): void {
    const megaMaps = createMegastructureTextures();
    const brushedMaps = createBrushedMetalTextures();
    const vernierTex = createVernierRingTexture();

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x161c28,
      map: megaMaps.albedoMap,
      emissiveMap: megaMaps.emissiveMap,
      emissive: 0x2b8cff,
      emissiveIntensity: 0.75,
      roughnessMap: megaMaps.roughnessMap,
      bumpMap: megaMaps.bumpMap,
      bumpScale: 0.04,
      metalness: 0.88,
      roughness: 0.34,
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0xd0dceb,
      roughnessMap: brushedMaps.roughnessMap,
      bumpMap: brushedMaps.bumpMap,
      bumpScale: 0.015,
      metalness: 0.94,
      roughness: 0.22,
    });

    // Inner Faceted Singularity Core + Glowing Plasma Veil
    const innerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), armorMat);
    const plasmaShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.12, 3),
      new THREE.ShaderMaterial({
        uniforms: this.coreShellUniforms,
        vertexShader: CORE_SHELL_VERTEX,
        fragmentShader: CORE_SHELL_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.coreGroup.add(innerCore, plasmaShell);

    // 3 Counter-Rotating Nested Armillary Gimbal Rings
    const radii = [1.56, 2.12, 2.68];
    const tilts: [number, number, number][] = [
      [0.45, 0.2, 0.1],
      [-0.6, 0.35, -0.4],
      [0.25, -0.5, 0.7],
    ];

    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      const gimbal = new THREE.Group();
      gimbal.rotation.set(tilts[i][0], tilts[i][1], tilts[i][2]);

      const mainTorus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 14, 72), titaniumMat);
      const glowTrim = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.022, 10, 72),
        i % 2 === 0 ? this.accentGlowMat : this.secondaryGlowMat,
      );
      gimbal.add(mainTorus, glowTrim);

      if (i === 1) {
        const vernierBand = new THREE.Mesh(
          new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.18, 64, 1, true),
          new THREE.MeshBasicMaterial({
            map: vernierTex,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        gimbal.add(vernierBand);
      }

      // Structural Clamp Fins along cardinal points
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.26), armorMat);
        fin.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        fin.rotation.z = a;
        gimbal.add(fin);
      }

      this.gimbals.push(gimbal);
      this.coreGroup.add(gimbal);
    }
  }

  private buildAtriumTracksAndRadar(): void {
    // Architectural Radar Floor at y = -3.45
    const radarFloor = new THREE.Mesh(
      new THREE.CircleGeometry(9.6, 72),
      new THREE.ShaderMaterial({
        uniforms: this.radarUniforms,
        vertexShader: RADAR_FLOOR_VERTEX,
        fragmentShader: RADAR_FLOOR_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    radarFloor.rotation.x = -Math.PI / 2;
    radarFloor.position.y = -3.05;
    this.scene.add(radarFloor);

    // Sleek Aerospace Hairline Orbital Track Rails
    const railEquatorial = new THREE.Mesh(
      new THREE.TorusGeometry(6.4, 0.008, 10, 120),
      this.railEquatorialMat,
    );
    railEquatorial.rotation.x = Math.PI / 2;
    this.scene.add(railEquatorial);

    const railZenith = new THREE.Mesh(
      new THREE.TorusGeometry(7.2, 0.009, 10, 120),
      this.railZenithMat,
    );
    railZenith.rotation.x = Math.PI / 2;
    railZenith.position.y = 3.25;
    this.scene.add(railZenith);
  }

  private buildOrbitalPosters(): void {
    const geo = new THREE.PlaneGeometry(2.12, 2.68, 28, 28);

    for (const spec of POSTER_SPECS) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 820;
      drawOrbitalPoster(canvas, spec, this.accentCss, this.secondaryCss, this.bgCss);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uAccent: { value: new THREE.Color(0x2b8cff) },
          uSecondary: { value: new THREE.Color(0x5cf2ff) },
          uBg: { value: new THREE.Color(0x040814) },
          uSpinVel: { value: 0 },
          uHover: { value: 0 },
          uActive: { value: spec.id === 0 ? 1 : 0 },
          uFocus: { value: 1 },
          uTime: { value: 0 },
        },
        vertexShader: POSTER_VERTEX,
        fragmentShader: POSTER_FRAGMENT,
        side: THREE.DoubleSide,
        transparent: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.posterId = spec.id;
      mesh.userData.workIdx = spec.workIdx;

      mesh.position.set(
        Math.sin(spec.angle) * spec.radius,
        spec.baseY,
        Math.cos(spec.angle) * spec.radius,
      );
      mesh.lookAt(0, spec.baseY * 0.25, 0);
      mesh.rotateY(Math.PI);
      mesh.rotation.z += spec.tiltZ;

      this.orbitGroup.add(mesh);
      this.posters.push({
        spec,
        mesh,
        canvas,
        tex,
        currentY: spec.baseY,
        currentRadius: spec.radius,
        hoverAmt: 0,
        activeAmt: spec.id === 0 ? 1 : 0,
        focusAmt: 1,
      });
    }
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointerenter', () => {
      this.isHoveringStage = true;
      this.emitCursorState();
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.isHoveringStage = false;
      if (!this.isDragging) {
        this.hoveredPosterId = -1;
        this.callbacks.onHoverCard?.(null);
        this.emitCursorState();
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.isDragging = true;
      this.hasCapture = false;
      this.lockedTargetRotY = null; // Free inertia drag cancels snap lock
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.travelDist = 0;
      this.emitCursorState();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.ndc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      this.pointerX = this.ndc.x;
      this.pointerY = this.ndc.y;

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.travelDist += Math.hypot(dx, dy);

        if (this.travelDist >= 6 && !this.hasCapture) {
          this.canvas.setPointerCapture(e.pointerId);
          this.hasCapture = true;
        }

        const deltaRotY = dx * 0.0068;
        this.rotY += deltaRotY;
        this.velY = deltaRotY * 0.88;
        this.targetRotX = THREE.MathUtils.clamp(this.targetRotX + dy * 0.0032, -0.34, 0.34);
      } else {
        this.updateHoverRaycast();
      }
    });

    const endPointer = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (this.hasCapture && this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
      this.hasCapture = false;

      if (this.travelDist < 8) {
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        this.ndc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const hits = this.raycaster.intersectObjects(
          this.posters.map((p) => p.mesh),
          false,
        );
        if (hits.length > 0) {
          const id = Number(hits[0].object.userData.posterId ?? 0);
          const angDist = Math.abs(shortestAngleDelta(this.rotY + POSTER_SPECS[id].angle, 0));
          if (id === this.activePosterId && angDist < 0.32) {
            this.callbacks.onOpenWork?.(POSTER_SPECS[id].workIdx);
          } else {
            this.focusPoster(id);
          }
        }
      }

      this.updateHoverRaycast();
      this.emitCursorState();
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);
  }

  private emitCursorState(): void {
    let mode: 'drag' | 'focus' | 'open' = 'drag';
    if (this.hoveredPosterId >= 0) {
      const angDist = Math.abs(
        shortestAngleDelta(this.rotY + POSTER_SPECS[this.hoveredPosterId].angle, 0),
      );
      mode = this.hoveredPosterId === this.activePosterId && angDist < 0.32 ? 'open' : 'focus';
    }
    this.callbacks.onCursorState?.(this.isHoveringStage, this.isDragging, mode);
  }

  private updateHoverRaycast(): void {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.posters.map((p) => p.mesh),
      false,
    );
    if (hits.length > 0) {
      const id = Number(hits[0].object.userData.posterId ?? -1);
      if (id !== this.hoveredPosterId) {
        this.hoveredPosterId = id;
        const spec = POSTER_SPECS[id];
        const angDist = Math.abs(shortestAngleDelta(this.rotY + spec.angle, 0));
        const actionHint =
          id === this.activePosterId && angDist < 0.32
            ? 'CLICK TO OPEN DOSSIER ↗'
            : 'CLICK TO FOCUS FRONT ⌖';
        this.callbacks.onHoverCard?.(`${spec.code} · ${spec.title} — ${actionHint}`);
      }
      this.emitCursorState();
    } else if (this.hoveredPosterId !== -1) {
      this.hoveredPosterId = -1;
      this.callbacks.onHoverCard?.(null);
      this.emitCursorState();
    }
  }

  public focusPoster(id: number): void {
    const safeId = ((id % POSTER_SPECS.length) + POSTER_SPECS.length) % POSTER_SPECS.length;
    const spec = POSTER_SPECS[safeId];
    const desiredRot = -spec.angle;
    const delta = shortestAngleDelta(this.rotY, desiredRot);
    this.lockedTargetRotY = this.rotY + delta;
    this.velY = 0;

    if (safeId !== this.activePosterId) {
      this.activePosterId = safeId;
      this.callbacks.onActiveChange?.(spec);
    }

    this.corePulse = 1.0;
    this.bloom.pulseBloom(0.62);
  }

  public stepPoster(delta: number): void {
    const matching = this.posters.filter(
      (p) => this.activeCategory === 'all' || p.spec.category === this.activeCategory,
    );
    if (matching.length === 0) return;

    const curIdx = matching.findIndex((p) => p.spec.id === this.activePosterId);
    const baseIdx = curIdx >= 0 ? curIdx : 0;
    const nextIdx = (baseIdx + delta + matching.length) % matching.length;
    this.focusPoster(matching[nextIdx].spec.id);
  }

  public openActiveWork(): void {
    const spec = POSTER_SPECS[this.activePosterId];
    if (spec) {
      this.callbacks.onOpenWork?.(spec.workIdx);
    }
  }

  public setCategory(cat: OrbitalCategory): void {
    this.activeCategory = cat;
    if (cat !== 'all') {
      const match = this.posters.find((p) => p.spec.category === cat);
      if (match) {
        this.focusPoster(match.spec.id);
      }
    } else {
      this.corePulse = 0.7;
      this.bloom.pulseBloom(0.35);
    }
  }

  public toggleZeroGravity(): boolean {
    this.zeroGravity = !this.zeroGravity;
    this.corePulse = 0.85;
    this.bloom.pulseBloom(0.45);
    return this.zeroGravity;
  }

  public recenter(): void {
    this.targetRotX = 0.06;
    this.focusPoster(0);
  }

  public addScrollImpulse(vel: number): void {
    if (Math.abs(vel) < 0.05) return;
    this.scrollImpulse = THREE.MathUtils.clamp(vel * 0.0018, -0.035, 0.035);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.accentCss = cfg.accentCss;
    this.secondaryCss = cfg.secondaryCss;
    this.bgCss = cfg.bgCss;

    this.scene.background = new THREE.Color(cfg.sceneBgHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(cfg.sceneBgHex);
    this.bloom.setLightMode(cfg.isLight);
    this.cosmicEnv.setStyle(cfg);

    this.accentLight.color.setHex(cfg.accentHex);
    this.secondaryLight.color.setHex(cfg.secondaryHex);

    this.accentGlowMat.color.setHex(cfg.accentHex);
    this.accentGlowMat.emissive.setHex(cfg.accentHex);
    this.secondaryGlowMat.color.setHex(cfg.secondaryHex);
    this.secondaryGlowMat.emissive.setHex(cfg.secondaryHex);
    this.railEquatorialMat.color.setHex(cfg.accentHex);
    this.railZenithMat.color.setHex(cfg.secondaryHex);

    this.dustMat.color.setHex(cfg.secondaryHex);
    this.tetherMat.color.setHex(cfg.secondaryHex);

    this.coreShellUniforms.uAccent.value.setHex(cfg.accentHex);
    this.coreShellUniforms.uSecondary.value.setHex(cfg.secondaryHex);
    this.radarUniforms.uAccent.value.setHex(cfg.accentHex);
    this.radarUniforms.uSecondary.value.setHex(cfg.secondaryHex);

    for (const p of this.posters) {
      drawOrbitalPoster(p.canvas, p.spec, cfg.accentCss, cfg.secondaryCss, cfg.bgCss);
      p.tex.needsUpdate = true;
      p.mesh.material.uniforms.uAccent.value.setHex(cfg.accentHex);
      p.mesh.material.uniforms.uSecondary.value.setHex(cfg.secondaryHex);
      p.mesh.material.uniforms.uBg.value.setHex(cfg.sceneBgHex);
    }
  }

  private resize(): void {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 760;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.bloom.resize(w, h, dpr);
    if (this.isVisible) {
      this.bloom.render();
    }
  }

  private startLoop(): void {
    const worldTargetPos = new THREE.Vector3();

    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.isVisible) return;

      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.elapsed += dt;

      this.corePulse = Math.max(0, this.corePulse - dt * 1.45);
      this.coreShellUniforms.uTime.value = this.elapsed;
      this.coreShellUniforms.uPulse.value = this.corePulse;
      this.radarUniforms.uTime.value = this.elapsed;
      this.cosmicEnv.update(this.elapsed);

      if (!this.isDragging) {
        if (this.lockedTargetRotY !== null) {
          this.scrollImpulse *= Math.pow(0.08, dt);
          const diff = this.lockedTargetRotY - this.rotY;
          this.rotY += diff * Math.min(1, dt * 4.8);
          this.velY = diff * 0.06;
          if (Math.abs(diff) < 0.002) {
            this.rotY = this.lockedTargetRotY;
            this.velY = 0;
          }
        } else {
          // Weighty zero-G inertial drag glide + gentle ambient precession + scroll coupling
          this.rotY += (this.hoveredPosterId >= 0 ? 0.015 : 0.09) * dt + this.velY + this.scrollImpulse;
          this.velY *= Math.pow(0.05, dt);
          this.scrollImpulse *= Math.pow(0.08, dt);

          // In Locked Panorama mode, smoothly settle onto nearest centered poster after drag stops
          if (!this.zeroGravity && Math.abs(this.velY) < 0.002) {
            this.focusPoster(this.activePosterId);
          }
        }
      }

      this.rotX += (this.targetRotX - this.rotX) * Math.min(1, dt * 5.0);
      this.orbitGroup.rotation.y = this.rotY;
      this.orbitGroup.rotation.x = this.rotX;

      // Determine front-most poster dynamically during free spin
      let closestId = this.activePosterId;
      let bestAng = 999;
      for (const p of this.posters) {
        const ang = Math.abs(shortestAngleDelta(this.rotY + p.spec.angle, 0));
        if (ang < bestAng) {
          bestAng = ang;
          closestId = p.spec.id;
        }
      }
      if (this.lockedTargetRotY === null && closestId !== this.activePosterId) {
        this.activePosterId = closestId;
        this.callbacks.onActiveChange?.(POSTER_SPECS[closestId]);
      }

      // Measured futuristic gyro precession on Astrolabe
      const gyroBoost = 1 + Math.abs(this.velY) * 14 + this.corePulse * 1.1;
      this.coreGroup.position.y = 0.48 + Math.sin(this.elapsed * 0.9) * 0.09;
      this.coreGroup.scale.setScalar(1.12);
      for (let i = 0; i < this.gimbals.length; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        this.gimbals[i].rotation.y += dir * dt * (0.22 + i * 0.14) * gyroBoost;
        this.gimbals[i].rotation.x += dt * 0.11 * (i === 1 ? -1 : 1) * gyroBoost;
      }
      this.dustPoints.rotation.y += dt * 0.05 * gyroBoost;

      // Dynamic Camera FOV rush on spin velocity + elevated commander vantage
      const targetFov = 48 + Math.min(Math.abs(this.velY) * 110, 7.0);
      const targetCamZ = this.lockedTargetRotY !== null ? 14.3 : 14.8;
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 5);
      this.camera.position.x += (this.pointerX * 0.65 - this.camera.position.x) * Math.min(1, dt * 3.5);
      this.camera.position.y += (2.2 + this.pointerY * 0.45 - this.camera.position.y) * Math.min(1, dt * 3.5);
      this.camera.lookAt(0, -0.1, 0);
      this.camera.updateProjectionMatrix();

      const spinVelUniform = THREE.MathUtils.clamp(this.velY * 22, -2.2, 2.2);

      for (const p of this.posters) {
        const isHovered = p.spec.id === this.hoveredPosterId;
        const isActive = p.spec.id === this.activePosterId;
        const isMatch = this.activeCategory === 'all' || p.spec.category === this.activeCategory;

        p.hoverAmt += ((isHovered ? 1 : 0) - p.hoverAmt) * Math.min(1, dt * 10);
        p.activeAmt += ((isActive ? 1 : 0) - p.activeAmt) * Math.min(1, dt * 8);
        p.focusAmt += ((isMatch ? 1 : 0) - p.focusAmt) * Math.min(1, dt * 7);

        const targetY = this.zeroGravity
          ? p.spec.baseY * 0.9 - p.activeAmt * 0.32 + Math.sin(this.elapsed * 1.1 + p.spec.seed) * 0.16
          : -p.activeAmt * 0.48 + Math.sin(this.elapsed * 0.8 + p.spec.seed) * 0.04;
        const matchLift = this.activeCategory !== 'all' && isMatch ? 0.38 : 0;
        const targetRadius = (this.zeroGravity ? p.spec.radius : 6.35) + matchLift + p.activeAmt * 0.22;

        p.currentY += (targetY - p.currentY) * Math.min(1, dt * 5.8);
        p.currentRadius += (targetRadius - p.currentRadius) * Math.min(1, dt * 5.8);

        p.mesh.position.set(
          Math.sin(p.spec.angle) * p.currentRadius,
          p.currentY,
          Math.cos(p.spec.angle) * p.currentRadius,
        );
        p.mesh.lookAt(0, p.currentY * 0.25, 0);
        p.mesh.rotateY(Math.PI);
        p.mesh.rotation.z += this.zeroGravity ? p.spec.tiltZ : 0;

        p.mesh.scale.setScalar(1 + p.hoverAmt * 0.09 + p.activeAmt * 0.06);

        const u = p.mesh.material.uniforms;
        u.uSpinVel.value = spinVelUniform;
        u.uHover.value = p.hoverAmt;
        u.uActive.value = p.activeAmt;
        u.uFocus.value = p.focusAmt;
        u.uTime.value = this.elapsed;
      }

      // Update Volumetric Lock-On Laser Tether toward hovered or active card
      const targetId = this.hoveredPosterId >= 0 ? this.hoveredPosterId : this.activePosterId;
      const targetMesh = this.posters[targetId]?.mesh;
      if (targetMesh) {
        targetMesh.getWorldPosition(worldTargetPos);
        const posAttr = this.tetherGeom.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, 0, this.coreGroup.position.y, 0);
        posAttr.setXYZ(1, worldTargetPos.x * 0.88, worldTargetPos.y, worldTargetPos.z * 0.88);
        posAttr.needsUpdate = true;
        this.targetBeacon.position.set(
          worldTargetPos.x * 0.88,
          worldTargetPos.y,
          worldTargetPos.z * 0.88,
        );
        this.targetBeacon.rotation.y += dt * 2.4;
      }

      const deg = (((Math.round((this.rotY * 180) / Math.PI) % 360) + 360) % 360);
      this.callbacks.onOrbitTelemetry?.(deg);

      this.bloom.update(dt);
      this.bloom.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public captureFrame(): string {
    this.bloom.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.io.disconnect();
    for (const p of this.posters) {
      p.tex.dispose();
      p.mesh.material.dispose();
    }
    this.bloom.dispose();
    this.renderer.dispose();
  }
}
