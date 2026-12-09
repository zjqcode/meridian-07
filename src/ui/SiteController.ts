import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { IntroSequence } from '../animations/IntroSequence';
import type { SoundEngine } from '../audio/SoundEngine';
import { ART_STYLES, type ArtStyleConfig, type StyleId } from '../styles/themes';
import { ARTIFACTS, SPECIMENS, WORKS_DATA } from '../types';
import type { ArtifactGalleryScene } from '../webgl/ArtifactGalleryScene';
import type { CyberSpiderEyeScene } from '../webgl/CyberSpiderEyeScene';
import type { HeroScene } from '../webgl/HeroScene';
import type { OrbitalArchiveScene, OrbitalCallbacks, OrbitalCategory } from '../webgl/OrbitalArchiveScene';
import type { ShaderLabScene } from '../webgl/ShaderLabScene';
import type { VoyageScene } from '../webgl/VoyageScene';
import { CommandTerminal } from './CommandTerminal';
import { LightThread } from './LightThread';
import { MissionTelemetryDeck } from './MissionTelemetryDeck';
import { type FullscreenKey, PortalMenu } from './PortalMenu';
import { SnapshotStudio } from './SnapshotStudio';
import { splitChars } from './splitChars';

gsap.registerPlugin(ScrollTrigger);

const SECTOR_NAMES = [
  '01 HERO SINGULARITY',
  '02 BIONIC OPTICS',
  '03 3D SHADER LAB',
  '04 ORBITAL ARCHIVE',
  '05 FLEET COMMAND',
  '06 LAUNCH DECK',
];

export class SiteController {
  private readonly lenis: Lenis;
  private readonly intro: IntroSequence;
  private readonly sound: SoundEngine;
  private readonly heroScene: HeroScene;
  private eyeScene: CyberSpiderEyeScene | null = null;
  private eyePromise: Promise<CyberSpiderEyeScene> | null = null;
  private labScene: ShaderLabScene | null = null;
  private labPromise: Promise<ShaderLabScene> | null = null;
  private orbitalScene: OrbitalArchiveScene | null = null;
  private orbitalPromise: Promise<OrbitalArchiveScene> | null = null;
  private orbitalCallbacks?: OrbitalCallbacks;
  private galleryScene: ArtifactGalleryScene | null = null;
  private galleryPromise: Promise<ArtifactGalleryScene> | null = null;
  private gallerySelectHandler?: (idx: number) => void;
  private voyageScene: VoyageScene | null = null;
  private voyagePromise: Promise<VoyageScene> | null = null;
  private pendingVoyageProgress = 0;
  private activeStyleConfig: ArtStyleConfig = ART_STYLES.cobalt;
  private userToggledAudio = false;
  private audioUnlockCleanup: (() => void) | null = null;
  private audioPromptTimer = 0;
  private readonly lightThread: LightThread;
  private readonly snapshotStudio = new SnapshotStudio();
  private readonly missionDeck: MissionTelemetryDeck;
  private portalMenu!: PortalMenu;

  private activeFsKey: FullscreenKey | null = null;
  private activeFsEl: HTMLElement | null = null;

  private readonly marqueeTracks = Array.from(document.querySelectorAll<HTMLElement>('.marquee-row'));
  private marqueeOffsets = [0, -25, 0, -25];

  private isHoveringOrbit = false;
  private isDraggingOrbit = false;
  private orbitCursorMode: 'drag' | 'focus' | 'open' = 'drag';
  private previewTime = 0;
  private readonly eyeballStage = document.getElementById('eyeball-stage');
  private activeSectorIdx = 0;
  private measuredFps = 60;
  private fpsFrames = 0;
  private fpsLastTime = performance.now();

  private readonly drawer = document.getElementById('work-drawer')!;
  private readonly drawerCanvas = document.getElementById('drawer-canvas') as HTMLCanvasElement;
  private drawerWorkIdx = 0;

  private readonly scrollBar = document.getElementById('scroll-progress-bar')!;
  private readonly railPips = Array.from(document.querySelectorAll<HTMLElement>('.rail-pip'));
  private readonly sectionIds = ['sec-hero', 'sec-visual', 'sec-lab', 'sec-works', 'sec-gallery', 'sec-footer'];

  private readonly cursorDot = document.getElementById('cursor-dot')!;
  private readonly cursorRing = document.getElementById('cursor-ring')!;
  private readonly cursorLabel = document.getElementById('cursor-label')!;
  private curX = -100;
  private curY = -100;
  private targetX = -100;
  private targetY = -100;
  private cursorVisible = false;

  private activeAccentCss = '#2B8CFF';
  private activeSecondaryCss = '#5CF2FF';
  private activeBgCss = '#040814';
  private activeStyleCode = '01 COBALT // AZURE';

  constructor(
    intro: IntroSequence,
    sound: SoundEngine,
    heroScene: HeroScene,
  ) {
    this.intro = intro;
    this.sound = sound;
    this.heroScene = heroScene;

    this.lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    this.lenis.on('scroll', ScrollTrigger.update);

    this.lightThread = new LightThread(document.getElementById('smooth-wrapper')!);

    this.missionDeck = new MissionTelemetryDeck(
      this.sound,
      (selector) => this.lenis.scrollTo(selector, { duration: 1.1 }),
      () => this.triggerHyperOverdrive(),
    );

    this.bindHeaderAndStyleSwitcher();
    this.bindHeroInteractions();
    this.bindVisualSection();
    this.bindLabSection();
    this.bindWorksAndDrawer();
    this.bindGallerySection();
    this.bindSnapshotAndCommandDeck();
    this.bindContactModal();
    this.bindMagneticCursor();
    this.bindGlobalClickRipples();
    this.initScrollReveals();
    this.initHeroMorph();
    this.initVoyage();
    this.initOrbitalPortal();
    this.initLazyScenes();
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    this.applyArtStyle('cobalt', false);
    this.initAudioAutoStart();
    this.startLoop();
  }

  private ensureEyeScene(): Promise<CyberSpiderEyeScene> {
    if (this.eyeScene) return Promise.resolve(this.eyeScene);
    if (!this.eyePromise) {
      this.eyePromise = import('../webgl/CyberSpiderEyeScene').then(({ CyberSpiderEyeScene }) => {
        const canvas = document.getElementById('eyeball-canvas') as HTMLCanvasElement;
        const scene = new CyberSpiderEyeScene(canvas, () => this.sound.playPulse(0.55));
        scene.setStyle(this.activeStyleConfig);
        this.eyeScene = scene;
        return scene;
      });
    }
    return this.eyePromise;
  }

  private ensureVoyageScene(): Promise<VoyageScene> {
    if (this.voyageScene) return Promise.resolve(this.voyageScene);
    if (!this.voyagePromise) {
      this.voyagePromise = import('../webgl/VoyageScene').then(({ VoyageScene }) => {
        const canvas = document.getElementById('voyage-canvas') as HTMLCanvasElement;
        const scene = new VoyageScene(canvas);
        scene.setStyle(this.activeStyleConfig);
        scene.setProgress(this.pendingVoyageProgress);
        this.voyageScene = scene;
        return scene;
      });
    }
    return this.voyagePromise;
  }

  private ensureLabScene(): Promise<ShaderLabScene> {
    if (this.labScene) return Promise.resolve(this.labScene);
    if (!this.labPromise) {
      this.labPromise = import('../webgl/ShaderLabScene').then(({ ShaderLabScene }) => {
        const canvas = document.getElementById('lab-canvas') as HTMLCanvasElement;
        const scene = new ShaderLabScene(canvas, this.sound);
        scene.setStyle(this.activeStyleConfig);
        this.labScene = scene;
        return scene;
      });
    }
    return this.labPromise;
  }

  private ensureOrbitalScene(): Promise<OrbitalArchiveScene> {
    if (this.orbitalScene) return Promise.resolve(this.orbitalScene);
    if (!this.orbitalPromise) {
      this.orbitalPromise = import('../webgl/OrbitalArchiveScene').then(({ OrbitalArchiveScene }) => {
        const canvas = document.getElementById('orbital-canvas') as HTMLCanvasElement;
        const scene = new OrbitalArchiveScene(canvas, this.orbitalCallbacks);
        scene.setStyle(this.activeStyleConfig);
        this.orbitalScene = scene;
        return scene;
      });
    }
    return this.orbitalPromise;
  }

  private ensureGalleryScene(): Promise<ArtifactGalleryScene> {
    if (this.galleryScene) return Promise.resolve(this.galleryScene);
    if (!this.galleryPromise) {
      this.galleryPromise = import('../webgl/ArtifactGalleryScene').then(({ ArtifactGalleryScene }) => {
        const canvas = document.getElementById('gallery-canvas') as HTMLCanvasElement;
        const scene = new ArtifactGalleryScene(canvas);
        if (this.gallerySelectHandler) {
          (scene as unknown as { onSelectChange?: (i: number) => void }).onSelectChange = this.gallerySelectHandler;
        }
        scene.setStyle(this.activeStyleConfig);
        this.galleryScene = scene;
        return scene;
      });
    }
    return this.galleryPromise;
  }

  private initLazyScenes(): void {
    const loaders: Record<string, () => void> = {
      'sec-visual': () => void this.ensureEyeScene(),
      'sec-voyage': () => void this.ensureVoyageScene(),
      'sec-lab': () => void this.ensureLabScene(),
      'sec-works': () => void this.ensureOrbitalScene(),
      'sec-gallery': () => void this.ensureGalleryScene(),
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const fn = loaders[entry.target.id];
          if (fn) {
            fn();
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '650px 0px', threshold: 0.01 },
    );
    Object.keys(loaders).forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  public applyArtStyle(styleId: StyleId, animateWipe = true): void {
    const cfg = ART_STYLES[styleId];
    this.activeStyleConfig = cfg;
    this.activeAccentCss = cfg.accentCss;
    this.activeSecondaryCss = cfg.secondaryCss;
    this.activeBgCss = cfg.bgCss;
    this.activeStyleCode = cfg.code;

    const commit = () => {
      document.documentElement.setAttribute('data-style', styleId);
      document.querySelectorAll<HTMLButtonElement>('[data-style-pick]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.stylePick === styleId);
      });
      const badge = document.getElementById('hero-style-badge');
      if (badge) badge.textContent = cfg.code;

      this.heroScene.setStyle(cfg);
      this.sound.setStyle(styleId);
      this.voyageScene?.setStyle(cfg);
      this.eyeScene?.setStyle(cfg);
      this.labScene?.setStyle(cfg);
      this.orbitalScene?.setStyle(cfg);
      this.galleryScene?.setStyle(cfg);
      this.missionDeck.setPalette(cfg.accentCss, cfg.secondaryCss);
      this.portalMenu.setPalette(cfg.accentCss, cfg.secondaryCss, cfg.bgCss);
    };

    if (!animateWipe) {
      commit();
      return;
    }

    this.missionDeck.unlock('style');

    const wipe = document.getElementById('style-wipe');
    this.sound.playMorph();
    if (!wipe) {
      commit();
      return;
    }

    gsap.killTweensOf(wipe);
    gsap
      .timeline()
      .set(wipe, { transformOrigin: 'left center', scaleX: 0 })
      .to(wipe, { scaleX: 1, duration: 0.2, ease: 'power3.in' })
      .call(commit)
      .set(wipe, { transformOrigin: 'right center' })
      .to(wipe, { scaleX: 0, duration: 0.28, ease: 'power3.out' });
  }

  private bindHeaderAndStyleSwitcher(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-style-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn.dataset.stylePick as StyleId) || 'cobalt';
        this.applyArtStyle(id, true);
      });
    });

    const fxBtn = document.getElementById('btn-fx-scan')!;
    const scanOverlay = document.getElementById('fx-scanlines')!;
    fxBtn.addEventListener('click', () => {
      const on = scanOverlay.classList.toggle('is-active');
      fxBtn.classList.toggle('is-active', on);
      this.sound.playClick();
    });

    this.portalMenu = new PortalMenu({
      onNavigate: (target) => this.lenis.scrollTo(target, { duration: 1.1 }),
      onFullscreenTarget: (key) => this.enterFullscreen(key),
      onOpenChange: (open) => {
        if (open) this.lenis.stop();
        else this.lenis.start();
      },
      onReplay: () => this.intro.replay(),
      onOpenCmd: () => document.getElementById('btn-cmd-palette')?.click(),
      onOverdrive: () => this.triggerHyperOverdrive(),
      onClickSfx: () => this.sound.playClick(),
    });

    document.querySelectorAll<HTMLAnchorElement>('.rail-pip').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = link.getAttribute('href');
        this.portalMenu.close();
        if (target) {
          this.lenis.scrollTo(target, { duration: 1.1 });
        }
      });
    });

    document.getElementById('brand-top')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.portalMenu.close();
      this.lenis.scrollTo(0, { duration: 1.1 });
      this.sound.playClick();
    });

    const audioBtn = document.getElementById('btn-audio')!;
    audioBtn.addEventListener('click', async () => {
      this.userToggledAudio = true;
      this.clearAudioAwaiting();
      const on = await this.sound.toggle();
      this.syncAudioUI(on);
      this.missionDeck.showToast(on ? 'DEEP SPACE SCORE // ON [M]' : 'DEEP SPACE SCORE // MUTED');
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activeFsKey) this.exitFullscreen();
        this.portalMenu.close();
        this.missionDeck.close();
        this.closeContactModal();
        this.closeDrawer();
      } else if (e.key.toLowerCase() === 'm' && document.activeElement?.tagName !== 'INPUT') {
        audioBtn.click();
      }
    });
  }

  private clearAudioAwaiting(): void {
    document.getElementById('btn-audio')?.classList.remove('is-awaiting-audio');
    if (this.audioPromptTimer) {
      window.clearTimeout(this.audioPromptTimer);
      this.audioPromptTimer = 0;
    }
    this.audioUnlockCleanup?.();
    this.audioUnlockCleanup = null;
  }

  private initAudioAutoStart(): void {
    void this.sound.tryAutoStart().then((started) => {
      if (this.userToggledAudio) return;
      if (started) {
        this.syncAudioUI(true);
        this.clearAudioAwaiting();
        return;
      }

      document.getElementById('btn-audio')?.classList.add('is-awaiting-audio');

      let unlocking = false;
      const unlockOnGesture = async (e: Event) => {
        if (this.userToggledAudio || this.sound.isEnabled() || unlocking) return;
        if ((e.target as HTMLElement | null)?.closest('#btn-audio')) return;
        if (
          e instanceof KeyboardEvent &&
          (e.key.toLowerCase() === 'm' || e.metaKey || e.ctrlKey || e.altKey)
        ) {
          return;
        }
        unlocking = true;
        const active = await this.sound.ensureEnabled();
        unlocking = false;
        if (active && !this.userToggledAudio) {
          this.syncAudioUI(true);
          this.clearAudioAwaiting();
          this.missionDeck.showToast('DEEP SPACE SCORE // ON [M]');
        }
      };

      const events = ['pointerdown', 'keydown', 'touchstart', 'click'] as const;
      const opts: AddEventListenerOptions = { capture: true, passive: true };
      events.forEach((ev) => window.addEventListener(ev, unlockOnGesture, opts));
      this.audioUnlockCleanup = () => {
        events.forEach((ev) => window.removeEventListener(ev, unlockOnGesture, opts));
      };

      this.audioPromptTimer = window.setTimeout(() => {
        if (!this.sound.isEnabled() && !this.userToggledAudio) {
          this.missionDeck.showToast('CLICK ANYWHERE OR PRESS [M] // 开启深空原声');
        }
      }, 2350);
    });
  }

  private syncAudioUI(on: boolean): void {
    const btn = document.getElementById('btn-audio');
    btn?.classList.toggle('is-active', on);
    if (on) btn?.classList.remove('is-awaiting-audio');
    document.getElementById('audio-eq')?.classList.toggle('is-on', on);
  }

  private bindHeroInteractions(): void {
    const hero = document.getElementById('sec-hero')!;

    window.addEventListener('pointermove', (e) => {
      const rx = (e.clientX / window.innerWidth) * 100;
      const ry = (e.clientY / window.innerHeight) * 100;
      hero.style.setProperty('--mx', `${rx.toFixed(1)}%`);
      hero.style.setProperty('--my', `${ry.toFixed(1)}%`);
    });

    document.querySelectorAll<HTMLElement>('[data-hover-word]').forEach((w) => {
      w.addEventListener('mouseenter', () => this.sound.playClick());
      w.addEventListener('click', () => {
        this.heroScene.triggerWordPulse();
        this.sound.playPulse(0.75);
      });
    });

    document.querySelector('.scroll-beacon')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.lenis.scrollTo('#sec-visual', { duration: 1.2 });
    });

    document.getElementById('btn-hero-warp')?.addEventListener('click', () => {
      this.heroScene.triggerWarpJump();
      this.sound.playPulse(1.1);
      this.missionDeck.unlock('warp');
    });
    document.getElementById('btn-hero-replay')?.addEventListener('click', () => this.intro.replay());
    document.getElementById('btn-footer-replay')?.addEventListener('click', () => this.intro.replay());
    document.getElementById('btn-footer-top')?.addEventListener('click', () => {
      this.lenis.scrollTo(0, { duration: 1.2 });
      this.sound.playClick();
    });
  }

  private bindVisualSection(): void {
    const modeBtns = document.querySelectorAll<HTMLButtonElement>('[data-eye-mode]');
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        modeBtns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        void this.ensureEyeScene().then((scene) => {
          scene.setMode(Number(btn.dataset.eyeMode || 0));
          scene.triggerScanBlink();
        });
        this.missionDeck.unlock('optic');
      });
    });

    document.getElementById('eyeball-canvas')?.addEventListener('pointerdown', () => {
      this.missionDeck.unlock('optic');
    });
  }

  private bindLabSection(): void {
    const tabs = document.querySelectorAll<HTMLButtonElement>('[data-lab-tab]');
    const ctrls = document.querySelectorAll<HTMLElement>('[data-lab-ctrl]');
    const hintEl = document.getElementById('lab-hint');
    const modeLbl = document.getElementById('lab-mode-label')!;

    const hints = [
      '按住画布蓄能 · 释放触发谐波冲击波',
      '指针划过液面激起波纹 · 点击投放声学探针',
      '拖拽旋转三维晶体标本 · 点击物理拆解观察内部结构',
      '划过 28,000 粒子产生磁斥/引力漩涡',
      '点击发射信号张开 12 片光圈并发射法线体积光束',
    ];
    const labels = [
      'DYSON REACTOR CORE',
      'INTERFEROMETRIC WAVE BASIN',
      'MECH ARCHIVE VAULT',
      'PHOTON 28K COLLIDER',
      'HORIZON CANNON 12',
    ];

    const switchLabTab = (idx: number) => {
      tabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));
      ctrls.forEach((c, i) => c.classList.toggle('is-active', i === idx));
      if (hintEl) hintEl.textContent = hints[idx];
      modeLbl.textContent = labels[idx];
      void this.ensureLabScene().then((scene) => scene.setTab(idx));
      this.sound.playClick();
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        switchLabTab(Number(tab.dataset.labTab || 0));
        this.missionDeck.unlock('lab');
      });
    });

    // Tab 0: Gyro Core
    document.getElementById('btn-lab-pulse')?.addEventListener('click', () => {
      void this.ensureLabScene().then((scene) => scene.ch1.firePulse(1.0));
      this.missionDeck.unlock('lab');
    });

    // Tab 1: Wave Basin
    const waveBtns = document.querySelectorAll<HTMLButtonElement>('[data-wave-mode]');
    waveBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        waveBtns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        void this.ensureLabScene().then((scene) => scene.ch2.setMode(Number(btn.dataset.waveMode || 0)));
        this.sound.playClick();
      });
    });

    const gainSlider = document.getElementById('lab-gain') as HTMLInputElement | null;
    const gainVal = document.getElementById('lab-gain-val');
    gainSlider?.addEventListener('input', () => {
      const v = Number(gainSlider.value);
      void this.ensureLabScene().then((scene) => scene.ch2.setGain(v));
      if (gainVal) gainVal.textContent = v.toFixed(2);
    });

    document.getElementById('btn-lab-probe')?.addEventListener('click', () => {
      void this.ensureLabScene().then((scene) => scene.ch2.dropCenterProbe());
      this.sound.playPulse(0.7);
      this.missionDeck.unlock('lab');
    });

    // Tab 2: Cryo Vault (4 Specimens + Explode)
    const specBtns = document.querySelectorAll<HTMLButtonElement>('[data-specimen]');
    const specIdx = document.getElementById('lab-spec-idx');
    const specTemp = document.getElementById('lab-spec-temp');
    const specMass = document.getElementById('lab-spec-mass');
    specBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.specimen || 0);
        specBtns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        void this.ensureLabScene().then((scene) => scene.ch3.setSpecimen(id));
        const spec = SPECIMENS[id];
        if (specIdx) specIdx.textContent = spec.idx;
        if (specTemp) specTemp.textContent = spec.temp;
        if (specMass) specMass.textContent = spec.mass;
        this.sound.playClick();
      });
    });

    const explodeBtn = document.getElementById('btn-lab-explode')!;
    explodeBtn.addEventListener('click', () => {
      void this.ensureLabScene().then((scene) => {
        const ex = scene.ch3.toggleExplode();
        explodeBtn.classList.toggle('is-active', ex);
      });
      this.sound.playMorph();
    });

    // Tab 3: Photon 28K
    const formBtns = document.querySelectorAll<HTMLButtonElement>('[data-formation]');
    formBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        formBtns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        void this.ensureLabScene().then((scene) => scene.ch4.setFormation(Number(btn.dataset.formation || 0)));
        this.sound.playMorph();
      });
    });

    const polBtn = document.getElementById('btn-lab-polarity')!;
    polBtn.addEventListener('click', () => {
      void this.ensureLabScene().then((scene) => {
        const p = scene.ch4.togglePolarity();
        polBtn.textContent = p > 0 ? '[FIELD: REPEL]' : '[FIELD: ATTRACT]';
        polBtn.classList.toggle('is-active', p < 0);
      });
      this.sound.playClick();
    });

    // Tab 4: Horizon Iris 12
    const beamState = document.getElementById('lab-beam-state');
    document.getElementById('btn-lab-transmit')?.addEventListener('click', () => {
      void this.ensureLabScene().then((scene) => scene.ch5.triggerTransmit());
      this.sound.playPulse(1.1);
      if (beamState) {
        beamState.textContent = 'UPLINK ACTIVE';
        setTimeout(() => {
          beamState.textContent = 'STANDBY';
        }, 2200);
      }
    });

    document.getElementById('btn-drawer-lab')?.addEventListener('click', () => {
      const item = WORKS_DATA[this.drawerWorkIdx];
      this.closeDrawer();
      switchLabTab(item.labTab);
      this.lenis.scrollTo('#sec-lab', { duration: 1.1 });
    });
  }

  private bindGallerySection(): void {
    const idxBtns = document.querySelectorAll<HTMLButtonElement>('[data-gal-idx]');
    const bhCtrl = document.getElementById('gal-bh-ctrl')!;
    const shipCtrl = document.getElementById('gal-ship-ctrl')!;
    const hintEl = document.getElementById('gal-hint');

    const updateGalleryUI = (idx: number) => {
      const art = ARTIFACTS[idx];
      document.getElementById('gal-code')!.textContent = art.code;
      document.getElementById('gal-name')!.textContent = art.name;
      document.getElementById('gal-cn')!.textContent = art.cnName;
      document.getElementById('gal-mass')!.textContent = art.mass;
      document.getElementById('gal-temp')!.textContent = art.temp;
      document.getElementById('gal-cls')!.textContent = art.cls;
      idxBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));

      const isBH = idx === 0;
      bhCtrl.classList.toggle('is-active', isBH);
      shipCtrl.classList.toggle('is-active', !isBH);
      if (hintEl) {
        hintEl.textContent = isBH
          ? '360° 拖拽环绕黑洞 · 观察背面吸积盘被引力弯曲成上下光弧'
          : '360° 拖拽环绕未来巨构 · 观察微窗灯海、悬浮机翼与护航舰队尺度';
      }
    };

    this.gallerySelectHandler = (idx: number) => {
      updateGalleryUI(idx);
      this.sound.playClick();
    };

    idxBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.galIdx || 0);
        void this.ensureGalleryScene().then((scene) => scene.selectArtifact(idx));
      });
    });

    document.getElementById('btn-gal-prev')?.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => scene.stepArtifact(-1));
    });
    document.getElementById('btn-gal-next')?.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => scene.stepArtifact(1));
    });

    const massInput = document.getElementById('bh-mass') as HTMLInputElement | null;
    const massVal = document.getElementById('bh-mass-val');
    massInput?.addEventListener('input', () => {
      const v = Number(massInput.value);
      void this.ensureGalleryScene().then((scene) => scene.setBlackHoleMass(v));
      if (massVal) massVal.textContent = v.toFixed(2);
    });

    const spinInput = document.getElementById('bh-spin') as HTMLInputElement | null;
    const spinVal = document.getElementById('bh-spin-val');
    spinInput?.addEventListener('input', () => {
      const v = Number(spinInput.value);
      void this.ensureGalleryScene().then((scene) => scene.setBlackHoleSpin(v));
      if (spinVal) spinVal.textContent = v.toFixed(2);
    });

    const jetsBtn = document.getElementById('btn-gal-jets')!;
    jetsBtn.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => {
        const on = scene.toggleQuasarJets();
        jetsBtn.classList.toggle('is-active', on);
      });
      this.sound.playPulse(0.95);
      this.missionDeck.unlock('blackhole');
    });

    const galExplode = document.getElementById('btn-gal-explode')!;
    galExplode.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => {
        const ex = scene.toggleExplode();
        galExplode.classList.toggle('is-active', ex);
      });
      this.sound.playMorph();
    });

    document.getElementById('btn-gal-shield')?.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => scene.triggerShieldOrIgnite());
      this.sound.playPulse(0.85);
    });

    const galHolo = document.getElementById('btn-gal-holo')!;
    galHolo.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => {
        const h = scene.toggleHolo();
        galHolo.classList.toggle('is-active', h);
      });
      this.sound.playClick();
    });

    document.getElementById('btn-gal-pulse')?.addEventListener('click', () => {
      void this.ensureGalleryScene().then((scene) => scene.triggerPulse());
      this.sound.playPulse(1.05);
      this.missionDeck.unlock('blackhole');
    });
  }

  private bindSnapshotAndCommandDeck(): void {
    const takeShot = async (target: 'hero' | 'eye' | 'lab' | 'orbital' | 'gallery') => {
      this.sound.playShutter();
      if (target === 'hero') {
        this.snapshotStudio.capture(this.heroScene.captureFrame(), 'HERO // GARGANTUA + LEVIATHAN', this.activeStyleCode, this.activeAccentCss, this.activeSecondaryCss, this.activeBgCss);
      } else if (target === 'eye') {
        const scene = await this.ensureEyeScene();
        this.snapshotStudio.capture(scene.captureFrame(), 'VISUAL FIRST // BIONIC OPTIC', this.activeStyleCode, this.activeAccentCss, this.activeSecondaryCss, this.activeBgCss);
      } else if (target === 'lab') {
        const scene = await this.ensureLabScene();
        const title = document.getElementById('lab-mode-label')?.textContent || '3D SHADER LAB';
        this.snapshotStudio.capture(scene.captureFrame(), `3D LAB // ${title}`, this.activeStyleCode, this.activeAccentCss, this.activeSecondaryCss, this.activeBgCss);
      } else if (target === 'orbital') {
        const scene = await this.ensureOrbitalScene();
        const title = document.getElementById('orbital-active-title')?.textContent || 'ORBITAL ARCHIVE';
        this.snapshotStudio.capture(scene.captureFrame(), `ORBITAL // ${title}`, this.activeStyleCode, this.activeAccentCss, this.activeSecondaryCss, this.activeBgCss);
      } else {
        const scene = await this.ensureGalleryScene();
        const title = document.getElementById('gal-name')?.textContent || 'BLACK HOLE';
        this.snapshotStudio.capture(scene.captureFrame(), `SINGULARITY // ${title}`, this.activeStyleCode, this.activeAccentCss, this.activeSecondaryCss, this.activeBgCss);
      }
      this.missionDeck.showToast(`OPTICAL CAPTURE READY // ${target.toUpperCase()}`);
    };

    document.getElementById('btn-snap-lab')?.addEventListener('click', () => void takeShot('lab'));
    document.getElementById('btn-snap-orbital')?.addEventListener('click', () => void takeShot('orbital'));
    document.getElementById('btn-snap-gallery')?.addEventListener('click', () => void takeShot('gallery'));

    document.querySelectorAll<HTMLButtonElement>('[data-fs-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.fsTarget as FullscreenKey | undefined;
        if (key) this.enterFullscreen(key);
      });
    });

    document.getElementById('btn-fs-exit')?.addEventListener('click', () => this.exitFullscreen());
    document.getElementById('btn-fs-snap')?.addEventListener('click', () => {
      if (this.activeFsKey === 'hero') void takeShot('hero');
      else if (this.activeFsKey === 'visual') void takeShot('eye');
      else if (this.activeFsKey === 'lab') void takeShot('lab');
      else if (this.activeFsKey === 'orbital') void takeShot('orbital');
      else if (this.activeFsKey === 'gallery') void takeShot('gallery');
    });

    const snapCurrent = () => {
      const idx = this.activeSectorIdx;
      if (idx === 0) void takeShot('hero');
      else if (idx === 1) void takeShot('eye');
      else if (idx === 2) void takeShot('lab');
      else if (idx === 3) void takeShot('orbital');
      else void takeShot('gallery');
    };

    const fullscreenCurrent = () => {
      const map: FullscreenKey[] = ['hero', 'visual', 'lab', 'orbital', 'gallery'];
      const key = map[Math.min(this.activeSectorIdx, map.length - 1)] || 'hero';
      this.enterFullscreen(key);
    };

    new CommandTerminal(
      [
        { id: 'fullscreen', group: 'EXPLORE', label: 'ENTER IMMERSIVE FULLSCREEN // 全屏探索当前模块', hint: '[⛶]', keywords: 'fullscreen full explore 全屏 探索', run: () => fullscreenCurrent() },
        { id: 'overdrive', group: 'SYSTEM', label: 'LAUNCH HYPER-OVERDRIVE // 全站超频联动', hint: 'ALL CORES', keywords: 'overdrive boost sync pulse 过载 超频', run: () => this.triggerHyperOverdrive() },
        { id: 'snap', group: 'OPTICS', label: 'CAPTURE 3D SNAPSHOT // 拍摄当前立体画面', hint: '[SNAP]', keywords: 'snap photo capture png 截图 拍照', run: () => snapCurrent() },
        { id: 'deck', group: 'SYSTEM', label: 'OPEN SYNTH & MISSION DECK // 声画与任务台', hint: '0/6', keywords: 'synth audio mission telemetry 合成器 任务', run: () => this.missionDeck.toggle(true) },
        { id: 'warp', group: 'HERO', label: 'TRIGGER WARP JUMP // 曲率跃迁', hint: 'SEC 01', keywords: 'warp jump hero 跃迁', run: () => { this.lenis.scrollTo('#sec-hero', { duration: 0.9 }); this.heroScene.triggerWarpJump(); this.missionDeck.unlock('warp'); } },
        { id: 'jets', group: 'SINGULARITY', label: 'IGNITE QUASAR JETS // 类星体喷流', hint: 'SEC 05', keywords: 'black hole jets 黑洞 喷流', run: () => { this.lenis.scrollTo('#sec-gallery', { duration: 0.9 }); void this.ensureGalleryScene().then((s) => { s.selectArtifact(0); s.toggleQuasarJets(); }); this.missionDeck.unlock('blackhole'); } },
        { id: 'zero-g', group: 'ORBITAL', label: 'TOGGLE ZERO GRAVITY // 切换星环重力模式', hint: 'SEC 04', keywords: 'orbital gravity ring 星环 重力', run: () => { this.lenis.scrollTo('#sec-works', { duration: 0.9 }); document.getElementById('btn-zero-gravity')?.click(); } },
        { id: 'st-cobalt', group: 'THEME', label: 'STYLE: 01 COBALT // 深海钴蓝+冰青', hint: 'BLUE', keywords: 'cobalt blue style theme 钴蓝', run: () => this.applyArtStyle('cobalt', true) },
        { id: 'st-eclipse', group: 'THEME', label: 'STYLE: 02 ECLIPSE // 烈焰日蚀橙+离子蓝', hint: 'ORANGE', keywords: 'eclipse orange style theme 日蚀 橙色', run: () => this.applyArtStyle('eclipse', true) },
        { id: 'st-acid', group: 'THEME', label: 'STYLE: 03 ACID // 赛博电光绿+紫外紫', hint: 'GREEN', keywords: 'acid green style theme 绿色', run: () => this.applyArtStyle('acid', true) },
        { id: 'st-nebula', group: 'THEME', label: 'STYLE: 04 NEBULA // 量子霓虹紫+激光青', hint: 'VIOLET', keywords: 'nebula violet purple style theme 紫色', run: () => this.applyArtStyle('nebula', true) },
        { id: 'nav-lab', group: 'NAV', label: 'JUMP TO 03 // REALTIME 3D LAB', hint: '#sec-lab', keywords: 'lab wave gyro shader 实验舱', run: () => this.lenis.scrollTo('#sec-lab', { duration: 1.0 }) },
        { id: 'nav-works', group: 'NAV', label: 'JUMP TO 04 // ORBITAL ARCHIVE', hint: '#sec-works', keywords: 'orbital works gallery archive 星环', run: () => this.lenis.scrollTo('#sec-works', { duration: 1.0 }) },
        { id: 'nav-gal', group: 'NAV', label: 'JUMP TO 05 // SINGULARITY & FLEET', hint: '#sec-gallery', keywords: 'gallery blackhole ship 黑洞 飞船', run: () => this.lenis.scrollTo('#sec-gallery', { duration: 1.0 }) },
        { id: 'audio', group: 'AUDIO', label: 'TOGGLE SOUND ENGINE // 声效系统开关', hint: '[M]', keywords: 'audio sound mute synth 声音 静音', run: () => document.getElementById('btn-audio')?.click() },
        { id: 'intro', group: 'SYSTEM', label: 'REPLAY 3D INTRO // 重播星门开场动画', hint: 'STARGATE', keywords: 'intro replay 开场', run: () => this.intro.replay() },
      ],
      () => this.sound.playClick(),
    );
  }

  public triggerHyperOverdrive(): void {
    const flash = document.getElementById('overdrive-flash');
    if (flash) {
      flash.classList.remove('is-flashing');
      void flash.offsetWidth;
      flash.classList.add('is-flashing');
    }
    this.sound.ensureEnabled().then(() => {
      this.syncAudioUI(this.sound.isEnabled());
      this.sound.playOverdriveChord();
    });
    this.heroScene.triggerWarpJump();
    this.labScene?.ch1.firePulse(1.2);
    this.orbitalScene?.stepPoster(1);
    this.galleryScene?.triggerPulse();
    this.missionDeck.showToast('⚡ HYPER-OVERDRIVE ENGAGED // ALL CORES SYNCHRONIZED');
  }

  public enterFullscreen(key: FullscreenKey): void {
    const selectorMap: Record<FullscreenKey, string> = {
      hero: '#sec-hero',
      visual: '#eyeball-stage',
      lab: '.lab-shell',
      orbital: '#orbital-stage',
      gallery: '.gallery-shell',
    };
    const labelMap: Record<FullscreenKey, string> = {
      hero: 'FULLSCREEN // 01 HERO SINGULARITY (360° DRAG)',
      visual: 'FULLSCREEN // 02 BIONIC SPIDER OPTICS',
      lab: 'FULLSCREEN // 03 REALTIME 3D SHADER LAB',
      orbital: 'FULLSCREEN // 04 3D ORBITAL ARCHIVE',
      gallery: 'FULLSCREEN // 05 SINGULARITY & FLEET',
    };

    if (this.activeFsEl) {
      this.activeFsEl.classList.remove('is-stage-fullscreen');
    }

    const el = document.querySelector<HTMLElement>(selectorMap[key]);
    if (!el) return;

    if (key === 'visual') void this.ensureEyeScene();
    else if (key === 'lab') void this.ensureLabScene();
    else if (key === 'orbital') void this.ensureOrbitalScene();
    else if (key === 'gallery') void this.ensureGalleryScene();

    this.activeFsKey = key;
    this.activeFsEl = el;
    el.classList.add('is-stage-fullscreen');
    document.body.classList.add('is-exploring-fullscreen');
    this.lenis.stop();

    const pill = document.getElementById('fs-exit-pill');
    const lbl = document.getElementById('fs-exit-label');
    if (lbl) lbl.textContent = labelMap[key];
    pill?.classList.add('is-open');
    pill?.setAttribute('aria-hidden', 'false');

    this.heroScene.setExploreFullscreen(key === 'hero');
    this.sound.playMorph();

    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  public exitFullscreen(): void {
    if (!this.activeFsEl) return;
    this.activeFsEl.classList.remove('is-stage-fullscreen');
    this.activeFsEl = null;
    this.activeFsKey = null;
    document.body.classList.remove('is-exploring-fullscreen');
    this.lenis.start();

    const pill = document.getElementById('fs-exit-pill');
    pill?.classList.remove('is-open');
    pill?.setAttribute('aria-hidden', 'true');

    this.heroScene.setExploreFullscreen(false);
    this.sound.playClick();

    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  private bindWorksAndDrawer(): void {
    const hoverEl = document.getElementById('orbital-hover-label');
    const azimuthEl = document.getElementById('orbital-azimuth');
    const activeCodeEl = document.getElementById('orbital-active-code');
    const activeTitleEl = document.getElementById('orbital-active-title');
    const defaultTip = 'DRAG 360° 立体环绕 · CLICK 侧翼聚焦或正中打开档案';

    this.orbitalCallbacks = {
      onOpenWork: (workIdx) => {
        this.missionDeck.unlock('orbital');
        this.openDrawer(workIdx);
      },
      onActiveChange: (spec) => {
        if (activeCodeEl) activeCodeEl.textContent = spec.code;
        if (activeTitleEl) activeTitleEl.textContent = spec.title;
      },
      onHoverCard: (label) => {
        if (hoverEl) hoverEl.textContent = label || defaultTip;
      },
      onOrbitTelemetry: (deg) => {
        if (azimuthEl) {
          azimuthEl.textContent = `AZIMUTH ${String(deg).padStart(3, '0')}° // 12 CURVED PLATES`;
        }
      },
      onCursorState: (hoveringStage, dragging, cursorMode) => {
        this.isHoveringOrbit = hoveringStage;
        this.isDraggingOrbit = dragging;
        this.orbitCursorMode = cursorMode;
        this.cursorRing.classList.toggle('is-drag-zone', hoveringStage || dragging);
        this.cursorRing.classList.toggle('is-dragging', dragging);
        if (hoveringStage || dragging) {
          this.cursorRing.classList.remove('is-active');
          if (dragging) this.cursorLabel.textContent = '↖ ↘';
          else if (cursorMode === 'open') this.cursorLabel.textContent = 'OPEN';
          else if (cursorMode === 'focus') this.cursorLabel.textContent = 'FOCUS';
          else this.cursorLabel.textContent = '↖ ↘';
        } else {
          this.cursorLabel.textContent = '';
        }
      },
    };

    const catBtns = document.querySelectorAll<HTMLButtonElement>('[data-orbit-cat]');
    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = (btn.dataset.orbitCat as OrbitalCategory) || 'all';
        catBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        void this.ensureOrbitalScene().then((scene) => scene.setCategory(cat));
        this.missionDeck.unlock('orbital');
        this.sound.playClick();
      });
    });

    document.getElementById('btn-orbit-prev')?.addEventListener('click', () => {
      void this.ensureOrbitalScene().then((scene) => scene.stepPoster(-1));
      this.missionDeck.unlock('orbital');
      this.sound.playClick();
    });

    document.getElementById('btn-orbit-next')?.addEventListener('click', () => {
      void this.ensureOrbitalScene().then((scene) => scene.stepPoster(1));
      this.missionDeck.unlock('orbital');
      this.sound.playClick();
    });

    document.getElementById('btn-orbit-open')?.addEventListener('click', () => {
      void this.ensureOrbitalScene().then((scene) => scene.openActiveWork());
    });

    const zeroGBtn = document.getElementById('btn-zero-gravity');
    zeroGBtn?.addEventListener('click', () => {
      void this.ensureOrbitalScene().then((scene) => {
        const on = scene.toggleZeroGravity();
        zeroGBtn.classList.toggle('is-on', on);
        zeroGBtn.setAttribute('aria-pressed', String(on));
      });
      this.sound.playMorph();
    });

    document.getElementById('btn-orbit-recenter')?.addEventListener('click', () => {
      void this.ensureOrbitalScene().then((scene) => scene.recenter());
      this.sound.playClick();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (this.drawer.classList.contains('is-open')) return;
      const stage = document.getElementById('orbital-stage');
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.75 && rect.bottom > window.innerHeight * 0.25) {
        this.orbitalScene?.stepPoster(e.key === 'ArrowRight' ? 1 : -1);
        this.sound.playClick();
      }
    });

    document.getElementById('btn-close-drawer')?.addEventListener('click', () => this.closeDrawer());
  }

  private bindGlobalClickRipples(): void {
    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const rip = document.createElement('span');
      rip.className = 'click-ripple';
      rip.style.left = `${e.clientX}px`;
      rip.style.top = `${e.clientY}px`;
      document.body.appendChild(rip);
      setTimeout(() => rip.remove(), 700);
    });
  }

  private openDrawer(idx: number): void {
    this.drawerWorkIdx = idx;
    const item = WORKS_DATA[idx];
    document.getElementById('drawer-code')!.textContent = item.code;
    document.getElementById('drawer-title')!.textContent = item.title;
    document.getElementById('drawer-desc')!.textContent = item.desc;
    const specsEl = document.getElementById('drawer-specs')!;
    specsEl.innerHTML = item.specs
      .map((s) => `<div><span>${s.label}</span><strong>${s.value}</strong></div>`)
      .join('');
    this.drawGenerativeCard(this.drawerCanvas, idx, this.previewTime);
    this.drawer.classList.add('is-open');
    this.drawer.setAttribute('aria-hidden', 'false');
    this.sound.playMorph();
  }

  private closeDrawer(): void {
    this.drawer.classList.remove('is-open');
    this.drawer.setAttribute('aria-hidden', 'true');
  }

  private drawGenerativeCard(canvas: HTMLCanvasElement, variant: number, t: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#070a08';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = this.activeSecondaryCss || this.activeAccentCss;
    ctx.lineWidth = 1.5;

    if (variant === 0) {
      for (let r = 24; r < 110; r += 16) {
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, r * 1.4, r * 0.75, t * 0.4 + r * 0.02, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (variant === 1) {
      for (let y = 20; y < h - 10; y += 14) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 10) {
          const py = y + Math.sin(x * 0.04 + t * 2.5 + y * 0.1) * 8;
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
    } else if (variant === 2) {
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(t * 0.5 + i * 0.4);
        ctx.strokeRect(-32 - i * 14, -32 - i * 14, 64 + i * 28, 64 + i * 28);
        ctx.restore();
      }
    } else if (variant === 3) {
      for (let i = 0; i < 48; i++) {
        const a = i * 0.45 + t;
        const r = 18 + (i % 6) * 14;
        ctx.beginPath();
        ctx.arc(w / 2 + Math.cos(a) * r * 1.4, h / 2 + Math.sin(a) * r * 0.8, 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.25;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * 24, h / 2 + Math.sin(a) * 24);
        ctx.lineTo(w / 2 + Math.cos(a) * 54, h / 2 + Math.sin(a) * 54);
        ctx.stroke();
      }
    }
  }

  private bindContactModal(): void {
    const modal = document.getElementById('contact-modal')!;
    const openModal = () => {
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      this.sound.playClick();
    };

    document.getElementById('btn-contact')?.addEventListener('click', openModal);
    document.getElementById('btn-footer-contact')?.addEventListener('click', openModal);
    document.getElementById('btn-close-contact')?.addEventListener('click', () => this.closeContactModal());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeContactModal();
    });

    document.querySelectorAll<HTMLButtonElement>('#contact-tags .tag-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('is-active');
        this.sound.playClick();
      });
    });

    const form = document.getElementById('contact-form') as HTMLFormElement;
    const status = document.getElementById('tx-status')!;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      status.textContent = 'UPLINK TRANSMITTED // 200 OK';
      this.sound.playPulse(1.0);
      setTimeout(() => {
        form.reset();
        this.closeContactModal();
        status.textContent = 'READY TO TRANSMIT';
      }, 1200);
    });
  }

  private closeContactModal(): void {
    const modal = document.getElementById('contact-modal')!;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  private bindMagneticCursor(): void {
    if (window.matchMedia('(pointer: coarse)').matches) return;

    window.addEventListener('pointermove', (e) => {
      this.targetX = e.clientX;
      this.targetY = e.clientY;
      if (!this.cursorVisible) {
        this.cursorVisible = true;
        this.curX = this.targetX;
        this.curY = this.targetY;
        this.cursorDot.classList.add('is-visible');
        this.cursorRing.classList.add('is-visible');
      }

      if (this.isHoveringOrbit || this.isDraggingOrbit) {
        this.cursorRing.classList.add('is-drag-zone');
        this.cursorRing.classList.toggle('is-dragging', this.isDraggingOrbit);
        this.cursorRing.classList.remove('is-active');
        if (this.isDraggingOrbit) this.cursorLabel.textContent = '↖ ↘';
        else if (this.orbitCursorMode === 'open') this.cursorLabel.textContent = 'OPEN';
        else if (this.orbitCursorMode === 'focus') this.cursorLabel.textContent = 'FOCUS';
        else this.cursorLabel.textContent = '↖ ↘';
      } else {
        const el = (e.target as HTMLElement | null)?.closest(
          'button, a, #eyeball-canvas, #lab-canvas, #gallery-canvas, .sec-hero.is-stage-fullscreen #hero-canvas',
        ) as HTMLElement | null;

        if (el) {
          this.cursorRing.classList.add('is-active');
          if (el.id === 'eyeball-canvas') this.cursorLabel.textContent = 'SCAN';
          else if (el.id === 'gallery-canvas' || el.id === 'hero-canvas') this.cursorLabel.textContent = 'ORBIT';
          else if (el.id === 'lab-canvas') this.cursorLabel.textContent = '3D';
          else this.cursorLabel.textContent = '';
        } else {
          this.cursorRing.classList.remove('is-active');
          this.cursorLabel.textContent = '';
        }
      }
    });

    document.querySelectorAll<HTMLElement>('.contact-pill, .circle-menu-btn, .footer-cta-orb').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.24;
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.24;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
    });
  }

  private initScrollReveals(): void {
    gsap.utils.toArray<HTMLElement>('.section-head').forEach((head) => {
      gsap.from(head, {
        y: 34,
        duration: 0.85,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: head,
          start: 'top 88%',
          once: true,
        },
      });
    });

    document.querySelectorAll<HTMLElement>('#sec-lab .sec-title, #sec-gallery .sec-title').forEach((title) => {
      const chars = splitChars(title);
      gsap.fromTo(
        chars,
        { opacity: 0.12 },
        {
          opacity: 1,
          stagger: 0.05,
          ease: 'none',
          scrollTrigger: {
            trigger: title,
            start: 'top 85%',
            end: 'top 45%',
            scrub: true,
          },
        },
      );
    });

    gsap.utils.toArray<HTMLElement>('.eyeball-stage, .lab-shell, .gallery-shell').forEach((stage) => {
      gsap.from(stage, {
        y: 38,
        scale: 0.97,
        opacity: 0,
        duration: 0.92,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: stage,
          start: 'top 86%',
          once: true,
        },
      });
    });
  }

  private initHeroMorph(): void {
    const revealEl = document.getElementById('hero-reveal');
    if (revealEl) {
      gsap.set(revealEl, { yPercent: -50 });
    }

    const morph = { m: 0 };
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: '#sec-hero',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.8,
      },
    });
    tl.to('.hero-editorial', { x: -48, autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0)
      .to('.hero-bottom-hud', { autoAlpha: 0, duration: 0.2 }, 0)
      .to('#hero-stage', { clipPath: 'inset(14% 50% 14% 6% round 28px)', duration: 0.6, ease: 'power2.inOut' }, 0.1)
      .to(
        morph,
        {
          m: 1,
          duration: 0.6,
          ease: 'power2.inOut',
          onUpdate: () => this.heroScene.setScrollMorph(morph.m),
        },
        0.1,
      )
      .fromTo('#hero-reveal', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 0.6)
      .from('#hero-reveal > *', { y: 24, opacity: 0, stagger: 0.05, duration: 0.25 }, 0.62);

    const countUp = () => {
      document.querySelectorAll<HTMLElement>('#hero-reveal [data-count]').forEach((el) => {
        const target = Number(el.dataset.count || 0);
        const suffix = el.dataset.suffix || '';
        const state = { v: 0 };
        gsap.to(state, {
          v: target,
          duration: 1.4,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = `${String(Math.round(state.v)).padStart(2, '0')}${suffix}`;
          },
        });
      });
    };

    ScrollTrigger.create({
      trigger: '#sec-hero',
      start: 'top+=55% top',
      once: true,
      onEnter: countUp,
    });
  }

  private initVoyage(): void {
    const statement = document.querySelector<HTMLElement>('.voyage-statement');
    const track = document.getElementById('voyage-track');
    if (!statement || !track) return;

    const chars = splitChars(statement);
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: '#sec-voyage',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.8,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          this.pendingVoyageProgress = self.progress;
          this.voyageScene?.setProgress(self.progress);
          gsap.set('#voyage-progress-fill', { scaleX: self.progress });
        },
      },
    });

    tl.fromTo(chars, { opacity: 0.12 }, { opacity: 1, stagger: 0.012, duration: 0.12, ease: 'none' }, 0)
      .to('.voyage-intro', { autoAlpha: 0, scale: 0.96, duration: 0.06 }, 0.16)
      .to('#voyage-canvas', { opacity: 1, duration: 0.08 }, 0.14)
      .to(track, { x: () => -(track.scrollWidth - window.innerWidth), ease: 'none', duration: 0.78 }, 0.2);
  }

  private initOrbitalPortal(): void {
    gsap.set('.portal-rings', { xPercent: -50, yPercent: -50 });
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: '#sec-works',
        start: 'top 70%',
        end: 'top 5%',
        scrub: 0.6,
      },
    });
    tl.fromTo(
      '#orbital-stage',
      { clipPath: 'circle(16% at 50% 50%)' },
      { clipPath: 'circle(75% at 50% 50%)', ease: 'power2.inOut', duration: 1 },
      0,
    )
      .fromTo('.portal-rings', { scale: 0.92, opacity: 1 }, { scale: 2.35, opacity: 0, ease: 'power2.in', duration: 1 }, 0)
      .from('.orbital-hud-tl, .orbital-cats, .orbital-dock-minimal', { opacity: 0, duration: 0.3 }, 0.7);
  }

  private startLoop(): void {
    const footerClock = document.getElementById('footer-clock');
    setInterval(() => {
      if (footerClock) {
        footerClock.textContent = `UTC ${new Date().toISOString().substring(11, 19)} · KINETIX // 09`;
      }
    }, 1000);

    const loop = (now: number) => {
      this.lenis.raf(now);
      this.previewTime = now * 0.001;

      this.fpsFrames++;
      if (now - this.fpsLastTime >= 450) {
        this.measuredFps = Math.max(1, Math.round((this.fpsFrames * 1000) / (now - this.fpsLastTime)));
        this.fpsFrames = 0;
        this.fpsLastTime = now;
      }

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
      this.scrollBar.style.width = `${pct.toFixed(2)}%`;
      this.lightThread.update(window.scrollY, window.innerHeight);

      // Highlight active section on left side-rail
      const midY = window.innerHeight * 0.42;
      let activeRail = 0;
      for (let i = 0; i < this.sectionIds.length; i++) {
        const sec = document.getElementById(this.sectionIds[i]);
        if (sec && sec.getBoundingClientRect().top <= midY) {
          activeRail = i;
        }
      }
      this.activeSectorIdx = activeRail;
      this.railPips.forEach((p, i) => p.classList.toggle('is-active', i === activeRail));

      this.missionDeck.updateTelemetry(
        this.measuredFps,
        this.targetX,
        this.targetY,
        pct,
        SECTOR_NAMES[activeRail] || SECTOR_NAMES[0],
      );

      const scrollVel = this.lenis.velocity || 0;
      this.orbitalScene?.addScrollImpulse(scrollVel);
      this.sound.updateScroll(pct / 100, scrollVel);

      const velBoost = Math.min(Math.abs(scrollVel) * 0.035, 0.45);
      this.marqueeTracks.forEach((row, i) => {
        const dir = Number(row.dataset.dir || -1);
        this.marqueeOffsets[i] += dir * (0.045 + velBoost);
        if (this.marqueeOffsets[i] <= -50) this.marqueeOffsets[i] += 50;
        if (this.marqueeOffsets[i] >= 0) this.marqueeOffsets[i] -= 50;
        const track = row.firstElementChild as HTMLElement | null;
        if (track) {
          track.style.transform = `translate3d(${this.marqueeOffsets[i].toFixed(3)}%, 0, 0)`;
        }
      });

      if (this.cursorVisible) {
        this.curX += (this.targetX - this.curX) * 0.22;
        this.curY += (this.targetY - this.curY) * 0.22;
        this.cursorDot.style.transform = `translate3d(${this.targetX}px, ${this.targetY}px, 0)`;
        this.cursorRing.style.transform = `translate3d(${this.curX.toFixed(1)}px, ${this.curY.toFixed(1)}px, 0)`;
      }

      if (this.eyeballStage) {
        const rect = this.eyeballStage.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) {
          const offset = ((rect.top + rect.height * 0.5) / window.innerHeight - 0.5) * -28;
          this.eyeballStage.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
        }
      }

      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
