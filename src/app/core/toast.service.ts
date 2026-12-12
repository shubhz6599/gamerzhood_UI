import { Injectable, signal } from '@angular/core';
import { safeLocal } from './storage';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  message: string;
  durationMs: number;
}

const TITLES: Record<ToastKind, string> = {
  success: 'Achievement unlocked',
  error: 'Mission failed',
  warning: 'Heads up',
  info: 'Info',
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  /** Muted by default. Sounds only play after the player turns them on. */
  readonly soundEnabled = signal(safeLocal.get('gh_sound') === '1');
  private nextId = 1;
  private audio: AudioContext | null = null;

  success(message: string, title?: string) {
    this.push('success', message, title);
  }
  error(message: string, title?: string) {
    this.push('error', message, title, 6500);
  }
  warning(message: string, title?: string) {
    this.push('warning', message, title, 5500);
  }
  info(message: string, title?: string) {
    this.push('info', message, title);
  }

  dismiss(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  toggleSound() {
    const next = !this.soundEnabled();
    this.soundEnabled.set(next);
    safeLocal.set('gh_sound', next ? '1' : '0');
    if (next) this.beep('success');
  }

  private push(kind: ToastKind, message: string, title?: string, durationMs = 4500) {
    const id = this.nextId++;
    // Keep the stack readable: at most 4 toasts, drop the oldest.
    this.toasts.update((list) => [...list.slice(-3), { id, kind, title: title ?? TITLES[kind], message, durationMs }]);
    setTimeout(() => this.dismiss(id), durationMs);
    this.beep(kind);
  }

  private beep(kind: ToastKind) {
    if (!this.soundEnabled()) return;
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const freq = { success: 880, info: 660, warning: 440, error: 220 }[kind];
      osc.type = kind === 'error' ? 'sawtooth' : 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      /* audio not available */
    }
  }
}
