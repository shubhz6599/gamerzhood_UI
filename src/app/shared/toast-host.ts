import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="host" aria-live="polite" aria-atomic="false">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast" [class]="t.kind" role="status" (click)="toasts.dismiss(t.id)">
          <span class="icon" aria-hidden="true">
            @switch (t.kind) {
              @case ('success') { ★ }
              @case ('error') { ✖ }
              @case ('warning') { ⚠ }
              @default { ℹ }
            }
          </span>
          <div class="body">
            <strong>{{ t.title }}</strong>
            <span>{{ t.message }}</span>
          </div>
          <span class="bar" [style.animation-duration.ms]="t.durationMs"></span>
        </div>
      }
    </div>
  `,
  styles: `
    .host {
      position: fixed;
      right: 16px;
      bottom: calc(16px + var(--safe-bottom));
      z-index: 10000;
      display: grid;
      gap: 10px;
      width: min(380px, calc(100vw - 32px));
      pointer-events: none;
    }
    .toast {
      --c: var(--cyan);
      position: relative;
      overflow: hidden;
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 12px 14px 14px;
      background: rgba(12, 12, 30, 0.96);
      border: 1px solid var(--c);
      border-left-width: 4px;
      border-radius: 10px;
      box-shadow: 0 0 18px color-mix(in srgb, var(--c) 40%, transparent);
      cursor: pointer;
      pointer-events: auto;
      animation: slideIn 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2);
    }
    .toast.success { --c: var(--green); }
    .toast.error { --c: var(--red); }
    .toast.warning { --c: var(--amber); }
    .icon { color: var(--c); font-size: 1.3rem; line-height: 1.2; }
    .body { display: grid; gap: 2px; font-size: 0.92rem; }
    .body strong {
      font-family: var(--font-ui);
      color: var(--c);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .bar {
      position: absolute;
      left: 0;
      bottom: 0;
      height: 3px;
      width: 100%;
      background: var(--c);
      transform-origin: left;
      animation: drain linear forwards;
    }
    @keyframes slideIn { from { transform: translateX(120%); opacity: 0; } }
    @keyframes drain { to { transform: scaleX(0); } }
    @media (max-width: 640px) {
      .host { left: 16px; right: 16px; bottom: calc(76px + var(--safe-bottom)); width: auto; }
    }
  `,
})
export class ToastHost {
  protected readonly toasts = inject(ToastService);
}
