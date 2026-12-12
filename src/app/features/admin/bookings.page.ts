import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ApiError, type BookingRow, type BookingStatus, type Paged } from '../../core/models';
import { fmtLongDate, fmtRange, inr } from '../../core/time';
import { ToastService } from '../../core/toast.service';
import { GameLoader } from '../../shared/loaders';
import { StatusBadge } from '../../shared/status-badge';

@Component({
  selector: 'app-bookings',
  imports: [GameLoader, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="h-display">All <span class="neon-text">bookings</span></h1>
    <form class="filters row" (submit)="$event.preventDefault(); apply()">
      <input class="input f" type="search" placeholder="Name, phone or ID" [value]="q()" (input)="q.set(val($event))" />
      <input class="input f" type="date" [value]="date()" (change)="date.set(val($event))" />
      <select class="input f" (change)="status.set(val($event))">
        <option value="">Any status</option>
        @for (s of statuses; track s) { <option [value]="s" [selected]="status() === s">{{ s }}</option> }
      </select>
      <select class="input f" (change)="resource.set(val($event))">
        <option value="">All setups</option><option value="racing_simulator" [selected]="resource() === 'racing_simulator'">Racing simulator</option><option value="ps5" [selected]="resource() === 'ps5'">PS5</option>
      </select>
      <button type="submit" class="neon-btn sm">Search</button>
      <button type="button" class="neon-btn ghost sm" (click)="reset()">Reset</button>
    </form>

    @if (loading() && !data()) { <app-game-loader label="Loading bookings" /> }
    @else if (data(); as d) {
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>When</th><th>Customer</th><th>Setup</th><th>Status</th><th>Amount</th><th></th></tr></thead>
          <tbody>
            @for (b of d.items; track b._id) {
              <tr>
                <td>{{ long(b.dateKey) }}<br /><span class="muted">{{ range(b.firstSlot, b.lastSlotEnd) }}</span></td>
                <td>{{ b.customer.name }}<br /><span class="muted">{{ b.customer.phone || 'walk-in' }}</span></td>
                <td>{{ b.resourceType === 'ps5' ? 'PS5' : 'Simulator' }} <span class="muted">×{{ b.slotCount }}h · {{ b.source === 'walk_in' ? 'walk-in' : 'online' }}</span></td>
                <td>@for (s of b.statuses; track s) { <app-status-badge [status]="s" /> }</td>
                <td>{{ money(b.total) }}</td>
                <td class="acts">
                  @if (has(b, 'confirmed')) {
                    <button type="button" class="neon-btn success sm" (click)="outcome(b, 'completed')">Done</button>
                    <button type="button" class="neon-btn sm" (click)="outcome(b, 'no_show')">No-show</button>
                  }
                  @if (has(b, 'confirmed') || has(b, 'held')) { <button type="button" class="neon-btn danger sm" (click)="cancel(b)">Cancel</button> }
                </td>
              </tr>
            } @empty { <tr><td colspan="6" class="center muted">No bookings found</td></tr> }
          </tbody>
        </table>
      </div>
      <div class="row between pager">
        <span class="muted">{{ d.total }} bookings · page {{ d.page }} of {{ d.pages }}</span>
        <div class="row">
          <button type="button" class="neon-btn ghost sm" [disabled]="d.page <= 1" (click)="go(d.page - 1)">Prev</button>
          <button type="button" class="neon-btn ghost sm" [disabled]="d.page >= d.pages" (click)="go(d.page + 1)">Next</button>
        </div>
      </div>
    }
  `,
  styles: `.filters { margin: 16px 0; } .f { width: auto; min-width: 150px; flex: 1 1 150px; } .acts { white-space: nowrap; display: flex; gap: 6px; } .pager { margin-top: 14px; }`,
})
export class BookingsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  protected readonly statuses: BookingStatus[] = ['held', 'confirmed', 'completed', 'cancelled', 'expired', 'no_show'];
  protected readonly q = signal('');
  protected readonly date = signal('');
  protected readonly status = signal('');
  protected readonly resource = signal('');
  protected readonly data = signal<Paged<BookingRow> | null>(null);
  protected readonly loading = signal(false);

  protected readonly long = fmtLongDate;
  protected readonly range = fmtRange;
  protected readonly money = inr;

  ngOnInit(): void {
    void this.load(1);
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected has(b: BookingRow, s: BookingStatus): boolean {
    return b.statuses.includes(s);
  }
  protected apply(): void {
    void this.load(1);
  }
  protected reset(): void {
    this.q.set('');
    this.date.set('');
    this.status.set('');
    this.resource.set('');
    void this.load(1);
  }
  protected go(page: number): void {
    void this.load(page);
  }

  private async load(page: number): Promise<void> {
    this.loading.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.adminBookings({ q: this.q(), date: this.date(), status: this.status(), resourceType: this.resource(), page, limit: 20 })));
    } catch {
      /* interceptor already informed the user */
    } finally {
      this.loading.set(false);
    }
  }

  private async act(fn: () => Promise<unknown>, ok: string, page: number): Promise<void> {
    try {
      await fn();
      this.toast.success(ok);
      await this.load(page);
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
    }
  }
  protected cancel(b: BookingRow): Promise<void> {
    if (!confirm('Cancel this booking?')) return Promise.resolve();
    return this.act(() => firstValueFrom(this.api.adminCancel(b._id)), 'Booking cancelled', this.data()?.page ?? 1);
  }
  protected outcome(b: BookingRow, s: 'completed' | 'no_show'): Promise<void> {
    return this.act(() => firstValueFrom(this.api.setOutcome(b._id, s)), s === 'completed' ? 'Marked completed' : 'Marked no-show', this.data()?.page ?? 1);
  }
}
