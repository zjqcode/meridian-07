import { ScrollTrigger } from 'gsap/ScrollTrigger';

interface LutSample {
  len: number;
  x: number;
  y: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export class LightThread {
  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly maskEl: SVGMaskElement;
  private readonly maskPath: SVGPathElement;
  private readonly basePath: SVGPathElement;
  private readonly litPath: SVGPathElement;
  private readonly nodeGroup: SVGGElement;
  private readonly cometGroup: SVGGElement;

  private totalLen = 0;
  private lut: LutSample[] = [];
  private resizeTimer = 0;
  private lastScrollY = 0;
  private lastVh = window.innerHeight;

  constructor(root: HTMLElement) {
    this.root = root;

    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', 'light-thread');
    this.svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(SVG_NS, 'defs');
    this.maskEl = document.createElementNS(SVG_NS, 'mask');
    this.maskEl.setAttribute('id', 'thread-mask');
    this.maskEl.setAttribute('maskUnits', 'userSpaceOnUse');

    this.maskPath = document.createElementNS(SVG_NS, 'path');
    this.maskPath.setAttribute('class', 'thread-mask-path');
    this.maskPath.setAttribute('fill', 'none');
    this.maskPath.setAttribute('stroke', '#fff');
    this.maskPath.setAttribute('stroke-width', '12');
    this.maskEl.appendChild(this.maskPath);
    defs.appendChild(this.maskEl);

    this.basePath = document.createElementNS(SVG_NS, 'path');
    this.basePath.setAttribute('class', 'thread-base');

    this.litPath = document.createElementNS(SVG_NS, 'path');
    this.litPath.setAttribute('class', 'thread-lit');
    this.litPath.setAttribute('mask', 'url(#thread-mask)');

    this.nodeGroup = document.createElementNS(SVG_NS, 'g');
    this.nodeGroup.setAttribute('class', 'thread-node');
    const c1 = document.createElementNS(SVG_NS, 'circle');
    c1.setAttribute('r', '22');
    const c2 = document.createElementNS(SVG_NS, 'circle');
    c2.setAttribute('r', '40');
    this.nodeGroup.append(c1, c2);

    this.cometGroup = document.createElementNS(SVG_NS, 'g');
    this.cometGroup.setAttribute('class', 'thread-comet');
    const halo = document.createElementNS(SVG_NS, 'circle');
    halo.setAttribute('class', 'comet-halo');
    halo.setAttribute('r', '10');
    const core = document.createElementNS(SVG_NS, 'circle');
    core.setAttribute('class', 'comet-core');
    core.setAttribute('r', '3.5');
    this.cometGroup.append(halo, core);
    this.cometGroup.style.opacity = '0';

    this.svg.append(defs, this.basePath, this.litPath, this.nodeGroup, this.cometGroup);
    this.root.prepend(this.svg);

    this.build();
    requestAnimationFrame(() => this.build());

    window.addEventListener('load', () => this.build());
    document.fonts?.ready.then(() => this.build());

    const ro = new ResizeObserver(() => {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.build(), 150);
    });
    ro.observe(this.root);

    ScrollTrigger.addEventListener('refresh', () => this.build());
  }

  public build(): void {
    const hero = document.getElementById('sec-hero');
    const visual = document.getElementById('sec-visual');
    const lab = document.getElementById('sec-lab');
    const works = document.getElementById('sec-works');
    const gallery = document.getElementById('sec-gallery');
    const footer = document.getElementById('sec-footer');
    if (!hero || !visual || !lab || !works || !gallery || !footer) return;

    const rootRect = this.root.getBoundingClientRect();
    const w = this.root.clientWidth || window.innerWidth;
    const h = Math.max(this.root.scrollHeight, this.root.offsetHeight);
    if (w <= 0 || h <= 0) return;

    const rel = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top - rootRect.top,
        bottom: r.bottom - rootRect.top,
        height: r.height,
      };
    };

    const rHero = rel(hero);
    const rVisual = rel(visual);
    const rLab = rel(lab);
    const rWorks = rel(works);
    const rGallery = rel(gallery);
    const rFooter = rel(footer);

    const pts = [
      { x: 0.5 * w, y: rHero.bottom },
      { x: 0.92 * w, y: rVisual.top + 0.5 * rVisual.height },
      { x: 0.08 * w, y: rLab.top + 60 },
      { x: 0.94 * w, y: rLab.bottom - 40 },
      { x: 0.06 * w, y: rWorks.top + 0.5 * rWorks.height },
      { x: 0.92 * w, y: rGallery.top + 80 },
      { x: 0.5 * w, y: rFooter.top - 56 },
    ];

    for (let i = 1; i < pts.length; i++) {
      if (pts[i].y <= pts[i - 1].y) {
        pts[i].y = pts[i - 1].y + 1;
      }
    }

    let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dy = b.y - a.y;
      d += ` C ${a.x.toFixed(1)},${(a.y + dy * 0.5).toFixed(1)} ${b.x.toFixed(1)},${(b.y - dy * 0.5).toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
    }

    this.svg.setAttribute('width', String(w));
    this.svg.setAttribute('height', String(h));
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.maskEl.setAttribute('x', '0');
    this.maskEl.setAttribute('y', '0');
    this.maskEl.setAttribute('width', String(w));
    this.maskEl.setAttribute('height', String(h));

    this.basePath.setAttribute('d', d);
    this.litPath.setAttribute('d', d);
    this.maskPath.setAttribute('d', d);

    this.totalLen = this.maskPath.getTotalLength();
    this.maskPath.style.strokeDasharray = `${this.totalLen}`;

    const samples = 600;
    const lut: LutSample[] = new Array(samples + 1);
    for (let i = 0; i <= samples; i++) {
      const len = (i / samples) * this.totalLen;
      const pt = this.maskPath.getPointAtLength(len);
      lut[i] = { len, x: pt.x, y: pt.y };
    }
    this.lut = lut;

    const p6 = pts[pts.length - 1];
    this.nodeGroup.setAttribute('transform', `translate(${p6.x.toFixed(1)}, ${p6.y.toFixed(1)})`);

    this.update(this.lastScrollY, this.lastVh);
  }

  public update(scrollY: number, vh: number): void {
    this.lastScrollY = scrollY;
    this.lastVh = vh;
    const n = this.lut.length;
    if (n < 2 || this.totalLen <= 0) return;

    const targetY = scrollY + 0.62 * vh;
    const first = this.lut[0];
    const last = this.lut[n - 1];

    if (targetY <= first.y) {
      this.maskPath.style.strokeDashoffset = `${this.totalLen.toFixed(2)}`;
      this.cometGroup.style.opacity = '0';
      return;
    }

    this.cometGroup.style.opacity = '1';

    if (targetY >= last.y) {
      this.maskPath.style.strokeDashoffset = '0';
      this.cometGroup.setAttribute('transform', `translate(${last.x.toFixed(1)}, ${last.y.toFixed(1)})`);
      return;
    }

    let lo = 0;
    let hi = n - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.lut[mid].y < targetY) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const a = this.lut[lo];
    const b = this.lut[hi];
    const span = Math.max(0.0001, b.y - a.y);
    const t = Math.min(1, Math.max(0, (targetY - a.y) / span));

    const len = a.len + (b.len - a.len) * t;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;

    this.maskPath.style.strokeDashoffset = `${Math.max(0, this.totalLen - len).toFixed(2)}`;
    this.cometGroup.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
  }
}
