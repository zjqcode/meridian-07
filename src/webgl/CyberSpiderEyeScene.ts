import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArtStyleConfig } from '../styles/themes';

interface LegJoints {
  root: THREE.Group;
  femur: THREE.Group;
  tibia: THREE.Group;
  side: number; // -1 left, +1 right
  index: number; // 0..3 front to back
  baseYaw: number;
}

/**
 * Generates high-resolution stylized cyber-eyeball textures:
 * - Bionic mode: porcelain-white sclera + crimson capillary circuits + deep teal/cyber-green iris
 * - Mech mode: anodized dark carbon sclera + neon-green circuit traces + luminous iris
 */
function createEyeballTexture(
  darkMech: boolean,
  accentHexCss = '#2B8CFF',
  secondaryHexCss = '#5CF2FF',
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Sclera base
  ctx.fillStyle = darkMech ? '#0b1018' : '#f3f6fb';
  ctx.fillRect(0, 0, w, h);

  // Stylized bold cyber-vein branches radiating around the iris perimeter
  ctx.strokeStyle = darkMech ? accentHexCss : '#e62238';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const veinAngles = [-0.48, -0.26, -0.05, 0.16, 0.38, 2.75, 2.98, 3.2, 3.45, -2.6, -1.9, -1.3];
  for (let i = 0; i < veinAngles.length; i++) {
    const baseA = veinAngles[i];
    ctx.lineWidth = 3.2 + (i % 3) * 1.4;
    ctx.beginPath();
    let x = cx + Math.cos(baseA) * 76;
    let y = cy + Math.sin(baseA) * 76;
    ctx.moveTo(x, y);
    for (let step = 1; step <= 4; step++) {
      const jitter = Math.sin(i * 7.3 + step * 3.1) * 0.28;
      const dist = 76 + step * 34;
      x = cx + Math.cos(baseA + jitter) * dist;
      y = cy + Math.sin(baseA + jitter) * dist;
      ctx.lineTo(x, y);
      if (step === 2) {
        // Fork sub-branch
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = 2.2;
        ctx.moveTo(x, y);
        ctx.lineTo(
          x + Math.cos(baseA + jitter + 0.55) * 32,
          y + Math.sin(baseA + jitter + 0.55) * 32,
        );
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = 3.0;
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  // Deep Outer Iris Ring synced to dual-tone sci-fi accent
  const irisR = 88;
  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, irisR);
  grad.addColorStop(0, '#050c18');
  grad.addColorStop(0.45, darkMech ? '#0a2242' : '#082c46');
  grad.addColorStop(0.85, darkMech ? accentHexCss : '#0d3f5e');
  grad.addColorStop(1, '#041222');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Radial cyber-iris striations
  ctx.strokeStyle = secondaryHexCss;
  ctx.globalAlpha = darkMech ? 0.85 : 0.48;
  ctx.lineWidth = 1.6;
  for (let a = 0; a < 48; a++) {
    const ang = (a / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 32, cy + Math.sin(ang) * 32);
    ctx.lineTo(cx + Math.cos(ang) * (irisR - 8), cy + Math.sin(ang) * (irisR - 8));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Crisp pupil core + specular highlight catch
  ctx.fillStyle = '#040812';
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = accentHexCss;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 35, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class CyberSpiderEyeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;

  private readonly rigRoot = new THREE.Group();
  private readonly eyeballGroup = new THREE.Group();
  private readonly eyeballMesh: THREE.Mesh;
  private readonly corneaMesh: THREE.Mesh;
  private readonly upperLid: THREE.Mesh;
  private readonly lowerLid: THREE.Mesh;

  private readonly spiderGroup = new THREE.Group();
  private readonly legs: LegJoints[] = [];
  private readonly scanRing: THREE.Mesh;

  private bionicTex: THREE.CanvasTexture;
  private mechTex: THREE.CanvasTexture;
  private readonly bionicMat: THREE.MeshPhysicalMaterial;
  private readonly mechMat: THREE.MeshPhysicalMaterial;
  private readonly xrayMat: THREE.MeshBasicMaterial;
  private readonly spiderGreenMat: THREE.MeshStandardMaterial;
  private readonly spiderChromeMat: THREE.MeshStandardMaterial;
  private readonly spiderXrayMat: THREE.MeshBasicMaterial;
  private readonly spiderMeshes: THREE.Mesh[] = [];
  private readonly greenUnderLight: THREE.PointLight;

  private readonly pointer = new THREE.Vector2(0, 0);
  private readonly smoothPointer = new THREE.Vector2(0, 0);
  private readonly lookTarget = new THREE.Vector3(0, 0, 5);

  private blinkEnergy = 0;
  private scanProgress = 0;
  private scanActive = false;
  private isVisible = true;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private onScanCallback?: () => void;

  constructor(canvas: HTMLCanvasElement, onScan?: () => void) {
    this.onScanCallback = onScan;
    const w = canvas.clientWidth || 560;
    const h = canvas.clientHeight || 560;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.camera = new THREE.PerspectiveCamera(38, w / Math.max(1, h), 0.1, 40);
    this.camera.position.set(0, 0.25, 6.85);

    // Studio IBL reflections for glossy porcelain sclera + metallic spider limbs
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.78;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3, 5, 5);
    this.scene.add(keyLight);

    this.greenUnderLight = new THREE.PointLight(0x2b8cff, 3.2, 12);
    this.greenUnderLight.position.set(-2.5, 2.4, 2.5);
    this.scene.add(this.greenUnderLight);

    this.rigRoot.position.set(0, -0.26, 0);
    this.scene.add(this.rigRoot);
    this.rigRoot.add(this.eyeballGroup);

    // Materials & Textures
    this.bionicTex = createEyeballTexture(false);
    this.mechTex = createEyeballTexture(true);

    this.bionicMat = new THREE.MeshPhysicalMaterial({
      map: this.bionicTex,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    this.mechMat = new THREE.MeshPhysicalMaterial({
      map: this.mechTex,
      roughness: 0.25,
      metalness: 0.72,
      clearcoat: 0.6,
    });

    this.xrayMat = new THREE.MeshBasicMaterial({
      color: 0x2b8cff,
      wireframe: true,
      transparent: true,
      opacity: 0.52,
    });

    const sphereGeo = new THREE.SphereGeometry(1.36, 64, 64);
    this.eyeballMesh = new THREE.Mesh(sphereGeo, this.bionicMat);
    // Align u=0.5 of SphereGeometry directly toward +Z
    this.eyeballMesh.rotation.y = -Math.PI / 2;
    this.eyeballGroup.add(this.eyeballMesh);

    this.corneaMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.385, 48, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.12,
        roughness: 0.04,
        metalness: 0.0,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    );
    this.eyeballGroup.add(this.corneaMesh);

    // Mechanical Eyelid Shutters (for cyber-blink on click)
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0x0e1210,
      metalness: 0.9,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    this.upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(1.44, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      lidMat,
    );
    this.upperLid.rotation.x = -Math.PI * 0.65;
    this.rigRoot.add(this.upperLid);

    this.lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(1.44, 32, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
      lidMat,
    );
    this.lowerLid.rotation.x = Math.PI * 0.65;
    this.rigRoot.add(this.lowerLid);

    // ------------------------------------------------------------------
    // 8-Legged Articulated Neon-Green Mechanical Cyber-Spider
    // Perched atop the upper hemisphere of the eyeball!
    // ------------------------------------------------------------------
    this.spiderGreenMat = new THREE.MeshStandardMaterial({
      color: 0x1eff36,
      emissive: 0x0b6616,
      emissiveIntensity: 0.55,
      metalness: 0.42,
      roughness: 0.24,
    });
    this.spiderChromeMat = new THREE.MeshStandardMaterial({
      color: 0xdce6e0,
      metalness: 0.94,
      roughness: 0.18,
    });
    this.spiderXrayMat = new THREE.MeshBasicMaterial({
      color: 0x1eff36,
      wireframe: true,
    });

    this.spiderGroup.position.set(0, 1.24, 0.28);
    this.rigRoot.add(this.spiderGroup);

    // Sculpted Cephalothorax + Abdomen
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 20), this.spiderGreenMat);
    thorax.scale.set(1.05, 0.72, 1.15);
    this.registerSpiderMesh(thorax);
    this.spiderGroup.add(thorax);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 24), this.spiderGreenMat);
    abdomen.position.set(0, 0.14, -0.52);
    abdomen.scale.set(1.0, 0.85, 1.25);
    this.registerSpiderMesh(abdomen);
    this.spiderGroup.add(abdomen);

    // Twin Fangs facing forward over the iris
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 10), this.spiderGreenMat);
      fang.position.set(s * 0.11, -0.09, 0.24);
      fang.rotation.x = Math.PI * 0.82;
      this.registerSpiderMesh(fang);
      this.spiderGroup.add(fang);
    }

    // 8 Articulated 3-Segment Legs arching & gripping down onto the eyeball
    const legYawAngles = [0.62, 0.24, -0.18, -0.62];
    for (const side of [-1, 1]) {
      for (let idx = 0; idx < 4; idx++) {
        const root = new THREE.Group();
        const yaw = legYawAngles[idx];
        root.position.set(side * 0.2, 0.02, 0.12 - idx * 0.13);
        root.rotation.y = side * (Math.PI * 0.5 - yaw);
        this.spiderGroup.add(root);

        // Femur arching UP and OUT
        const femur = new THREE.Group();
        femur.rotation.z = 0.68; // arches upward
        root.add(femur);

        const femurMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.048, 0.72, 10),
          this.spiderGreenMat,
        );
        femurMesh.position.x = 0.36;
        femurMesh.rotation.z = -Math.PI / 2;
        this.registerSpiderMesh(femurMesh);
        femur.add(femurMesh);

        // Knee joint
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), this.spiderGreenMat);
        knee.position.x = 0.72;
        this.registerSpiderMesh(knee);
        femur.add(knee);

        // Tibia plunging DOWN toward the curved eyeball surface
        const tibia = new THREE.Group();
        tibia.position.x = 0.72;
        tibia.rotation.z = -1.78;
        femur.add(tibia);

        const tibiaMesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.04, 1.08, 10),
          this.spiderGreenMat,
        );
        tibiaMesh.position.x = 0.54;
        tibiaMesh.rotation.z = -Math.PI / 2;
        this.registerSpiderMesh(tibiaMesh);
        tibia.add(tibiaMesh);

        this.legs.push({ root, femur, tibia, side, index: idx, baseYaw: yaw });
      }
    }

    // Optical Lock-On Scan Ring (pulses outward on click)
    this.scanRing = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.62, 64),
      new THREE.MeshBasicMaterial({
        color: 0x1eff36,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.scanRing.position.z = 1.45;
    this.rigRoot.add(this.scanRing);

    // Events
    window.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const nx = THREE.MathUtils.clamp((e.clientX - cx) / (window.innerWidth * 0.48), -1, 1);
      const ny = THREE.MathUtils.clamp(-(e.clientY - cy) / (window.innerHeight * 0.48), -1, 1);
      this.pointer.set(nx, ny);
    });

    canvas.addEventListener('pointerdown', () => {
      this.triggerScanBlink();
    });

    const ro = new ResizeObserver(() => {
      const nw = canvas.clientWidth || 560;
      const nh = canvas.clientHeight || 560;
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / Math.max(1, nh);
      this.camera.updateProjectionMatrix();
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

  private registerSpiderMesh(mesh: THREE.Mesh): void {
    this.spiderMeshes.push(mesh);
  }

  public setMode(mode: number): void {
    if (mode === 0) {
      this.eyeballMesh.material = this.bionicMat;
      this.corneaMesh.visible = true;
      this.spiderMeshes.forEach((m) => (m.material = this.spiderGreenMat));
    } else if (mode === 1) {
      this.eyeballMesh.material = this.mechMat;
      this.corneaMesh.visible = true;
      this.spiderMeshes.forEach((m) => (m.material = this.spiderChromeMat));
    } else {
      this.eyeballMesh.material = this.xrayMat;
      this.corneaMesh.visible = false;
      this.spiderMeshes.forEach((m) => (m.material = this.spiderXrayMat));
    }
  }

  public setStyle(cfg: ArtStyleConfig): void {
    this.spiderGreenMat.color.setHex(cfg.accentHex);
    this.spiderGreenMat.emissive.setHex(cfg.accentHex);
    this.spiderGreenMat.emissiveIntensity = 0.28;
    this.spiderXrayMat.color.setHex(cfg.secondaryHex);
    this.xrayMat.color.setHex(cfg.secondaryHex);
    this.greenUnderLight.color.setHex(cfg.accentHex);
    (this.scanRing.material as THREE.MeshBasicMaterial).color.setHex(cfg.secondaryHex);

    const oldBionic = this.bionicTex;
    const oldMech = this.mechTex;
    this.bionicTex = createEyeballTexture(false, cfg.accentCss, cfg.secondaryCss);
    this.mechTex = createEyeballTexture(true, cfg.accentCss, cfg.secondaryCss);
    this.bionicMat.map = this.bionicTex;
    this.bionicMat.needsUpdate = true;
    this.mechMat.map = this.mechTex;
    this.mechMat.needsUpdate = true;
    oldBionic.dispose();
    oldMech.dispose();
  }

  public triggerScanBlink(): void {
    this.blinkEnergy = 1.0;
    this.scanActive = true;
    this.scanProgress = 0;
    this.onScanCallback?.();
  }

  private start(): void {
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      if (!this.isVisible) return;

      this.elapsed += dt;
      this.smoothPointer.lerp(this.pointer, 1 - Math.exp(-dt * 9.5));

      // Eyeball tracks cursor in 3D space!
      this.lookTarget.set(this.smoothPointer.x * 2.8, this.smoothPointer.y * 2.4, 4.2);
      this.eyeballGroup.lookAt(this.lookTarget);

      // Subtle organic weight shift on entire rig + spider tracking
      this.spiderGroup.rotation.y = this.smoothPointer.x * 0.35;
      this.spiderGroup.rotation.x = -this.smoothPointer.y * 0.18 + Math.sin(this.elapsed * 2.4) * 0.03;

      // Blink shutter & spider recoil on click
      if (this.blinkEnergy > 0) {
        this.blinkEnergy = Math.max(0, this.blinkEnergy - dt * 4.2);
      }
      const shut = Math.sin(this.blinkEnergy * Math.PI);
      this.upperLid.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.65, -0.04, shut);
      this.lowerLid.rotation.x = THREE.MathUtils.lerp(Math.PI * 0.65, 0.04, shut);
      this.spiderGroup.position.y = 1.24 + shut * 0.12;

      // Expanding green scan ring
      if (this.scanActive) {
        this.scanProgress += dt * 1.9;
        const s = 0.55 + this.scanProgress * 1.1;
        this.scanRing.scale.setScalar(s);
        (this.scanRing.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          1 - this.scanProgress,
        );
        if (this.scanProgress >= 1) {
          this.scanActive = false;
          (this.scanRing.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }

      // Articulated 8-legged gait + cursor-reactive reach
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i];
        const phase = this.elapsed * 3.8 + leg.index * 1.2 + (leg.side > 0 ? Math.PI : 0);
        const reach = Math.sin(phase) * 0.08;
        const cursorBias = this.smoothPointer.x * leg.side * 0.12 + this.smoothPointer.y * 0.09;
        leg.femur.rotation.z = 0.68 + reach + cursorBias + shut * 0.28;
        leg.tibia.rotation.z = -1.78 - reach * 0.7 - shut * 0.2;
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public captureFrame(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
