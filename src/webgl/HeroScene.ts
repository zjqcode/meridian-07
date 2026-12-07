import gsap from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArtStyleConfig } from '../styles/themes';
import { BloomPipeline } from './BloomPipeline';
import {
  applyStyleToSculptedBank,
  buildLeviathanArk,
  createSculptedMaterialBank,
  type SculptedMaterialBank,
  type SculptedModelInstance,
} from './FuturisticShipBuilder';
import { RaymarchedBlackHole } from './RaymarchedBlackHole';

export class HeroScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bloom: BloomPipeline;

  private readonly blackHole: RaymarchedBlackHole;
  private readonly shipBank: SculptedMaterialBank;
  private readonly leviathan: SculptedModelInstance;
  private readonly shipAnchor = new THREE.Group();
  private readonly rimLight: THREE.PointLight;

  private readonly pointer = new THREE.Vector2(0, 0);
  private readonly smoothPointer = new THREE.Vector2(0, 0);
  private readonly camState = { z: 16.5, fov: 68, bhDist: 20.0 };
  private readonly exploreLayout = { offX: 0.22, offY: 0.06, shipX: 2.85, shipY: -1.62 };

  private exploreMode = false;
  private scrollMorph = 0;
  private isDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private exploreYaw = 0.28;
  private explorePitch = 0.24;

  private surgeEnergy = 0;
  private jetEnergy = 0;
  private isVisible = true;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement) {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene.background = new THREE.Color(0x050806);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xf5f8f6, 2.2);
    keyLight.position.set(8, 12, 8);
    this.scene.add(keyLight);

    this.rimLight = new THREE.PointLight(0x1eff36, 4.2, 32);
    this.rimLight.position.set(-4, 2, 2);
    this.scene.add(this.rimLight);

    this.camera = new THREE.PerspectiveCamera(46, w / Math.max(1, h), 0.1, 100);
    this.camera.position.set(0, 0, 8.8);

    this.bloom = new BloomPipeline(this.renderer, this.scene, this.camera, w, h, 0.48, 0.76);

    // 1. Real-Time GPU Raymarched Relativistic Black Hole Backdrop
    this.blackHole = new RaymarchedBlackHole(w, h, new THREE.Vector2(0.22, 0.06));
    this.scene.add(this.blackHole.mesh);

    // 2. Sculpted ARK-09 LEVIATHAN Quantum Starship banking across lower-right horizon
    this.shipBank = createSculptedMaterialBank();
    this.leviathan = buildLeviathanArk(this.shipBank);
    this.shipAnchor.position.set(2.85, -1.62, 0.2);
    this.shipAnchor.rotation.set(0.2, -0.58, 0.16);
    this.shipAnchor.scale.setScalar(0.68);
    this.shipAnchor.add(this.leviathan.group);
    this.scene.add(this.shipAnchor);

    window.addEventListener('pointermove', (e) => {
      this.pointer.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1,
      );
      if (this.exploreMode && this.isDragging) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.exploreYaw += dx * 0.007;
        this.explorePitch = THREE.MathUtils.clamp(this.explorePitch + dy * 0.005, -0.75, 1.05);
      }
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.exploreMode || e.button !== 0) return;
      this.isDragging = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const handleResize = () => {
      const nw = canvas.clientWidth || window.innerWidth;
      const nh = canvas.clientHeight || window.innerHeight;
      const ndpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(ndpr);
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / Math.max(1, nh);
      this.camera.updateProjectionMatrix();
      this.blackHole.resize(nw, nh);
      this.bloom.resize(nw, nh, ndpr);
      if (this.isVisible) {
        this.bloom.render();
      }
    };

    window.addEventListener('resize', handleResize);
    new ResizeObserver(handleResize).observe(canvas);

    const obs = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    obs.observe(canvas);

    this.start();
  }

  public prepareIntroWarp(): void {
    gsap.killTweensOf(this.camState);
    this.camState.z = 16.5;
    this.camState.fov = 74;
    this.camState.bhDist = 20.0;
    this.surgeEnergy = 0.6;
    this.jetEnergy = 0.7;
  }

  public triggerWarpFlight(): void {
    gsap.killTweensOf(this.camState);
    this.surgeEnergy = 1.4;
    this.jetEnergy = 1.1;
    this.leviathan.triggerShield?.();
    this.bloom.pulseBloom(1.0);

    gsap.to(this.camState, {
      z: 8.8,
      fov: 46,
      bhDist: 12.6,
      duration: 1.55,
      ease: 'expo.out',
      onUpdate: () => {
        this.camera.fov = this.camState.fov;
        this.camera.updateProjectionMatrix();
      },
    });
  }

  public triggerWordPulse(): void {
    this.triggerWarpJump();
  }

  public triggerWarpJump(): void {
    this.surgeEnergy = 1.65;
    this.jetEnergy = 1.35;
    this.leviathan.triggerShield?.();
    this.bloom.pulseBloom(1.15);

    gsap.killTweensOf(this.camState);
    gsap
      .timeline()
      .to(this.camState, {
        fov: 62,
        bhDist: 10.6,
        duration: 0.45,
        ease: 'power3.out',
        onUpdate: () => {
          this.camera.fov = this.camState.fov;
          this.camera.updateProjectionMatrix();
        },
      })
      .to(this.camState, {
        fov: 46,
        bhDist: 12.6,
        duration: 1.35,
        ease: 'expo.out',
        onUpdate: () => {
          this.camera.fov = this.camState.fov;
          this.camera.updateProjectionMatrix();
        },
      });
  }

  public setScrollMorph(m: number): void {
    this.scrollMorph = THREE.MathUtils.clamp(m, 0, 1);
  }

  public setExploreFullscreen(active: boolean): void {
    this.exploreMode = active;
    if (active) {
      this.exploreYaw = 0.28;
      this.explorePitch = 0.24;
    }
    gsap.killTweensOf(this.exploreLayout);
    gsap.to(this.exploreLayout, {
      offX: active ? 0 : 0.22,
      offY: active ? 0.02 : 0.06,
      shipX: active ? 1.45 : 2.85,
      shipY: active ? -1.45 : -1.62,
      duration: 0.65,
      ease: 'power3.out',
    });
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.scene.background = new THREE.Color(cfg.sceneBgHex);
    this.bloom.setLightMode(cfg.isLight);
    this.rimLight.color.setHex(cfg.accentHex);
    this.blackHole.setStyle(cfg);
    applyStyleToSculptedBank(this.shipBank, cfg);
  }

  private start(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      if (!this.isVisible) return;

      this.elapsed += dt;
      this.surgeEnergy = Math.max(0, this.surgeEnergy - dt * 0.92);
      this.jetEnergy = Math.max(0, this.jetEnergy - dt * 0.65);

      this.smoothPointer.lerp(this.pointer, 1 - Math.exp(-dt * 5.0));

      const m = this.exploreMode ? 0 : this.scrollMorph;

      // Live Raymarched Black Hole orbit + relativistic surge + scroll morph
      this.blackHole.uniforms.uTime.value = this.elapsed;
      this.blackHole.uniforms.uScreenOffset.value.set(
        THREE.MathUtils.lerp(this.exploreLayout.offX, -0.22, m),
        THREE.MathUtils.lerp(this.exploreLayout.offY, 0.0, m),
      );
      this.blackHole.uniforms.uYaw.value = this.exploreMode
        ? this.exploreYaw
        : 0.28 + this.smoothPointer.x * 0.45;
      this.blackHole.uniforms.uPitch.value = this.exploreMode
        ? this.explorePitch
        : 0.24 + this.smoothPointer.y * 0.26;
      this.blackHole.uniforms.uCamDist.value = this.camState.bhDist * (1 - 0.18 * m);
      this.blackHole.uniforms.uSurge.value = this.surgeEnergy;
      this.blackHole.uniforms.uJet.value = this.jetEnergy;

      // Foreground sculpted Leviathan banking & engines + scroll morph
      this.leviathan.update(this.elapsed, dt, this.surgeEnergy);
      this.shipAnchor.position.x = THREE.MathUtils.lerp(this.exploreLayout.shipX, -1.7, m);
      this.shipAnchor.position.y =
        THREE.MathUtils.lerp(this.exploreLayout.shipY, -1.25, m) +
        Math.sin(this.elapsed * 1.1) * 0.08 +
        this.smoothPointer.y * 0.14;
      this.shipAnchor.scale.setScalar(0.68 * (1 - 0.25 * m));
      this.shipAnchor.rotation.z = 0.16 - this.smoothPointer.x * 0.14;

      this.camera.position.set(this.smoothPointer.x * 0.35, this.smoothPointer.y * 0.22, this.camState.z);
      this.camera.lookAt(0, 0, 0);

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
