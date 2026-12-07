import type { SoundEngine } from '../audio/SoundEngine';

export type MissionId = 'warp' | 'optic' | 'lab' | 'orbital' | 'blackhole' | 'style';

interface MissionDef {
  id: MissionId;
  code: string;
  label: string;
  targetSelector: string;
}

const MISSIONS: MissionDef[] = [
  { id: 'warp', code: '01', label: '曲率跃迁启动 · HERO WARP', targetSelector: '#sec-hero' },
  { id: 'optic', code: '02', label: '仿生眼球雷达扫描 · BIONIC OPTIC', targetSelector: '#sec-visual' },
  { id: 'lab', code: '03', label: '五维实验舱交互 · 3D LAB', targetSelector: '#sec-lab' },
  { id: 'orbital', code: '04', label: '全景星环锁定 · ORBITAL ARCHIVE', targetSelector: '#sec-works' },
  { id: 'blackhole', code: '05', label: '黑洞引力喷流 · SINGULARITY', targetSelector: '#sec-gallery' },
  { id: 'style', code: '06', label: '量子画风跃迁 · STYLE SHIFT', targetSelector: '#sec-hero' },
];

/**
 * Interactive Cyber Synth Pad + Live Telemetry & 0/6 Exploration Mission Deck.
 */
export class MissionTelemetryDeck {
  private readonly sound: SoundEngine;
  private readonly drawer = document.getElementById('sys-deck');
  private readonly expBadge = document.getElementById('header-exp-count');
  private readonly progressFill = document.getElementById('deck-progress-fill');
  private readonly progressLabel = document.getElementById('deck-progress-label');
  private readonly missionListEl = document.getElementById('mission-list');
  private readonly toastEl = document.getElementById('hud-toast');
  private readonly scopeCanvas = document.getElementById('deck-spectrum-canvas') as HTMLCanvasElement | null;

  private readonly fpsEl = document.getElementById('deck-fps');
  private readonly scrollEl = document.getElementById('deck-scroll');
  private readonly cursorEl = document.getElementById('deck-cursor');
  private readonly sectorEl = document.getElementById('deck-sector');

  private readonly unlocked = new Set<MissionId>();
  private readonly spectrumData = new Uint8Array(new ArrayBuffer(32));
  private toastTimer = 0;
  private accentCss = '#2B8CFF';
  private secondaryCss = '#5CF2FF';
  private isOpen = false;
  private phase = 0;

  private readonly onNavigate: (selector: string) => void;
  private readonly onOverdrive: () => void;

  constructor(
    sound: SoundEngine,
    onNavigate: (selector: string) => void,
    onOverdrive: () => void,
  ) {
    this.sound = sound;
    this.onNavigate = onNavigate;
    this.onOverdrive = onOverdrive;

    this.renderMissionList();
    this.bindEvents();
  }

  private bindEvents(): void {
    document.getElementById('btn-sys-deck')?.addEventListener('click', () => {
      this.toggle();
    });

    document.getElementById('btn-close-deck')?.addEventListener('click', () => {
      this.close();
    });

    document.getElementById('btn-hyper-overdrive')?.addEventListener('click', () => {
      this.onOverdrive();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-synth-pad]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const padIdx = Number(btn.dataset.synthPad || 0);
        await this.sound.ensureEnabled();
        this.sound.playSynthPad(padIdx);
        btn.classList.remove('is-hit');
        void btn.offsetWidth;
        btn.classList.add('is-hit');
        setTimeout(() => btn.classList.remove('is-hit'), 360);
      });
    });
  }

  public toggle(force?: boolean): void {
    if (!this.drawer) return;
    this.isOpen = force !== undefined ? force : !this.drawer.classList.contains('is-open');
    this.drawer.classList.toggle('is-open', this.isOpen);
    this.drawer.setAttribute('aria-hidden', String(!this.isOpen));
    this.sound.playClick();
  }

  public close(): void {
    this.toggle(false);
  }

  public setPalette(accentCss: string, secondaryCss: string): void {
    this.accentCss = accentCss;
    this.secondaryCss = secondaryCss;
  }

  public unlock(id: MissionId): void {
    if (this.unlocked.has(id)) return;
    this.unlocked.add(id);

    const def = MISSIONS.find((m) => m.id === id);
    const count = this.unlocked.size;
    const total = MISSIONS.length;

    if (this.expBadge) this.expBadge.textContent = `${count}/${total}`;
    if (this.progressFill) this.progressFill.style.width = `${(count / total) * 100}%`;
    if (this.progressLabel) {
      this.progressLabel.textContent =
        count === total
          ? `ALL MODULES SYNCHRONIZED (${count}/${total})`
          : `DISCOVERY PROGRESS // ${count} / ${total}`;
    }

    this.renderMissionList();

    if (def) {
      this.showToast(
        count === total
          ? `MISSION COMPLETE (6/6) · ALL SYSTEMS NOMINAL`
          : `UNLOCKED [${def.code}/${total}] · ${def.label}`,
      );
    }
  }

  public showToast(message: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.remove('is-visible');
    }, 2800);
  }

  private renderMissionList(): void {
    if (!this.missionListEl) return;
    this.missionListEl.innerHTML = '';

    for (const m of MISSIONS) {
      const done = this.unlocked.has(m.id);
      const row = document.createElement('div');
      row.className = `mission-row${done ? ' is-done' : ''}`;
      row.innerHTML = `
        <span class="mission-state">${done ? '✓' : m.code}</span>
        <span class="mission-name">${m.label}</span>
        <button class="cyber-btn mission-go-btn" type="button">[GO →]</button>
      `;
      row.querySelector('.mission-go-btn')?.addEventListener('click', () => {
        this.close();
        this.onNavigate(m.targetSelector);
      });
      this.missionListEl.appendChild(row);
    }
  }

  public updateTelemetry(
    fps: number,
    cursorX: number,
    cursorY: number,
    scrollPct: number,
    sectorName: string,
  ): void {
    if (!this.isOpen) return;

    if (this.fpsEl) this.fpsEl.textContent = `${fps} FPS`;
    if (this.scrollEl) this.scrollEl.textContent = `${scrollPct.toFixed(0)}%`;
    if (this.cursorEl) {
      this.cursorEl.textContent =
        cursorX >= 0 ? `${Math.round(cursorX)}, ${Math.round(cursorY)}` : 'STANDBY';
    }
    if (this.sectorEl) this.sectorEl.textContent = sectorName;

    this.drawSpectrumScope();
  }

  private drawSpectrumScope(): void {
    const canvas = this.scopeCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    this.phase += 0.08;

    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);

    // Subtle baseline grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    const live = this.sound.getSpectrumData(this.spectrumData);
    const bars = 24;
    const gap = 4;
    const bw = (w - gap * (bars + 1)) / bars;

    for (let i = 0; i < bars; i++) {
      let norm = 0;
      if (live) {
        norm = this.spectrumData[i] / 255;
      } else {
        // Gentle idle harmonic wave when audio is standby
        norm = 0.14 + 0.12 * Math.sin(this.phase + i * 0.45) + 0.08 * Math.cos(this.phase * 1.4 - i * 0.3);
      }
      const bh = Math.max(4, norm * (h - 14));
      const x = gap + i * (bw + gap);
      const y = h - bh - 4;

      ctx.fillStyle = i % 3 === 0 ? this.secondaryCss : this.accentCss;
      ctx.fillRect(x, y, bw, bh);
    }
  }
}
