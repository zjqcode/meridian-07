import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArtStyleConfig } from '../styles/themes';
import { BloomPipeline } from './BloomPipeline';
import { CosmicEnvironment } from './CosmicEnvironment';
import {
  applyStyleToSculptedBank,
  buildHeliosDyson,
  buildLeviathanArk,
  buildQuantumStargate,
  createSculptedMaterialBank,
  setSculptedHoloMode,
  type SculptedMaterialBank,
  type SculptedModelInstance,
} from './FuturisticShipBuilder';
import { RaymarchedBlackHole } from './RaymarchedBlackHole';

/**
 * Section 5: SINGULARITY & FLEET COMMAND
 * Mode 0: Real-Time GPU Raymarched Relativistic Black Hole (360° orbit + Mass/Spin/Quasar Jets)
 * Mode 1: ARK-09 LEVIATHAN Split-Hull Quantum Starship
 * Mode 2: HELIOS DYSON MEGA-ARRAY
 * Mode 3: EINSTEIN-ROSEN STARGATE ENGINE
 */
export class ArtifactGalleryScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bloom: BloomPipeline;
  private readonly cosmicEnv: CosmicEnvironment;
  private readonly blackHole: RaymarchedBlackHole;
  private readonly stage = new THREE.Group();
  private readonly accentLight: THREE.PointLight;
  private readonly pulseRing: THREE.Mesh;

  private readonly bank: SculptedMaterialBank;
  private readonly models: SculptedModelInstance[] = [];

  private activeIndex = 0;
  private isDragging = false;
  private lastX = 0;
  private lastY = 0;

  // Black Hole interactive orbit angles
  private bhYaw = 0.35;
  private bhPitch = 0.24;
  private bhVelYaw = 0.06;
  private jetsOn = false;

  // 3D Ship/Megastructure orbit
  private rotVelX = 0;
  private rotVelY = 0;

  private exploded = false;
  private explodeFactor = 0;
  private holoMode = false;
  private overdrive = 0;
  private pulseProgress = 1;
  private swapZoom = 1;

  private isVisible = true;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;

  private onSelectChange?: (idx: number) => void;

  constructor(canvas: HTMLCanvasElement, onSelectChange?: (idx: number) => void) {
    this.onSelectChange = onSelectChange;
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 620;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene.background = new THREE.Color(0x060807);
    this.scene.fog = new THREE.FogExp2(0x060807, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.75;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xf5f8f6, 2.4);
    keyLight.position.set(10, 14, 9);
    this.scene.add(keyLight);

    this.accentLight = new THREE.PointLight(0x1eff36, 4.4, 42);
    this.accentLight.position.set(-5, -2, 6);
    this.scene.add(this.accentLight);

    this.camera = new THREE.PerspectiveCamera(46, w / Math.max(1, h), 0.1, 240);
    this.camera.position.set(0, -0.75, 9.2);
    this.camera.lookAt(0, 0.15, 0);

    this.bloom = new BloomPipeline(this.renderer, this.scene, this.camera, w, h, 0.52, 0.72);

    // 1. Mode 0: Full-Viewport GPU Raymarched Black Hole
    this.blackHole = new RaymarchedBlackHole(w, h, new THREE.Vector2(0, 0));
    this.scene.add(this.blackHole.mesh);

    // 2. Modes 1-3: Deep-Space Nebula + Sculpted Starship / Dyson / Stargate
    this.cosmicEnv = new CosmicEnvironment(dpr, 150);
    this.cosmicEnv.group.visible = false;
    this.scene.add(this.cosmicEnv.group);

    this.scene.add(this.stage);
    this.bank = createSculptedMaterialBank();
    this.models.push(
      buildLeviathanArk(this.bank),
      buildHeliosDyson(this.bank),
      buildQuantumStargate(this.bank),
    );
    this.models.forEach((m) => {
      m.group.visible = false;
      this.stage.add(m.group);
    });

    this.pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.24, 96),
      new THREE.MeshBasicMaterial({
        color: 0x1eff36,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.pulseRing.rotation.x = Math.PI / 2;
    this.scene.add(this.pulseRing);

    this.bindEvents(canvas);

    const ro = new ResizeObserver(() => {
      const nw = canvas.clientWidth || 1280;
      const nh = canvas.clientHeight || 620;
      const ndpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(ndpr);
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / Math.max(1, nh);
      this.camera.updateProjectionMatrix();
      this.blackHole.resize(nw, nh);
      this.bloom.resize(nw, nh, ndpr);
      if (this.isVisible) this.bloom.render();
    });
    ro.observe(canvas);

    const obs = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    obs.observe(canvas);

    this.start();
  }

  public selectArtifact(idx: number): void {
    const count = 4;
    const next = ((idx % count) + count) % count;
    this.activeIndex = next;

    const isBlackHole = next === 0;
    this.blackHole.mesh.visible = isBlackHole;
    this.cosmicEnv.group.visible = !isBlackHole;

    this.models.forEach((m, i) => {
      m.group.visible = !isBlackHole && i === next - 1;
    });

    this.swapZoom = 0.68;
    this.bloom.pulseBloom(0.75);
    this.onSelectChange?.(next);
  }

  public stepArtifact(dir: number): void {
    this.selectArtifact(this.activeIndex + dir);
  }

  public setBlackHoleMass(mass: number): void {
    this.blackHole.uniforms.uMass.value = mass;
  }

  public setBlackHoleSpin(spin: number): void {
    this.blackHole.uniforms.uSpin.value = spin;
  }

  public toggleQuasarJets(): boolean {
    this.jetsOn = !this.jetsOn;
    return this.jetsOn;
  }

  public toggleExplode(): boolean {
    this.exploded = !this.exploded;
    return this.exploded;
  }

  public toggleHolo(): boolean {
    this.holoMode = !this.holoMode;
    setSculptedHoloMode(this.bank, this.holoMode);
    return this.holoMode;
  }

  public triggerShieldOrIgnite(): void {
    if (this.activeIndex === 0) {
      this.toggleQuasarJets();
    } else {
      const m = this.models[this.activeIndex - 1];
      m?.triggerShield?.();
      m?.triggerIgnite?.();
    }
    this.overdrive = 1.1;
    this.bloom.pulseBloom(0.95);
  }

  public triggerPulse(): void {
    this.pulseProgress = 0;
    this.overdrive = 1.5;
    this.bloom.pulseBloom(1.1);
    if (this.activeIndex > 0) {
      const m = this.models[this.activeIndex - 1];
      m?.triggerShield?.();
      m?.triggerIgnite?.();
    }
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.scene.background = new THREE.Color(cfg.sceneBgHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(cfg.sceneBgHex);
    this.bloom.setLightMode(cfg.isLight);
    this.blackHole.setStyle(cfg);
    this.cosmicEnv.setStyle(cfg);
    this.accentLight.color.setHex(cfg.accentHex);

    applyStyleToSculptedBank(this.bank, cfg);
    (this.pulseRing.material as THREE.MeshBasicMaterial).color.setHex(cfg.accentHex);
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.activeIndex === 0) {
        this.bhYaw -= dx * 0.0055;
        this.bhPitch = THREE.MathUtils.clamp(this.bhPitch + dy * 0.0045, -1.15, 1.15);
      } else {
        this.rotVelY += dx * 0.0045;
        this.rotVelX += dy * 0.0042;
      }
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  private start(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      if (!this.isVisible) return;

      this.elapsed += dt;
      this.overdrive = Math.max(0, this.overdrive - dt * 0.85);

      if (this.activeIndex === 0) {
        if (!this.isDragging) {
          this.bhYaw += this.bhVelYaw * dt;
          this.bhPitch = THREE.MathUtils.lerp(this.bhPitch, 0.24 + Math.sin(this.elapsed * 0.3) * 0.08, dt * 0.5);
        }
        this.blackHole.uniforms.uTime.value = this.elapsed;
        this.blackHole.uniforms.uYaw.value = this.bhYaw;
        this.blackHole.uniforms.uPitch.value = this.bhPitch;
        this.blackHole.uniforms.uCamDist.value = 11.4 - this.overdrive * 1.1;
        this.blackHole.uniforms.uSurge.value = this.overdrive;
        const targetJet = this.jetsOn ? 1.25 : 0.0;
        this.blackHole.uniforms.uJet.value = THREE.MathUtils.lerp(
          this.blackHole.uniforms.uJet.value,
          Math.max(targetJet, this.overdrive * 0.9),
          1 - Math.exp(-dt * 5.0),
        );
      } else {
        this.cosmicEnv.update(this.elapsed);
        this.swapZoom = THREE.MathUtils.lerp(this.swapZoom, 1, 1 - Math.exp(-dt * 7.5));
        this.stage.scale.setScalar(this.swapZoom);

        const targetEx = this.exploded ? 1 : 0;
        this.explodeFactor = THREE.MathUtils.lerp(
          this.explodeFactor,
          targetEx,
          1 - Math.exp(-dt * 6.2),
        );

        const active = this.models[this.activeIndex - 1];
        if (active) {
          active.update(this.elapsed, dt, this.overdrive);
          for (let i = 0; i < active.parts.length; i++) {
            const p = active.parts[i];
            p.obj.position.copy(p.restPos).addScaledVector(p.explodeOffset, this.explodeFactor);
          }
        }

        if (!this.isDragging) {
          this.stage.rotation.y += dt * (0.18 + this.overdrive * 0.55) + this.rotVelY;
          this.stage.rotation.x += this.rotVelX;
        } else {
          this.stage.rotation.y += this.rotVelY;
          this.stage.rotation.x += this.rotVelX;
        }
        this.stage.rotation.x = THREE.MathUtils.clamp(this.stage.rotation.x, -0.95, 0.95);
        this.rotVelX *= 0.88;
        this.rotVelY *= 0.88;

        if (this.pulseProgress < 1) {
          this.pulseProgress = Math.min(1, this.pulseProgress + dt * 1.25);
          this.pulseRing.scale.setScalar(1.0 + this.pulseProgress * 8.5);
          (this.pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - this.pulseProgress) * 0.9;
        } else {
          (this.pulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }

      this.bloom.update(dt);
      this.bloom.render();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public captureFrame(): string {
    this.bloom.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.bloom.dispose();
    this.renderer.dispose();
  }
}
