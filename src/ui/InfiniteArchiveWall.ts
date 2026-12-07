export interface ArchiveCardSpec {
  id: number;
  workIdx: number;
  code: string;
  title: string;
  sub: string;
  tag: string;
  seed: number;
}

const ARCHIVE_CARDS: ArchiveCardSpec[] = [
  { id: 0, workIdx: 0, code: 'ARC // 01', title: 'GARGANTUA', sub: 'RAYMARCHED SINGULARITY', tag: 'GLSL 52-STEP', seed: 1.1 },
  { id: 1, workIdx: 2, code: 'ARC // 02', title: 'ARK-09 LEVIATHAN', sub: 'ALCUBIERRE WARP ARK', tag: 'EXTRUDE + MACH', seed: 2.3 },
  { id: 2, workIdx: 4, code: 'ARC // 03', title: 'CTRL+Z // REBOOT', sub: 'OPTICAL TIME REWIND', tag: 'RGB SPLIT', seed: 3.7 },
  { id: 3, workIdx: 1, code: 'ARC // 04', title: 'VISUAL FIRST', sub: 'BIONIC TRACKING OPTIC', tag: '8-LEG KINEMATIC', seed: 4.9 },
  { id: 4, workIdx: 2, code: 'ARC // 05', title: 'SOLARIS RING', sub: 'HABITABLE MEGA-ORBITAL', tag: '320KM DIAMETER', seed: 5.4 },
  { id: 5, workIdx: 3, code: 'ARC // 06', title: 'PHOTON 28K', sub: 'MAGNETIC TORUS SWARM', tag: '28,000 NODES', seed: 6.2 },
  { id: 6, workIdx: 2, code: 'ARC // 07', title: 'HELIOS DYSON', sub: 'CORONAL STELLAR HARVEST', tag: '48 COLLECTORS', seed: 7.8 },
  { id: 7, workIdx: 4, code: 'ARC // 08', title: 'WORMHOLE XII', sub: 'EINSTEIN-ROSEN STARGATE', tag: '12 ARTICULATED CLAWS', seed: 8.5 },
  { id: 8, workIdx: 1, code: 'ARC // 09', title: 'WAVE BASIN', sub: 'GRAVITY INTERFEROMETRY', tag: '160×160 FWIDTH', seed: 9.1 },
  { id: 9, workIdx: 4, code: 'ARC // 10', title: 'HORIZON 12', sub: 'APERTURE VOLUMETRIC BEAM', tag: '12-BLADE IRIS', seed: 10.6 },
  { id: 10, workIdx: 0, code: 'ARC // 11', title: 'DYSON GYRO', sub: 'QUARTZ RESONATOR CORE', tag: '24 THERMAL FINS', seed: 11.4 },
  { id: 11, workIdx: 3, code: 'ARC // 12', title: 'KINETIX // 09', sub: 'FUTURE TECH EXPERIMENT', tag: 'WEBGL2 HDR', seed: 12.9 },
];

function wrapMod(val: number, period: number): number {
  return ((((val + period * 0.5) % period) + period) % period) - period * 0.5;
}

export class InfiniteArchiveWall {
  private readonly viewport: HTMLElement;
  private readonly container: HTMLElement;
  private readonly coordsEl: HTMLElement | null;
  private readonly onOpenWork: (workIdx: number) => void;
  private readonly onDragState?: (hovering: boolean, dragging: boolean) => void;

  private readonly cols = 4;
  private readonly stepX = 320;
  private readonly stepY = 390;
  private readonly gridW = 4 * 320;
  private readonly gridH = 3 * 390;

  private offsetX = -140;
  private offsetY = -110;
  private vx = 0;
  private vy = 0;
  private autoDrift = true;
  private isHovered = false;
  private isDragging = false;
  private hasCapture = false;
  private lastX = 0;
  private lastY = 0;
  private travelDist = 0;

  private accentCss = '#2B8CFF';
  private secondaryCss = '#5CF2FF';
  private bgCss = '#040814';

  private readonly cardEls: { el: HTMLElement; canvas: HTMLCanvasElement; spec: ArchiveCardSpec; col: number; row: number }[] = [];
  private rafId = 0;
  private visible = false;

  constructor(
    viewport: HTMLElement,
    container: HTMLElement,
    coordsEl: HTMLElement | null,
    onOpenWork: (workIdx: number) => void,
    onDragState?: (hovering: boolean, dragging: boolean) => void,
  ) {
    this.viewport = viewport;
    this.container = container;
    this.coordsEl = coordsEl;
    this.onOpenWork = onOpenWork;
    this.onDragState = onDragState;

    this.buildCards();
    this.bindPointer();
    this.observeVisibility();
    this.layoutCards(0);
    this.startLoop();
  }

  private buildCards(): void {
    this.container.innerHTML = '';
    ARCHIVE_CARDS.forEach((spec, idx) => {
      const col = idx % this.cols;
      const row = Math.floor(idx / this.cols);

      const card = document.createElement('article');
      card.className = 'wall-card';
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');

      const canvas = document.createElement('canvas');
      canvas.className = 'wall-card-canvas';
      canvas.width = 512;
      canvas.height = 508;

      const foot = document.createElement('div');
      foot.className = 'wall-card-foot';
      foot.innerHTML = `
        <div class="wall-card-meta">
          <span>${spec.code}</span>
          <span>${spec.tag}</span>
        </div>
        <div class="wall-card-title">${spec.title}</div>
        <div class="wall-card-sub">${spec.sub} · OPEN ↗</div>
      `;

      card.appendChild(canvas);
      card.appendChild(foot);
      this.container.appendChild(card);

      card.addEventListener('click', () => {
        if (this.travelDist < 8) {
          this.onOpenWork(spec.workIdx);
        }
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.onOpenWork(spec.workIdx);
        }
      });

      this.cardEls.push({ el: card, canvas, spec, col, row });
    });

    this.redrawAllPosters();
  }

  public setPalette(accentCss: string, secondaryCss: string, bgCss: string): void {
    this.accentCss = accentCss;
    this.secondaryCss = secondaryCss;
    this.bgCss = bgCss;
    this.redrawAllPosters();
  }

  public toggleDrift(): boolean {
    this.autoDrift = !this.autoDrift;
    return this.autoDrift;
  }

  public recenter(): void {
    this.offsetX = -140;
    this.offsetY = -110;
    this.vx = 0;
    this.vy = 0;
  }

  private bindPointer(): void {
    this.viewport.addEventListener('pointerenter', () => {
      this.isHovered = true;
      this.onDragState?.(true, this.isDragging);
    });

    this.viewport.addEventListener('pointerleave', () => {
      this.isHovered = false;
      if (!this.isDragging) {
        this.onDragState?.(false, false);
      }
    });

    this.viewport.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.hasCapture = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.travelDist = 0;
      this.vx = 0;
      this.vy = 0;
      this.onDragState?.(true, true);
    });

    this.viewport.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.travelDist += Math.hypot(dx, dy);

      if (this.travelDist >= 6 && !this.hasCapture) {
        this.viewport.setPointerCapture(e.pointerId);
        this.hasCapture = true;
      }

      this.offsetX += dx;
      this.offsetY += dy;
      this.vx = dx * 0.82;
      this.vy = dy * 0.82;
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (this.hasCapture && this.viewport.hasPointerCapture(e.pointerId)) {
        this.viewport.releasePointerCapture(e.pointerId);
      }
      this.hasCapture = false;
      this.onDragState?.(this.isHovered, false);
    };

    this.viewport.addEventListener('pointerup', endDrag);
    this.viewport.addEventListener('pointercancel', endDrag);
  }

  private observeVisibility(): void {
    const io = new IntersectionObserver(
      (entries) => {
        this.visible = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.02 },
    );
    io.observe(this.viewport);
  }

  private startLoop(): void {
    let prev = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.visible) return;

      const dt = Math.min((now - prev) / 16.667, 2.5);
      prev = now;

      if (!this.isDragging) {
        if (this.autoDrift && !this.isHovered) {
          this.offsetX -= 0.42 * dt;
          this.offsetY -= 0.16 * dt;
        }
        this.offsetX += this.vx * dt;
        this.offsetY += this.vy * dt;
        const decay = Math.pow(0.92, dt);
        this.vx *= decay;
        this.vy *= decay;
      }

      this.layoutCards(now * 0.001);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private layoutCards(time: number): void {
    const vw = this.viewport.clientWidth || 1200;
    const vh = this.viewport.clientHeight || 640;
    const cx = vw * 0.5;
    const cy = vh * 0.5;

    const tiltX = Math.max(-9, Math.min(9, -this.vy * 0.28));
    const tiltY = Math.max(-9, Math.min(9, this.vx * 0.28));
    const speedMag = Math.min(Math.hypot(this.vx, this.vy), 32);
    const scaleBoost = 1 - speedMag * 0.0016;

    for (let i = 0; i < this.cardEls.length; i++) {
      const item = this.cardEls[i];
      const staggerY = (item.col % 2) * 58;
      const baseX = item.col * this.stepX + this.offsetX;
      const baseY = item.row * this.stepY + staggerY + this.offsetY + Math.sin(time * 0.9 + item.spec.seed) * 4;

      const wx = cx + wrapMod(baseX, this.gridW) - 128;
      const wy = cy + wrapMod(baseY, this.gridH) - 166;

      item.el.style.transform = `translate3d(${wx.toFixed(1)}px, ${wy.toFixed(1)}px, 0) perspective(900px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${scaleBoost.toFixed(3)})`;
    }

    if (this.coordsEl) {
      const rx = Math.round(this.offsetX);
      const ry = Math.round(this.offsetY);
      const sx = rx >= 0 ? `+${String(rx).padStart(4, '0')}` : `-${String(Math.abs(rx)).padStart(4, '0')}`;
      const sy = ry >= 0 ? `+${String(ry).padStart(4, '0')}` : `-${String(Math.abs(ry)).padStart(4, '0')}`;
      this.coordsEl.textContent = `POS // ${sx} , ${sy}`;
    }
  }

  private redrawAllPosters(): void {
    for (const item of this.cardEls) {
      this.drawPoster(item.canvas, item.spec);
    }
  }

  private drawPoster(canvas: HTMLCanvasElement, spec: ArchiveCardSpec): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const accent = this.accentCss;
    const sec = this.secondaryCss;

    // Deep sci-fi poster substrate
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, this.bgCss);
    bgGrad.addColorStop(1, '#03060f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle CAD grid backdrop
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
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

    const cx = w * 0.5;
    const cy = h * 0.48;
    const variant = spec.id % 6;

    if (variant === 0) {
      // Singularity Event Horizon + Lensing Rings
      const glow = ctx.createRadialGradient(cx, cy, 42, cx, cy, 210);
      glow.addColorStop(0, '#000000');
      glow.addColorStop(0.28, accent);
      glow.addColorStop(0.55, sec);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#020308';
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = sec;
      ctx.lineWidth = 3;
      for (let r = 74; r <= 190; r += 26) {
        ctx.globalAlpha = 1 - (r - 74) / 160;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.18, r * 0.36, -0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (variant === 1) {
      // Leviathan Starship Top-Down Vector Blueprint
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35);
      ctx.strokeStyle = sec;
      ctx.fillStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -155);
      ctx.lineTo(44, -20);
      ctx.lineTo(148, 86);
      ctx.lineTo(54, 72);
      ctx.lineTo(28, 136);
      ctx.lineTo(-28, 136);
      ctx.lineTo(-54, 72);
      ctx.lineTo(-148, 86);
      ctx.lineTo(-44, -20);
      ctx.closePath();
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0, 20, 125, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (variant === 2) {
      // Kinetic Split Glitch Typography (inspired by Ctrl+Z aesthetic)
      ctx.font = '900 62px "Anton", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = spec.id === 2 ? 'CTRL+Z' : spec.title.split(' ')[0];
      const maxLabelW = w - 120;
      ctx.fillStyle = sec;
      ctx.fillText(label, cx - 7, cy - 5, maxLabelW);
      ctx.fillStyle = accent;
      ctx.fillText(label, cx + 7, cy + 5, maxLabelW);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, cx, cy, maxLabelW);

      ctx.strokeStyle = sec;
      ctx.lineWidth = 2;
      ctx.strokeRect(48, cy - 68, w - 96, 136);
    } else if (variant === 3) {
      // Bionic Optic Radar Target
      for (let r = 34; r <= 170; r += 34) {
        ctx.strokeStyle = r % 68 === 0 ? sec : accent;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = sec;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
    } else if (variant === 4) {
      // Dyson Solar Crown + Radial Collector Array
      ctx.strokeStyle = sec;
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
        ctx.lineTo(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Interferometric Gravity Wave Contours
      ctx.lineWidth = 2.4;
      for (let row = 0; row < 12; row++) {
        ctx.strokeStyle = row % 2 === 0 ? accent : sec;
        ctx.beginPath();
        const baseY = 92 + row * 28;
        for (let x = 28; x <= w - 28; x += 12) {
          const y = baseY + Math.sin(x * 0.025 + row * 0.65 + spec.seed) * 24;
          if (x === 28) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // Poster Header Corner Stamp
    ctx.fillStyle = sec;
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(spec.code, 26, 22);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
