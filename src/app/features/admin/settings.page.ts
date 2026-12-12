import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ApiError, type AdminResource, type AdminSettings } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { GameLoader } from '../../shared/loaders';

type NumKey = 'slotMinutes' | 'minSlots' | 'maxSlots' | 'bookingBufferMinutes' | 'bookingWindowDays' | 'holdMinutes' | 'cancelCutoffMinutes' | 'maxActiveHoldsPerPhone';

@Component({
  selector: 'app-settings',
  imports: [GameLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="h-display"><span class="neon-text">Settings</span></h1>
    @if (!settings()) { <app-game-loader label="Loading settings" /> } @else {
      <div class="grid grid-2">
        <section class="hud stack">
          <h3>Setups and prices</h3>
          @for (r of resources(); track r.key) {
            <div class="glow-card static stack">
              <div class="row between"><strong>{{ r.name }}</strong><label class="row"><input type="checkbox" [checked]="r.active" (change)="saveResource(r, { active: chk($event) })" /> Active</label></div>
              <div class="grid grid-3">
                <label class="field">Units<input class="input" type="number" min="1" max="50" [value]="r.unitCount" (change)="saveResource(r, { unitCount: +val($event) })" /></label>
                <label class="field">Price / slot (₹)<input class="input" type="number" min="0" [value]="r.pricePerSlot" (change)="saveResource(r, { pricePerSlot: +val($event) })" /></label>
                <label class="field">Peak price (₹)<input class="input" type="number" min="0" [value]="r.peakPricePerSlot ?? ''" placeholder="none" (change)="savePeak(r, val($event))" /></label>
              </div>
            </div>
          }
        </section>

        <section class="hud stack">
          <h3>Opening hours and rules</h3>
          <div class="grid grid-3">
            <label class="field">Opens<input class="input" type="time" [value]="settings()!.openTime" (change)="saveSetting({ openTime: val($event) })" /></label>
            <label class="field">Closes<input class="input" type="time" [value]="settings()!.closeTime" (change)="saveSetting({ closeTime: val($event) })" /></label>
            @for (f of numFields; track f.key) {
              <label class="field">{{ f.label }}<input class="input" type="number" [min]="f.min" [value]="settings()![f.key]" (change)="saveNum(f.key, val($event))" /></label>
            }
            <label class="field">Peak starts<input class="input" type="time" [value]="settings()!.peakStart ?? ''" (change)="savePeakTime('peakStart', val($event))" /></label>
            <label class="field">Peak ends<input class="input" type="time" [value]="settings()!.peakEnd ?? ''" (change)="savePeakTime('peakEnd', val($event))" /></label>
          </div>
          <p class="muted small">Opening hours and slot length can only change while there are no upcoming bookings or blocks.</p>
        </section>
      </div>
    }
  `,
  styles: `.small { font-size: .8rem; }`,
})
export class SettingsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  protected readonly resources = signal<AdminResource[]>([]);
  protected readonly settings = signal<AdminSettings | null>(null);

  protected readonly numFields: Array<{ key: NumKey; label: string; min: number }> = [
    { key: 'slotMinutes', label: 'Slot length (min)', min: 15 },
    { key: 'minSlots', label: 'Min slots / booking', min: 1 },
    { key: 'maxSlots', label: 'Max slots / booking', min: 1 },
    { key: 'bookingBufferMinutes', label: 'Booking buffer (min)', min: 0 },
    { key: 'bookingWindowDays', label: 'Days bookable ahead', min: 1 },
    { key: 'holdMinutes', label: 'Hold time (min)', min: 1 },
    { key: 'cancelCutoffMinutes', label: 'Cancel cutoff (min)', min: 0 },
    { key: 'maxActiveHoldsPerPhone', label: 'Max holds / phone', min: 1 },
  ];

  ngOnInit(): void {
    void this.load();
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected chk(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  private async load(): Promise<void> {
    try {
      const [r, s] = await Promise.all([firstValueFrom(this.api.adminResources()), firstValueFrom(this.api.adminSettings())]);
      this.resources.set(r);
      this.settings.set(s);
    } catch {
      /* interceptor toasted */
    }
  }

  private fail(e: unknown): void {
    if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
  }

  protected async saveResource(r: AdminResource, patch: Partial<AdminResource>): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.patchResource(r.key, patch));
      this.resources.update((list) => list.map((x) => (x.key === r.key ? updated : x)));
      this.toast.success(`${r.name} updated`);
    } catch (e) {
      this.fail(e);
      await this.load();
    }
  }
  protected savePeak(r: AdminResource, raw: string): Promise<void> {
    return this.saveResource(r, { peakPricePerSlot: raw === '' ? null : Number(raw) });
  }

  protected async saveSetting(patch: Partial<AdminSettings>): Promise<void> {
    try {
      this.settings.set(await firstValueFrom(this.api.patchSettings(patch)));
      this.toast.success('Settings saved');
    } catch (e) {
      this.fail(e);
      await this.load();
    }
  }
  protected saveNum(key: NumKey, raw: string): Promise<void> {
    return this.saveSetting({ [key]: Number(raw) } as Partial<AdminSettings>);
  }
  protected savePeakTime(key: 'peakStart' | 'peakEnd', raw: string): Promise<void> {
    return this.saveSetting({ [key]: raw === '' ? null : raw } as Partial<AdminSettings>);
  }
}
