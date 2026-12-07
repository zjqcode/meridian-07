import gsap from 'gsap';

export type FullscreenKey = 'hero' | 'visual' | 'lab' | 'orbital' | 'gallery';

interface SectorPreviewMeta {
  code: string;
  title: string;
  desc: string;
  fsKey: FullscreenKey | null;
}

const SECTOR_PREVIEWS: SectorPreviewMeta[] = [
  {
    code: '01 // GARGANTUA + ARK-09',
    title: 'HERO SINGULARITY',
    desc: '光线步进引力透镜黑洞与利维坦反重力曲率方舟，支持全屏 360° 自由环绕探索。',
    fsKey: 'hero',
  },
  {
    code: '02 // BIONIC ARACHNID OPTIC',
    title: 'VISUAL FIRST',
    desc: '八足机械蜘蛛与光标追踪仿生瞳孔，切换机械核心、X 射线透视与全屏微观检视。',
    fsKey: 'visual',
  },
  {
    code: '03 // FIVE WEBGL2 CHAMBERS',
    title: '3D SHADER LAB',
    desc: '万向陀螺谐振芯、引力波纹干涉盆地、巨构拆解、28K 光子矩阵与 12 叶片光圈。',
    fsKey: 'lab',
  },
  {
    code: '04 // QUANTUM ASTROLABE',
    title: 'ORBITAL ARCHIVE',
    desc: '量子浑天仪奇点核心与 12 张曲面全息档案板，支持零重力阵列与全景环绕模式。',
    fsKey: 'orbital',
  },
  {
    code: '05 // DEEP-SPACE COMMAND',
    title: '3D GALLERY & FLEET',
    desc: '全屏调节黑洞质量、自旋速度、点燃类星体喷流并操控赫利俄斯戴森球与星门。',
    fsKey: 'gallery',
  },
  {
    code: '06 // TELEMETRY UPLINK',
    title: 'LAUNCH SIGNAL',
    desc: '发送合作频段信号、重播 18 重星门曲率开场动画或触发全站超频能量联动。',
    fsKey: null,
  },
];

export interface PortalMenuCallbacks {
  onNavigate: (selector: string) => void;
  onFullscreenTarget: (key: FullscreenKey) => void;
  onOpenChange: (open: boolean) => void;
  onReplay: () => void;
  onOpenCmd: () => void;
  onOverdrive: () => void;
  onClickSfx: () => void;
}

/**
 * Lusion / Active-Theory-inspired Split-Portal Navigation Overlay:
 * - GSAP 4-column shutter curtain wipe
 * - Staggered masked kinetic rows + inline Fullscreen quick-launch
 * - Live 60 FPS animated holographic wireframe schematic canvas synced to hovered chapter
 */
export class PortalMenu {
  private readonly overlay = document.getElementById('menu-overlay')!;
  private readonly menuBtn = document.getElementById('btn-menu')!;
  private readonly previewCanvas = document.getElementById('menu-preview-canvas') as HTMLCanvasElement | null;
  private readonly codeEl = document.getElementById('menu-preview-code');
  private readonly titleEl = document.getElementById('menu-preview-title');
  private readonly descEl = document.getElementById('menu-preview-desc');

  private readonly callbacks: PortalMenuCallbacks;
  private isOpen = false;
  private activePreviewIdx = 0;
  private rafId = 0;
  private phase = 0;

  private accentCss = '#2B8CFF';
  private secondaryCss = '#5CF2FF';
  private bgCss = '#040814';

  constructor(callbacks: PortalMenuCallbacks) {
    this.callbacks = callbacks;
    this.bindEvents();
    this.setHoverPreview(0);
  }

  private bindEvents(): void {
    this.menuBtn?.addEventListener('click', () => this.toggle());

    document.getElementById('btn-menu-close')?.addEventListener('click', () => this.close());
    document.getElementById('btn-menu-replay')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onReplay();
    });
    document.getElementById('btn-menu-cmd')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onOpenCmd();
    });
    document.getElementById('btn-menu-overdrive')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onOverdrive();
    });
    ['btn-sys-deck', 'btn-fx-scan', 'btn-contact'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => this.close());
    });

    document.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link, idx) => {
      link.addEventListener('mouseenter', () => {
        this.setHoverPreview(idx);
        this.callbacks.onClickSfx();
      });
      link.addEventListener('focus', () => this.setHoverPreview(idx));
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = link.getAttribute('href');
        this.close();
        if (target) this.callbacks.onNavigate(target);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-menu-fs]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const key = btn.dataset.menuFs as FullscreenKey | undefined;
        this.close();
        if (key) this.callbacks.onFullscreenTarget(key);
      });
    });
  }

  private setHoverPreview(idx: number): void {
    const safe = ((idx % SECTOR_PREVIEWS.length) + SECTOR_PREVIEWS.length) % SECTOR_PREVIEWS.length;
    this.activePreviewIdx = safe;
    const meta = SECTOR_PREVIEWS[safe];
    if (this.codeEl) this.codeEl.textContent = meta.code;
    if (this.titleEl) this.titleEl.textContent = meta.title;
    if (this.descEl) this.descEl.textContent = meta.desc;

    document.querySelectorAll<HTMLElement>('.menu-link-row').forEach((row, i) => {
      row.classList.toggle('is-active', i === safe);
    });
  }

  public setPalette(accentCss: string, secondaryCss: string, bgCss: string): void {
    this.accentCss = accentCss;
    this.secondaryCss = secondaryCss;
    this.bgCss = bgCss;
  }

  public toggle(force?: boolean): void {
    const next = force !== undefined ? force : !this.isOpen;
    if (next === this.isOpen) return;

    this.isOpen = next;
    this.menuBtn.classList.toggle('is-open', next);
    this.overlay.classList.toggle('is-open', next);
    this.overlay.setAttribute('aria-hidden', String(!next));
    this.callbacks.onOpenChange(next);
    this.callbacks.onClickSfx();

    gsap.killTweensOf('.menu-curtain-col, .menu-link-inner, .menu-preview-pane');

    if (next) {
      this.overlay.scrollTop = 0;
      gsap.fromTo(
        '.menu-curtain-col',
        { scaleY: 0, transformOrigin: 'top center' },
        { scaleY: 1, duration: 0.42, stagger: 0.05, ease: 'power3.inOut' },
      );
      gsap.fromTo(
        '.menu-link-inner',
        { yPercent: 115, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.56, stagger: 0.045, delay: 0.14, ease: 'expo.out' },
      );
      gsap.fromTo(
        '.menu-preview-pane',
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.52, delay: 0.2, ease: 'power3.out' },
      );
      this.startPreviewLoop();
    } else {
      cancelAnimationFrame(this.rafId);
    }
  }

  public close(): void {
    this.toggle(false);
  }

  private startPreviewLoop(): void {
    cancelAnimationFrame(this.rafId);
    const draw = () => {
      if (!this.isOpen) return;
      this.rafId = requestAnimationFrame(draw);
      this.phase += 0.025;
      this.renderHologram();
    };
    this.rafId = requestAnimationFrame(draw);
  }

  private renderHologram(): void {
    const canvas = this.previewCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.fillStyle = this.bgCss;
    ctx.fillRect(0, 0, w, h);

    // Architectural grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 28; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 28; y < h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const mode = this.activePreviewIdx;
    const t = this.phase;

    if (mode === 0 || mode === 4) {
      // Singularity Event Horizon + Lensing Disk + Quasar Jets
      ctx.strokeStyle = this.secondaryCss;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, 90 + i * 24, 24 + i * 7, Math.sin(t * 0.5) * 0.14, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (mode === 4) {
        ctx.strokeStyle = this.accentCss;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, 18);
        ctx.lineTo(cx, h - 18);
        ctx.stroke();
      }
      ctx.fillStyle = '#02040A';
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.accentCss;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (mode === 1) {
      // Cyber Spider Iris Radar + 8 Leg Vectors
      for (let r = 24; r <= 96; r += 24) {
        ctx.strokeStyle = r === 48 ? this.accentCss : this.secondaryCss;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = this.accentCss;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.sin(t + i) * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
        ctx.lineTo(cx + Math.cos(a + 0.25) * 112, cy + Math.sin(a + 0.25) * 95);
        ctx.lineTo(cx + Math.cos(a - 0.15) * 145, cy + Math.sin(a - 0.15) * 128);
        ctx.stroke();
      }
    } else if (mode === 2) {
      // Interferometric Wave Field Contours
      ctx.lineWidth = 2;
      for (let row = 0; row < 9; row++) {
        ctx.strokeStyle = row % 2 === 0 ? this.accentCss : this.secondaryCss;
        ctx.beginPath();
        const by = 78 + row * 26;
        for (let x = 40; x <= w - 40; x += 10) {
          const y = by + Math.sin(x * 0.03 + t * 1.8 + row * 0.6) * 16;
          if (x === 40) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (mode === 3) {
      // 3D Orbital Astrolabe + Curved Orbiting Plates
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i % 2 === 0 ? this.secondaryCss : this.accentCss;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 48 + i * 24, 34 + i * 16, t * (i % 2 === 0 ? 0.6 : -0.45), 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + t * 0.45;
        const px = cx + Math.cos(ang) * 165;
        const py = cy + Math.sin(ang) * 58;
        const depth = 0.6 + 0.4 * Math.sin(ang);
        ctx.fillStyle = this.bgCss;
        ctx.strokeStyle = depth > 0.7 ? this.secondaryCss : this.accentCss;
        ctx.lineWidth = 1.6;
        ctx.fillRect(px - 18 * depth, py - 24 * depth, 36 * depth, 48 * depth);
        ctx.strokeRect(px - 18 * depth, py - 24 * depth, 36 * depth, 48 * depth);
      }
    } else {
      // Signal Uplink Array
      for (let r = 20; r <= 120; r += 25) {
        const pulseR = ((r + t * 32) % 120) + 12;
        ctx.strokeStyle = this.secondaryCss;
        ctx.globalAlpha = 1 - pulseR / 132;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.accentCss;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
