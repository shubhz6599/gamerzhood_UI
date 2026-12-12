import { Directive, ElementRef, OnDestroy, OnInit, inject, input, numberAttribute } from '@angular/core';

/** Adds `.in` to the element the first time it scrolls into view (CSS in styles.scss does the animation). */
@Directive({ selector: '[appReveal]', host: { class: 'reveal', '[style.--reveal-delay.ms]': 'delay()' } })
export class RevealDirective implements OnInit, OnDestroy {
  readonly delay = input(0, { alias: 'appReveal', transform: numberAttribute });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer: IntersectionObserver | null = null;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.el.classList.add('in');
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.el.classList.add('in');
          this.observer?.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    this.observer.observe(this.el);
  }
  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}

/** 3D tilt on hover. Disabled on touch devices and when the user prefers reduced motion. */
@Directive({
  selector: '[appTilt]',
  host: {
    '(pointermove)': 'move($event)',
    '(pointerleave)': 'reset()',
    style: 'transform-style: preserve-3d; will-change: transform; transition: transform 0.15s ease-out;',
  },
})
export class TiltDirective {
  readonly max = input(9, { alias: 'appTilt', transform: numberAttribute });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly enabled =
    typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  move(e: PointerEvent): void {
    if (!this.enabled || e.pointerType !== 'mouse') return;
    const r = this.el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    const m = this.max();
    this.el.style.transform = `perspective(900px) rotateX(${(-py * m).toFixed(2)}deg) rotateY(${(px * m).toFixed(2)}deg) translateZ(0)`;
  }
  reset(): void {
    this.el.style.transform = '';
  }
}
