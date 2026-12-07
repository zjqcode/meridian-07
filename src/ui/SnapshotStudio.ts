/**
 * Holographic 3D Snapshot Studio.
 * Composites synchronous WebGL frames into a 1280x820 aerospace telemetry plate
 * with corner reticles, UTC timestamp, style tag, and 1-click PNG download.
 */
export class SnapshotStudio {
  private readonly flashEl = document.getElementById('shutter-flash');
  private readonly cardEl = document.getElementById('snap-card');
  private readonly imgEl = document.getElementById('snap-preview-img') as HTMLImageElement | null;
  private readonly metaEl = document.getElementById('snap-preview-meta');
  private readonly downloadBtn = document.getElementById('btn-snap-download') as HTMLAnchorElement | null;

  constructor() {
    document.getElementById('btn-snap-close')?.addEventListener('click', () => {
      this.close();
    });
  }

  public close(): void {
    this.cardEl?.classList.remove('is-open');
    this.cardEl?.setAttribute('aria-hidden', 'true');
  }

  public capture(
    frameDataUrl: string,
    sceneTitle: string,
    styleCode: string,
    accentCss: string,
    secondaryCss: string,
    bgCss: string,
  ): void {
    if (this.flashEl) {
      this.flashEl.classList.remove('is-flashing');
      void this.flashEl.offsetWidth;
      this.flashEl.classList.add('is-flashing');
    }

    const img = new Image();
    img.onload = () => {
      const cw = 1280;
      const ch = 820;
      const plate = document.createElement('canvas');
      plate.width = cw;
      plate.height = ch;
      const ctx = plate.getContext('2d');
      if (!ctx) return;

      // Dark aerospace card substrate
      ctx.fillStyle = bgCss;
      ctx.fillRect(0, 0, cw, ch);

      // Frame margin for image
      const padX = 44;
      const padTop = 76;
      const padBot = 104;
      const frameW = cw - padX * 2;
      const frameH = ch - padTop - padBot;

      // Cover-fit WebGL capture cleanly inside frame
      const srcRatio = img.width / Math.max(1, img.height);
      const dstRatio = frameW / frameH;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcRatio > dstRatio) {
        sw = img.height * dstRatio;
        sx = (img.width - sw) * 0.5;
      } else {
        sh = img.width / dstRatio;
        sy = (img.height - sh) * 0.5;
      }
      ctx.drawImage(img, sx, sy, sw, sh, padX, padTop, frameW, frameH);

      // Subtle border & glowing brackets around capture frame
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, padTop, frameW, frameH);

      // Corner bracket highlights
      ctx.strokeStyle = secondaryCss;
      ctx.lineWidth = 4;
      const br = 22;
      const corners: [number, number, number, number][] = [
        [padX, padTop, 1, 1],
        [padX + frameW, padTop, -1, 1],
        [padX, padTop + frameH, 1, -1],
        [padX + frameW, padTop + frameH, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * br, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * br);
        ctx.stroke();
      }

      // Top Header Stamp
      ctx.fillStyle = secondaryCss;
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('KINETIX // 09 HOLOGRAPHIC OPTICAL CAPTURE', padX, 40);

      ctx.textAlign = 'right';
      ctx.fillStyle = accentCss;
      ctx.fillText(styleCode, cw - padX, 40);

      // Bottom Telemetry Footer
      const utc = new Date().toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 32px "Anton", sans-serif';
      ctx.fillText(sceneTitle, padX, ch - 54);

      ctx.fillStyle = secondaryCss;
      ctx.font = '500 16px "IBM Plex Mono", monospace';
      ctx.fillText(`TELEMETRY STAMP // ${utc}`, padX, ch - 24);

      // Decorative aerospace barcode on bottom right
      for (let i = 0; i < 26; i++) {
        const bw = (i % 3) + 1.5;
        ctx.fillStyle = i % 5 === 0 ? accentCss : 'rgba(255,255,255,0.75)';
        ctx.fillRect(cw - padX - 180 + i * 7, ch - 68, bw, 46);
      }

      const outUrl = plate.toDataURL('image/png');
      if (this.imgEl) this.imgEl.src = outUrl;
      if (this.metaEl) this.metaEl.textContent = `${sceneTitle} · ${styleCode}`;
      if (this.downloadBtn) {
        const slug = sceneTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        this.downloadBtn.href = outUrl;
        this.downloadBtn.download = `kinetix-09-${slug}.png`;
      }

      this.cardEl?.classList.add('is-open');
      this.cardEl?.setAttribute('aria-hidden', 'false');
    };
    img.src = frameDataUrl;
  }
}
