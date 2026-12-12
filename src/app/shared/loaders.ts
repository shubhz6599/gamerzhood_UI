import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { LoaderService } from '../core/loader.service';

/** Thin XP-bar style progress strip at the very top, driven by the HTTP interceptor. */
@Component({
  selector: 'app-xp-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loader.active()) {
      <div class="xp" role="progressbar" aria-label="Loading"><span></span></div>
    }
  `,
  styles: `
    .xp { position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 10001; background: rgba(255,255,255,0.05); overflow: hidden; }
    span {
      display: block; height: 100%; width: 40%;
      background: linear-gradient(90deg, var(--cyan), var(--magenta));
      box-shadow: 0 0 12px var(--cyan);
      animation: run 1.1s ease-in-out infinite;
    }
    @keyframes run { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
  `,
})
export class XpBar {
  protected readonly loader = inject(LoaderService);
}

/** "Press Start" boot screen, shown once per visit. */
@Component({
  selector: 'app-boot-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div class="boot" [class.out]="leaving()" role="status" aria-label="Loading Gamerzhood">
        <div class="logo h-display"><span class="neon-text">GAMERZ</span>HOOD</div>
        <div class="bar"><span></span></div>
        <div class="line">LOADING ASSETS<span class="dots"></span></div>
        <div class="hint">Insert coin to continue</div>
      </div>
    }
  `,
  styles: `
    .boot {
      position: fixed; inset: 0; z-index: 20000; display: grid; place-content: center; justify-items: center; gap: 18px;
      background: var(--bg); transition: opacity 0.5s, transform 0.5s;
    }
    .boot.out { opacity: 0; transform: scale(1.04); pointer-events: none; }
    .logo { font-size: clamp(2rem, 8vw, 3.6rem); letter-spacing: 0.1em; }
    .bar { width: min(320px, 70vw); height: 10px; border: 1px solid var(--cyan); border-radius: 3px; padding: 2px; box-shadow: var(--glow-cyan); }
    .bar span { display: block; height: 100%; background: repeating-linear-gradient(90deg, var(--cyan) 0 10px, transparent 10px 14px); animation: fill 1.3s steps(24) forwards; width: 0; }
    .line { font-family: var(--font-ui); letter-spacing: 0.3em; color: var(--muted); font-size: 0.9rem; }
    .dots::after { content: ''; animation: dots 1s steps(4) infinite; }
    .hint { font-family: var(--font-ui); letter-spacing: 0.25em; color: var(--magenta); text-transform: uppercase; animation: blink 1s steps(2) infinite; font-size: 0.85rem; }
    @keyframes fill { to { width: 100%; } }
    @keyframes dots { 0% { content: ''; } 25% { content: '.'; } 50% { content: '..'; } 75% { content: '...'; } }
  `,
})
export class BootLoader {
  protected readonly visible = signal(!this.seen());
  protected readonly leaving = signal(false);

  constructor() {
    if (!this.visible()) return;
    setTimeout(() => this.leaving.set(true), 1500);
    setTimeout(() => {
      this.visible.set(false);
      try {
        sessionStorage.setItem('gh_booted', '1');
      } catch {
        /* ignore */
      }
    }, 2000);
  }

  private seen(): boolean {
    try {
      return sessionStorage.getItem('gh_booted') === '1';
    } catch {
      return false;
    }
  }
}

/** Section loader. variant="rev" = racing rev gauge, "pad" = generic gamepad button shapes. */
@Component({
  selector: 'app-game-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap" role="status" [attr.aria-label]="label()">
      @if (variant() === 'rev') {
        <svg viewBox="0 0 120 70" width="120" height="70" aria-hidden="true">
          <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="8" stroke-linecap="round" />
          <path class="arc" d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="url(#g)" stroke-width="8" stroke-linecap="round" pathLength="100" />
          <line class="needle" x1="60" y1="62" x2="60" y2="22" stroke="var(--red)" stroke-width="3" stroke-linecap="round" />
          <defs><linearGradient id="g"><stop offset="0" stop-color="#00e5ff" /><stop offset="1" stop-color="#ff3b5c" /></linearGradient></defs>
        </svg>
      } @else {
        <div class="pad" aria-hidden="true">
          <span class="s tri">△</span><span class="s cir">○</span><span class="s crs">✕</span><span class="s sqr">□</span>
        </div>
      }
      <span class="txt">{{ label() }}</span>
    </div>
  `,
  styles: `
    .wrap { display: grid; justify-items: center; gap: 10px; padding: 28px 0; }
    .txt { font-family: var(--font-ui); letter-spacing: 0.25em; text-transform: uppercase; color: var(--muted); font-size: 0.85rem; }
    .arc { stroke-dasharray: 100; stroke-dashoffset: 100; animation: gauge 1.4s ease-in-out infinite alternate; }
    .needle { transform-origin: 60px 62px; animation: needle 1.4s ease-in-out infinite alternate; }
    @keyframes gauge { to { stroke-dashoffset: 8; } }
    @keyframes needle { from { transform: rotate(-80deg); } to { transform: rotate(75deg); } }
    .pad { display: flex; gap: 14px; font-size: 1.8rem; font-family: var(--font-display); }
    .s { animation: hop 1.2s ease-in-out infinite; }
    .tri { color: var(--green); }
    .cir { color: var(--red); animation-delay: 0.15s; }
    .crs { color: var(--cyan); animation-delay: 0.3s; }
    .sqr { color: var(--magenta); animation-delay: 0.45s; }
    @keyframes hop { 0%, 60%, 100% { transform: translateY(0); opacity: 0.5; } 30% { transform: translateY(-12px); opacity: 1; } }
  `,
})
export class GameLoader {
  readonly variant = input<'rev' | 'pad'>('pad');
  readonly label = input('Loading');
}
