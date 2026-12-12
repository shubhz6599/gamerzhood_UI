import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { Summary } from '../../core/models';
import { addDays, fmtShortDate, inr, todayKey } from '../../core/time';
import { GameLoader } from '../../shared/loaders';

@Component({
  selector: 'app-reports',
  imports: [GameLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row between">
      <h1 class="h-display"><span class="neon-text">Reports</span></h1>
      <div class="row">
        <input type="date" class="input d" [value]="from()" (change)="from.set(val($event))" />
        <input type="date" class="input d" [value]="to()" (change)="to.set(val($event))" />
        <button type="button" class="neon-btn sm" (click)="load()">Apply</button>
        <button type="button" class="neon-btn ghost sm" (click)="preset(7)">7d</button>
        <button type="button" class="neon-btn ghost sm" (click)="preset(30)">30d</button>
      </div>
    </div>

    @if (loading() && !data()) { <app-game-loader variant="rev" label="Crunching numbers" /> }
    @else if (data(); as d) {
      <div class="grid grid-3 kpis">
        <div class="hud"><small class="muted">Revenue</small><strong class="h-display big">{{ money(d.totalRevenue) }}</strong></div>
        <div class="hud"><small class="muted">Booked hours</small><strong class="h-display big">{{ d.totalBookedSlots }}</strong></div>
        @for (r of d.perResource; track r.resourceType) {
          <div class="hud">
            <small class="muted">{{ r.name }} occupancy</small>
            <strong class="h-display big">{{ r.occupancyPercent }}%</strong>
            <div class="meter"><span [style.width.%]="r.occupancyPercent"></span></div>
            <small class="muted">{{ r.bookedSlots }} / {{ r.capacitySlots }} hours · {{ money(r.revenue) }}</small>
          </div>
        }
      </div>

      <div class="hud" style="margin-top:18px">
        <h3>Revenue per day</h3>
        <div class="bars" role="img" aria-label="Revenue per day bar chart">
          @for (day of d.perDay; track day.date) {
            <div class="bar" [title]="short(day.date) + ': ' + money(day.revenue)">
              <span [style.height.%]="max() ? (day.revenue / max()) * 100 : 0"></span>
              <small>{{ short(day.date) }}</small>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .d { width: 150px; } .kpis { margin-top: 18px; } .big { display: block; font-size: 1.8rem; color: var(--cyan); margin: 6px 0; }
    .meter { height: 8px; border-radius: 6px; background: rgba(255,255,255,.08); overflow: hidden; margin: 6px 0; } .meter span { display: block; height: 100%; background: linear-gradient(90deg, var(--cyan), var(--magenta)); }
    .bars { display: flex; align-items: flex-end; gap: 6px; height: 200px; overflow-x: auto; padding-top: 10px; }
    .bar { flex: 1 0 26px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
    .bar span { width: 100%; min-height: 2px; background: linear-gradient(180deg, var(--magenta), var(--purple)); border-radius: 4px 4px 0 0; box-shadow: 0 0 10px rgba(255,43,214,.35); }
    .bar small { font-size: .62rem; color: var(--muted); white-space: nowrap; }
  `,
})
export class ReportsPage implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly from = signal(addDays(todayKey(), -6));
  protected readonly to = signal(todayKey());
  protected readonly data = signal<Summary | null>(null);
  protected readonly loading = signal(false);
  protected readonly max = computed(() => Math.max(0, ...(this.data()?.perDay.map((d) => d.revenue) ?? [0])));

  protected readonly money = inr;
  protected readonly short = fmtShortDate;

  ngOnInit(): void {
    void this.load();
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected preset(days: number): void {
    this.to.set(todayKey());
    this.from.set(addDays(todayKey(), -(days - 1)));
    void this.load();
  }
  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.summary(this.from(), this.to())));
    } catch {
      /* interceptor toasted */
    } finally {
      this.loading.set(false);
    }
  }
}
