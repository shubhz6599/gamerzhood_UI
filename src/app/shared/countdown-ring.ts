import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';

/**
 * Circular countdown to a server deadline. `offsetMs` is (serverTime - clientTime) so a wrong phone clock
 * cannot make the timer lie. Emits `expired` once when it reaches zero.
 */
@Component({
  selector: 'app-countdown-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ring" [class.low]="low()" role="timer" [attr.aria-label]="'Time left to confirm ' + label()">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" class="track" />
        <circle cx="50" cy="50" r="44" class="prog" [style.stroke-dashoffset]="dashOffset()" />
      </svg>
      <div class="txt">
        <strong>{{ label() }}</strong>
        <small>to confirm</small>
      </div>
    </div>
  `,
  styles: `
    .ring { position: relative; width: 150px; height: 150px; margin-inline: auto; }
    svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    circle { fill: none; stroke-width: 7; }
    .track { stroke: rgba(255, 255, 255, 0.1); }
    .prog { stroke: var(--cyan); stroke-linecap: round; stroke-dasharray: 276.46; transition: stroke-dashoffset 0.4s linear, stroke 0.3s; filter: drop-shadow(0 0 6px var(--cyan)); }
    .low .prog { stroke: var(--red); filter: drop-shadow(0 0 8px var(--red)); }
    .txt { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
    strong { font-family: var(--font-display); font-size: 1.7rem; }
    small { color: var(--muted); text-transform: uppercase; letter-spacing: 0.14em; font-size: 0.7rem; }
    .low strong { color: var(--red); animation: blink 1s steps(2) infinite; }
  `,
})
export class CountdownRing {
  readonly deadline = input.required<string>();
  readonly totalSeconds = input(300);
  readonly offsetMs = input(0);
  readonly expired = output<void>();

  private readonly now = signal(Date.now());
  private fired = false;

  protected readonly remaining = computed(() =>
    Math.max(0, Math.ceil((Date.parse(this.deadline()) - (this.now() + this.offsetMs())) / 1000)),
  );
  protected readonly label = computed(() => {
    const r = this.remaining();
    return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
  });
  protected readonly low = computed(() => this.remaining() <= 60);
  protected readonly dashOffset = computed(() => 276.46 * (1 - Math.min(1, this.remaining() / this.totalSeconds())));

  constructor() {
    const timer = setInterval(() => {
      this.now.set(Date.now());
      if (!this.fired && this.remaining() === 0) {
        this.fired = true;
        this.expired.emit();
      }
    }, 500);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
