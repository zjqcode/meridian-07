import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SoundEngine } from '../audio/SoundEngine';
import type { ArtStyleConfig } from '../styles/themes';
import { BloomPipeline } from './BloomPipeline';
import { CosmicEnvironment } from './CosmicEnvironment';
import { createBrushedMetalTextures, createVernierRingTexture } from './ProceduralTextures';
import { Chapter01Core } from './chapters/Chapter01Core';
import { Chapter02WaveField } from './chapters/Chapter02WaveField';
import { Chapter03Specimens } from './chapters/Chapter03Specimens';
import { Chapter04Particles } from './chapters/Chapter04Particles';
import { Chapter05Horizon } from './chapters/Chapter05Horizon';

export class ShaderLabScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bloom: BloomPipeline;
  private readonly cosmicEnv: CosmicEnvironment;
  private readonly accentLight: THREE.PointLight;

  public readonly ch1: Chapter01Core;
  public readonly ch2: Chapter02WaveField;
  public readonly ch3: Chapter03Specimens;
  public readonly ch4: Chapter04Particles;
  public readonly ch5: Chapter05Horizon;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2(0, 0);
  private readonly planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly hitPoint = new THREE.Vector3();

  private activeTab = 0;
  private pointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private isVisible = true;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;

  private readonly fpsEl = document.getElementById('lab-fps');
  private readonly chargeFillEl = document.getElementById('lab-charge-fill');
  private readonly sound: SoundEngine;

  constructor(canvas: HTMLCanvasElement, sound: SoundEngine) {
    this.sound = sound;
    const w = canvas.clientWidth || 960;
    const h = canvas.clientHeight || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene.background = new THREE.Color(0x060807);
    this.scene.fog = new THREE.FogExp2(0x060807, 0.012);

    this.cosmicEnv = new CosmicEnvironment(dpr, 140);
    this.scene.add(this.cosmicEnv.group);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xf5f8f6, 2.2);
    keyLight.position.set(5, 8, 6);
    this.scene.add(keyLight);

    this.accentLight = new THREE.PointLight(0x1eff36, 2.4, 24);
    this.accentLight.position.set(-4, 2, 4);
    this.scene.add(this.accentLight);

    this.camera = new THREE.PerspectiveCamera(42, w / Math.max(1, h), 0.1, 260);
    this.camera.position.set(0, 0, 8.6);

    this.bloom = new BloomPipeline(this.renderer, this.scene, this.camera, w, h, 0.44, 0.74);

    const metalMaps = createBrushedMetalTextures();
    const vernierTex = createVernierRingTexture();

    this.ch1 = new Chapter01Core(metalMaps, vernierTex, (intensity) => {
      this.sound.playPulse(intensity);
      this.bloom.pulseBloom(intensity * 0.7);
    });
    this.ch1.setCentered(true);
    this.ch1.setAccentHex(0x1eff36);

    this.ch2 = new Chapter02WaveField();
    this.ch2.group.position.set(0, 0, 0);
    this.ch2.setAccentHex(0x1eff36);
    this.ch2.group.visible = false;

    this.ch3 = new Chapter03Specimens();
    this.ch3.group.visible = false;

    this.ch4 = new Chapter04Particles(dpr);
    this.ch4.setLabOrigin();
    this.ch4.setAccentHex(0x1eff36);
    this.ch4.group.visible = false;

    this.ch5 = new Chapter05Horizon(metalMaps, vernierTex);
    this.ch5.group.visible = false;

    this.scene.add(
      this.ch1.group,
      this.ch2.group,
      this.ch3.group,
      this.ch4.group,
      this.ch5.group,
    );

    this.bindCanvas(canvas);

    const ro = new ResizeObserver(() => {
      const nw = canvas.clientWidth || 960;
      const nh = canvas.clientHeight || 520;
      const ndpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(ndpr);
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / Math.max(1, nh);
      this.camera.updateProjectionMatrix();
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

  public setStyle(cfg: ArtStyleConfig): void {
    this.scene.background = new THREE.Color(cfg.sceneBgHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(cfg.sceneBgHex);
    this.bloom.setLightMode(cfg.isLight);
    this.cosmicEnv.setStyle(cfg);
    this.accentLight.color.setHex(cfg.accentHex);

    this.ch1.setStyle(cfg);
    this.ch2.setStyle(cfg);
    this.ch3.setStyle(cfg);
    this.ch4.setStyle(cfg);
    this.ch5.setStyle(cfg);
  }

  public setTab(tab: number): void {
    this.activeTab = tab;
    this.ch1.group.visible = tab === 0;
    this.ch2.group.visible = tab === 1;
    this.ch3.group.visible = tab === 2;
    this.ch4.group.visible = tab === 3;
    this.ch5.group.visible = tab === 4;

    if (tab === 0) {
      this.camera.position.set(0, 0, 8.6);
    } else if (tab === 1) {
      this.camera.position.set(0, 5.4, 9.6);
    } else if (tab === 2) {
      this.camera.position.set(0, 0.2, 8.4);
    } else if (tab === 3) {
      this.camera.position.set(0, 0, 10.6);
    } else {
      this.camera.position.set(0, 0.2, 9.8);
    }
    this.camera.lookAt(0, 0, 0);
  }

  private bindCanvas(canvas: HTMLCanvasElement): void {
    const updateNDC = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      this.pointerNDC.set(nx, ny);
    };

    canvas.addEventListener('pointermove', (e) => {
      updateNDC(e);
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.activeTab === 1) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObject(this.ch2.hitMesh, false);
        if (hits.length > 0) {
          this.ch2.injectRipple(hits[0].point, 0.28, true);
        }
      } else if (this.pointerDown && this.activeTab === 2) {
        this.ch3.rotateByDrag(dx, dy);
      }
    });

    canvas.addEventListener('pointerdown', (e) => {
      updateNDC(e);
      this.pointerDown = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.activeTab === 0) {
        this.ch1.startCharge();
      } else if (this.activeTab === 1) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObject(this.ch2.hitMesh, false);
        if (hits.length > 0) {
          this.ch2.injectRipple(hits[0].point, 0.95, false);
          this.sound.playPulse(0.65);
        }
      } else if (this.activeTab === 2) {
        this.ch3.setDragging(true);
      }
    });

    window.addEventListener('pointerup', () => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      this.ch3.setDragging(false);
      if (this.activeTab === 0) {
        this.ch1.releaseCharge();
      }
    });
  }

  private start(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      if (!this.isVisible) return;

      this.elapsed += dt;
      this.cosmicEnv.update(this.elapsed);
      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.45) {
        if (this.fpsEl) this.fpsEl.textContent = `${Math.round(this.fpsFrames / this.fpsAccum)} FPS`;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (this.activeTab === 0) {
        this.ch1.update(this.elapsed, dt, this.pointerNDC);
        if (this.chargeFillEl) {
          this.chargeFillEl.style.width = `${(this.ch1.getChargeLevel() * 100).toFixed(1)}%`;
        }
      } else if (this.activeTab === 1) {
        this.ch2.update(this.elapsed, dt);
      } else if (this.activeTab === 2) {
        this.ch3.update(this.elapsed, dt);
      } else if (this.activeTab === 3) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hit = this.raycaster.ray.intersectPlane(this.planeZ0, this.hitPoint);
        this.ch4.setCursorWorld(hit, this.pointerDown);
        this.ch4.update(this.elapsed, dt);
      } else {
        this.ch5.update(this.elapsed, dt);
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
