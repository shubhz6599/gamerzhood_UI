import { Injectable, computed, signal } from '@angular/core';

/** Counter based: the loader stays visible until EVERY in-flight request has finished. */
@Injectable({ providedIn: 'root' })
export class LoaderService {
  private readonly pending = signal(0);
  private readonly visibleFlag = signal(false);
  private showTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  /** True when at least one tracked request is running (after a short delay so quick calls do not flicker). */
  readonly active = computed(() => this.visibleFlag());

  start() {
    this.pending.update((n) => n + 1);
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (!this.visibleFlag() && !this.showTimer) {
      this.showTimer = setTimeout(() => {
        this.showTimer = null;
        if (this.pending() > 0) this.visibleFlag.set(true);
      }, 150);
    }
  }

  stop() {
    this.pending.update((n) => Math.max(0, n - 1));
    if (this.pending() === 0) {
      if (this.showTimer) {
        clearTimeout(this.showTimer);
        this.showTimer = null;
      }
      // Keep the bar for a moment so it visibly "completes".
      this.hideTimer = setTimeout(() => {
        this.hideTimer = null;
        if (this.pending() === 0) this.visibleFlag.set(false);
      }, 250);
    }
  }
}
