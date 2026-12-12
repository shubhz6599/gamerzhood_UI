import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ApiError, type GroupView } from '../../core/models';
import { maskPhone, normalizeIndianPhone } from '../../core/phone';
import { safeSession } from '../../core/storage';
import { fmtLongDate, fmtRange, inr } from '../../core/time';
import { ToastService } from '../../core/toast.service';
import { GameLoader } from '../../shared/loaders';
import { StatusBadge } from '../../shared/status-badge';

const KEY = 'gh_otp';

@Component({
  selector: 'app-my-bookings',
  imports: [RouterLink, StatusBadge, GameLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container page">
      <h1 class="h-display">My <span class="neon-text">bookings</span></h1>

      @if (!token()) {
        <form class="hud stack narrow" (submit)="$event.preventDefault(); sent() ? verify() : send()">
          <h3>Verify your number</h3>
          <p class="muted">We send a 6-digit code by SMS so only you can see your bookings.</p>
          <label class="field">Mobile number
            <input class="input" type="tel" inputmode="numeric" autocomplete="tel" placeholder="98765 43210" [value]="phone()" (input)="phone.set(val($event))" [disabled]="sent()" />
          </label>
          @if (sent()) {
            <label class="field">6-digit code
              <input class="input" inputmode="numeric" maxlength="6" autocomplete="one-time-code" [value]="code()" (input)="code.set(val($event))" />
            </label>
          }
          <div class="row">
            <button type="submit" class="neon-btn primary" [disabled]="busy() || !normalized() || (sent() && code().length !== 6)">
              @if (busy()) { <span class="spinner"></span> } {{ sent() ? 'Verify' : 'Send code' }}
            </button>
            @if (sent()) { <button type="button" class="neon-btn ghost sm" (click)="sent.set(false)">Change number</button> }
          </div>
        </form>
      } @else {
        <div class="row between">
          <div class="tabs" role="tablist">
            <button type="button" role="tab" [attr.aria-selected]="scope() === 'upcoming'" [class.on]="scope() === 'upcoming'" (click)="setScope('upcoming')">Upcoming</button>
            <button type="button" role="tab" [attr.aria-selected]="scope() === 'past'" [class.on]="scope() === 'past'" (click)="setScope('past')">Past</button>
          </div>
          <button type="button" class="neon-btn ghost sm" (click)="signOut()">Switch number</button>
        </div>

        @if (loading()) {
          <app-game-loader label="Loading your bookings" />
        } @else if (items().length === 0) {
          <div class="hud center stack"><p class="muted">No {{ scope() }} bookings.</p><a routerLink="/book" class="neon-btn primary">Book a slot</a></div>
        } @else {
          <div class="grid grid-2">
            @for (b of items(); track b.groupId) {
              <article class="glow-card static stack">
                <div class="row between"><strong>{{ b.resourceType === 'ps5' ? 'PS5 Station' : 'Racing Simulator' }}</strong><app-status-badge [status]="b.status" /></div>
                <span class="muted">{{ long(b.dateKey) }}</span>
                <span>{{ range(b.slots[0].slotStart, b.slots[b.slots.length - 1].slotEnd) }}</span>
                <div class="row between"><span class="muted small">ID {{ b.groupId.slice(0, 8).toUpperCase() }}</span><strong>{{ money(b.total) }}</strong></div>
                @if (scope() === 'upcoming' && (b.status === 'confirmed' || b.status === 'held')) {
                  <button type="button" class="neon-btn danger sm" [disabled]="cancelling() === b.groupId" (click)="cancel(b)">Cancel booking</button>
                }
              </article>
            }
          </div>
        }
      }
    </section>
  `,
  styles: `
    .page { padding: 24px 0 120px; } .narrow { max-width: 480px; margin-top: 18px; } .small { font-size: .8rem; }
    .tabs { display: flex; gap: 6px; margin: 18px 0; }
    .tabs button { background: none; border: 1px solid var(--line); color: var(--muted); padding: 8px 18px; border-radius: 8px; cursor: pointer; font-family: var(--font-ui); font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .tabs button.on { color: var(--cyan); border-color: var(--cyan); background: rgba(0,229,255,.08); }
  `,
})
export class MyBookingsPage {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  protected readonly phone = signal('');
  protected readonly code = signal('');
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);
  protected readonly token = signal<string | null>(safeSession.get<{ token: string }>(KEY)?.token ?? null);
  protected readonly scope = signal<'upcoming' | 'past'>('upcoming');
  protected readonly items = signal<GroupView[]>([]);
  protected readonly loading = signal(false);
  protected readonly cancelling = signal<string | null>(null);
  protected readonly normalized = computed(() => normalizeIndianPhone(this.phone()));

  protected readonly range = fmtRange;
  protected readonly long = fmtLongDate;
  protected readonly money = inr;

  constructor() {
    if (this.token()) void this.load();
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected async send(): Promise<void> {
    const p = this.normalized();
    if (!p) return;
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.requestOtp(p));
      this.sent.set(true);
      this.toast.success(res.devCode ? `Dev code: ${res.devCode}` : `Code sent to ${maskPhone(p)}`, 'Code sent');
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async verify(): Promise<void> {
    const p = this.normalized();
    if (!p) return;
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.verifyOtp(p, this.code()));
      safeSession.set(KEY, { token: res.otpToken, phone: p });
      this.token.set(res.otpToken);
      this.code.set('');
      await this.load();
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected setScope(s: 'upcoming' | 'past'): void {
    this.scope.set(s);
    void this.load();
  }

  protected signOut(): void {
    safeSession.remove(KEY);
    this.token.set(null);
    this.items.set([]);
    this.sent.set(false);
  }

  private async load(): Promise<void> {
    const t = this.token();
    if (!t) return;
    this.loading.set(true);
    try {
      this.items.set(await firstValueFrom(this.api.myBookings(t, this.scope())));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401)) {
        this.signOut();
        this.toast.warning('Please verify your number again.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  protected async cancel(b: GroupView): Promise<void> {
    if (!confirm('Cancel this booking?')) return;
    this.cancelling.set(b.groupId);
    try {
      await firstValueFrom(this.api.cancel(b.groupId, b.customer.phone));
      this.toast.info('Booking cancelled.');
      await this.load();
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
    } finally {
      this.cancelling.set(null);
    }
  }
}
