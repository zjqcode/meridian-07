import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArtStyleConfig } from '../styles/themes';
import {
  applyStyleToSculptedBank,
  buildLeviathanArk,
  createSculptedMaterialBank,
  type SculptedMaterialBank,
  type SculptedModelInstance,
} from './FuturisticShipBuilder';

export class VoyageScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bank: SculptedMaterialBank;
  private readonly ship: SculptedModelInstance;
  private readonly anchor = new THREE.Group();
  private readonly rimLight: THREE.PointLight;
  private readonly fillLight: THREE.PointLight;

  private target = 0;
  private smooth = 0;
  private elapsed = 0;
  private isVisible = false;
  private rafId = 0;
  private lastTime = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.82;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xf4f8ff, 2.4);
    keyLight.position.set(7, 10, 9);
    this.scene.add(keyLight);

    this.rimLight = new THREE.PointLight(0x2b8cff, 5.5, 30);
    this.rimLight.position.set(-5, 2.5, 3);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.PointLight(0x5cf2ff, 2.6, 26);
    this.fillLight.position.set(5, -2.5, 4);
    this.scene.add(this.fillLight);

    this.camera = new THREE.PerspectiveCamera(35, w / Math.max(1, h), 0.1, 100);
    this.camera.position.set(0, 0.6, 11);
    this.camera.lookAt(0, 0, 0);

    this.bank = createSculptedMaterialBank();
    this.ship = buildLeviathanArk(this.bank);
    this.ship.group.scale.setScalar(0.62);
    this.ship.group.rotation.y = Math.PI * 0.5;
    this.anchor.add(this.ship.group);
    this.scene.add(this.anchor);

    const handleResize = () => {
      const nw = canvas.clientWidth || window.innerWidth;
      const nh = canvas.clientHeight || window.innerHeight;
      const ndpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(ndpr);
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / Math.max(1, nh);
      this.camera.updateProjectionMatrix();
      if (this.isVisible) {
        this.renderer.render(this.scene, this.camera);
      }
    };

    window.addEventListener('resize', handleResize);
    new ResizeObserver(handleResize).observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? false;
        if (this.isVisible) {
          this.lastTime = performance.now();
          this.renderer.render(this.scene, this.camera);
        }
      },
      { threshold: 0.01 },
    );
    io.observe(canvas);

    this.start();
  }

  public setProgress(p: number): void {
    this.target = THREE.MathUtils.clamp(p, 0, 1);
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.rimLight.color.setHex(cfg.accentHex);
    this.fillLight.color.setHex(cfg.secondaryHex);
    applyStyleToSculptedBank(this.bank, cfg);
  }

  private start(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      if (!this.isVisible) return;

      this.elapsed += dt;
      this.smooth += (this.target - this.smooth) * (1 - Math.exp(-dt * 6));

      this.anchor.rotation.set(
        this.smooth * Math.PI * 2,
        0.36 + Math.sin(this.smooth * Math.PI * 2) * 0.22,
        0.04,
      );
      this.anchor.position.y = Math.sin(this.elapsed * 0.8) * 0.06;
      const sc = 0.78 + 0.22 * Math.min(1, this.smooth * 5);
      this.anchor.scale.setScalar(sc);

      this.ship.update(this.elapsed, dt, 0);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
