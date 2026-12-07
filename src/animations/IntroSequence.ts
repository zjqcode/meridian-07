import gsap from 'gsap';

export interface IntroCallbacks {
  onPrepareWarp?: () => void;
  onWarpFlight?: () => void;
  onAudioPing?: () => void;
}

export class IntroSequence {
  private readonly overlay = document.getElementById('intro-overlay')!;
  private readonly backdrop = document.getElementById('intro-backdrop')!;
  private readonly counterEl = document.getElementById('intro-counter')!;
  private readonly barFillEl = document.getElementById('intro-bar-fill')!;
  private readonly statusEl = document.getElementById('intro-status')!;

  private tl: gsap.core.Timeline | null = null;
  private readonly callbacks: IntroCallbacks;

  constructor(callbacks: IntroCallbacks = {}) {
    this.callbacks = callbacks;
    document.getElementById('btn-skip-intro')?.addEventListener('click', () => this.skip());
  }

  public play(): void {
    this.tl?.kill();
    this.callbacks.onPrepareWarp?.();
    this.overlay.classList.remove('is-finished');

    gsap.set(this.backdrop, {
      opacity: 1,
      clipPath: 'circle(110% at 50% 50%)',
    });
    gsap.set('.intro-hud-layer', { opacity: 1, scale: 1 });
    gsap.set('.vf-bracket', { scale: 1.5, opacity: 0 });
    gsap.set('.reticle-r1', { rotation: 0 });
    gsap.set('.reticle-r2', { rotation: 0 });
    gsap.set('.reticle-r3', { rotation: 0 });

    gsap.set('#hero-headline .line-inner', { yPercent: 118, rotationX: 35 });
    gsap.set('.hero-kicker, .hero-sub, .hero-actions', { y: 18, opacity: 0 });
    gsap.set('#site-header', { y: -24, opacity: 0 });
    gsap.set('.hero-bottom-hud', { y: 18, opacity: 0 });

    this.statusEl.textContent = '01 // IGNITING DYSON CORE';
    const counterObj = { val: 0 };

    const tl = gsap.timeline({
      onComplete: () => {
        this.overlay.classList.add('is-finished');
      },
    });

    // Phase 1: Open optical reticle around live 3D singularity + lower-third countdown (00.0 -> 100.0)
    tl.to('.vf-bracket', { scale: 1, opacity: 1, duration: 0.65, stagger: 0.05, ease: 'expo.out' }, 0)
      .to('.reticle-r1', { rotation: 160, duration: 1.25, ease: 'power2.inOut' }, 0)
      .to('.reticle-r2', { rotation: -200, duration: 1.25, ease: 'power2.inOut' }, 0)
      .to('.reticle-r3', { rotation: 110, duration: 1.25, ease: 'power2.inOut' }, 0)
      .to(
        counterObj,
        {
          val: 100,
          duration: 1.2,
          ease: 'power3.inOut',
          onUpdate: () => {
            const v = counterObj.val;
            this.counterEl.textContent = v.toFixed(1).padStart(5, '0');
            this.barFillEl.style.width = `${v}%`;
            if (v > 42 && v <= 80) this.statusEl.textContent = '02 // ALIGNING 18 GATES';
            else if (v > 80) this.statusEl.textContent = '03 // WARP ENGAGED';
          },
        },
        0.04,
      )
      // Phase 2: Clear HUD cleanly BEFORE warp zoom so 1.25s..2.05s is 100% unobstructed 3D space flight!
      .call(
        () => {
          this.callbacks.onWarpFlight?.();
          this.callbacks.onAudioPing?.();
        },
        undefined,
        1.25,
      )
      .to('.intro-hud-layer', { opacity: 0, scale: 1.06, duration: 0.28, ease: 'power2.in' }, 1.25)
      .to(
        this.backdrop,
        {
          clipPath: 'circle(0% at 50% 50%)',
          opacity: 0,
          duration: 0.52,
          ease: 'expo.inOut',
        },
        1.28,
      )
      // Phase 3: Hero 3D Perspective Kinetic Headline Slam-In AFTER intro overlay is gone
      .to(
        '#hero-headline .line-inner',
        { yPercent: 0, rotationX: 0, duration: 0.85, stagger: 0.09, ease: 'expo.out' },
        1.98,
      )
      .to(
        '.hero-kicker, .hero-sub, .hero-actions',
        { y: 0, opacity: 1, duration: 0.65, stagger: 0.08, ease: 'power3.out' },
        2.1,
      )
      .to('#site-header', { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' }, 2.08)
      .to('.hero-bottom-hud', { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' }, 2.2);

    this.tl = tl;
  }

  public skip(): void {
    if (!this.tl) return;
    this.tl.progress(1);
    this.callbacks.onWarpFlight?.();
    this.overlay.classList.add('is-finished');
  }

  public replay(): void {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    this.play();
  }
}
