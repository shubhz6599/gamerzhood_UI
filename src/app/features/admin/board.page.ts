import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ApiError, type Board, type BoardCell } from '../../core/models';
import { normalizeIndianPhone } from '../../core/phone';
import { SocketService } from '../../core/socket.service';
import { addDays, fmtLongDate, fmtRange, fmtTime, todayKey } from '../../core/time';
import { ToastService } from '../../core/toast.service';
import { GameLoader } from '../../shared/loaders';
import { StatusBadge } from '../../shared/status-badge';

interface Selected {
  resourceType: string;
  resourceName: string;
  unitNo: number;
  unitLabel: string;
  cell: BoardCell;
  slotEnd: string;
}

@Component({
  selector: 'app-board',
  imports: [GameLoader, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row between">
      <h1 class="h-display">Live <span class="neon-text">board</span></h1>
      <div class="row">
        <button type="button" class="neon-btn ghost sm" (click)="shift(-1)">←</button>
        <input type="date" class="input date" [value]="date()" (change)="setDate(val($event))" />
        <button type="button" class="neon-btn ghost sm" (click)="shift(1)">→</button>
        <button type="button" class="neon-btn sm" (click)="setDate(today)">Today</button>
      </div>
    </div>
    <p class="muted">{{ long(date()) }} · updates automatically</p>

    @if (!board()) {
      <app-game-loader label="Loading board" />
    } @else {
      @for (r of board()!.resources; track r.resourceType) {
        <div class="hud boardwrap">
          <h3>{{ r.name }}</h3>
          <div class="table-wrap">
            <table class="tbl grid-tbl">
              <thead><tr><th>Unit</th>@for (s of board()!.slots; track s.start) { <th>{{ time(s.start) }}</th> }</tr></thead>
              <tbody>
                @for (u of r.units; track u.unitNo) {
                  <tr>
                    <th>{{ u.label }}</th>
                    @for (c of u.cells; track c.slotStart; let i = $index) {
                      <td>
                        <button type="button" class="cell" [class]="cellClass(c)" (click)="select(r.resourceType, r.name, u.unitNo, u.label, c, i)">
                          @if (c.booking; as b) { {{ b.source === 'block' ? 'BLOCK' : (b.customerName || 'Guest') }} } @else { + }
                        </button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }

    @if (sel(); as s) {
      <div class="backdrop" (click)="close()"></div>
      <aside class="panel hud stack" role="dialog" aria-label="Slot actions">
        <div class="row between"><h3>{{ s.unitLabel }}</h3><button type="button" class="neon-btn ghost sm" (click)="close()">✕</button></div>
        <p class="muted">{{ range(s.cell.slotStart, s.slotEnd) }}</p>

        @if (s.cell.booking; as b) {
          <app-status-badge [status]="b.status" />
          @if (b.source === 'block') {
            <p>Blocked: <strong>{{ b.customerName }}</strong></p>
            <button type="button" class="neon-btn danger" [disabled]="busy()" (click)="unblock(b.groupId)">Remove block</button>
          } @else {
            <p><strong>{{ b.customerName }}</strong><br />{{ b.phone || 'No phone (walk-in)' }}<br /><span class="muted">{{ b.players }} player(s) · {{ b.source === 'walk_in' ? 'Walk-in' : 'Online' }}</span></p>
            @if (b.status === 'confirmed') {
              <div class="row">
                <button type="button" class="neon-btn success sm" [disabled]="busy()" (click)="outcome(b.groupId, 'completed')">Completed</button>
                <button type="button" class="neon-btn sm" [disabled]="busy()" (click)="outcome(b.groupId, 'no_show')">No-show</button>
              </div>
            }
            @if (b.status === 'held' || b.status === 'confirmed') {
              <button type="button" class="neon-btn danger sm" [disabled]="busy()" (click)="cancel(b.groupId)">Cancel whole booking</button>
            }
          }
        } @else {
          <h4>Walk-in booking</h4>
          <label class="field">Name<input class="input" [value]="wName()" (input)="wName.set(val($event))" /></label>
          <label class="field">Phone (optional)<input class="input" type="tel" [value]="wPhone()" (input)="wPhone.set(val($event))" /></label>
          <label class="field">Hours
            <select class="input" (change)="wHours.set(+val($event))">@for (n of hourOptions(); track n) { <option [value]="n" [selected]="n === wHours()">{{ n }}</option> }</select>
          </label>
          <button type="button" class="neon-btn primary" [disabled]="busy() || wName().trim().length < 2" (click)="walkIn()">Book now</button>
          <hr class="sep" />
          <h4>Block this slot</h4>
          <label class="field">Reason<input class="input" [value]="reason()" (input)="reason.set(val($event))" /></label>
          <div class="row">
            <button type="button" class="neon-btn sm" [disabled]="busy()" (click)="block(true)">Block this unit</button>
            <button type="button" class="neon-btn sm danger" [disabled]="busy()" (click)="block(false)">Block all units</button>
          </div>
        }
      </aside>
    }
  `,
  styles: `
    .date { width: 160px; } .boardwrap { margin-top: 18px; }
    .grid-tbl { min-width: 900px; } .grid-tbl th, .grid-tbl td { padding: 6px; text-align: center; white-space: nowrap; } .grid-tbl th:first-child { text-align: left; position: sticky; left: 0; background: var(--surface-solid); z-index: 1; }
    .cell { width: 100%; min-width: 86px; min-height: 40px; border-radius: 8px; border: 1px dashed var(--line); background: transparent; color: var(--muted); cursor: pointer; font-size: .8rem; overflow: hidden; text-overflow: ellipsis; }
    .cell:hover { border-color: var(--cyan); color: var(--cyan); }
    .cell.held { background: rgba(255,194,51,.18); border: 1px solid var(--amber); color: var(--amber); }
    .cell.confirmed { background: rgba(57,255,136,.14); border: 1px solid var(--green); color: var(--green); }
    .cell.completed { background: rgba(0,229,255,.12); border: 1px solid var(--cyan); color: var(--cyan); }
    .cell.block { background: repeating-linear-gradient(45deg, rgba(255,59,92,.2) 0 6px, transparent 6px 12px); border: 1px solid var(--red); color: var(--red); }
    .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 90; }
    .panel { position: fixed; top: 0; right: 0; bottom: 0; width: min(400px, 100%); z-index: 95; overflow-y: auto; border-radius: 0; background: var(--bg-2); padding-bottom: calc(20px + var(--safe-bottom)); }
    .sep { border: 0; border-top: 1px dashed var(--line); width: 100%; }
  `,
})
export class BoardPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly socket = inject(SocketService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh$ = new Subject<void>();

  protected readonly today = todayKey();
  protected readonly date = signal(todayKey());
  protected readonly board = signal<Board | null>(null);
  protected readonly sel = signal<Selected | null>(null);
  protected readonly busy = signal(false);

  protected readonly wName = signal('');
  protected readonly wPhone = signal('');
  protected readonly wHours = signal(1);
  protected readonly reason = signal('Maintenance');
  private selIndex = 0;

  protected readonly hourOptions = computed(() => {
    const s = this.sel();
    const b = this.board();
    if (!s || !b) return [1];
    const unit = b.resources.find((r) => r.resourceType === s.resourceType)?.units.find((u) => u.unitNo === s.unitNo);
    let n = 0;
    for (let i = this.selIndex; i < (unit?.cells.length ?? 0) && n < 4; i++) {
      if (unit!.cells[i]!.booking) break;
      n++;
    }
    return Array.from({ length: Math.max(1, n) }, (_, i) => i + 1);
  });

  protected readonly time = fmtTime;
  protected readonly range = fmtRange;
  protected readonly long = fmtLongDate;

  ngOnInit(): void {
    this.load(false);
    this.socket.watchDate(this.date());
    this.destroyRef.onDestroy(() => this.socket.unwatchDate(this.date()));
    // Any slot change refreshes the board (debounced so a burst of events causes one request).
    this.socket.slotUpdate$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh$.next());
    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh$.next());
    this.refresh$.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(true));
    // Held slots expire silently on the server, so also poll gently.
    const timer = setInterval(() => this.load(true), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  private load(background: boolean): void {
    this.api.board(this.date(), background).subscribe({ next: (b) => this.board.set(b), error: () => undefined });
  }

  protected setDate(d: string): void {
    if (!d || d === this.date()) return;
    this.socket.unwatchDate(this.date());
    this.date.set(d);
    this.board.set(null);
    this.sel.set(null);
    this.socket.watchDate(d);
    this.load(false);
  }
  protected shift(n: number): void {
    this.setDate(addDays(this.date(), n));
  }

  protected cellClass(c: BoardCell): string {
    if (!c.booking) return '';
    return c.booking.source === 'block' ? 'block' : c.booking.status;
  }

  protected select(resourceType: string, resourceName: string, unitNo: number, unitLabel: string, cell: BoardCell, index: number): void {
    const slot = this.board()?.slots[index];
    if (!slot) return;
    this.selIndex = index;
    this.wName.set('');
    this.wPhone.set('');
    this.wHours.set(1);
    this.sel.set({ resourceType, resourceName, unitNo, unitLabel, cell, slotEnd: slot.end });
  }
  protected close(): void {
    this.sel.set(null);
  }

  private async run(action: () => Promise<unknown>, ok: string): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      this.toast.success(ok);
      this.sel.set(null);
      this.load(true);
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) this.toast.error(e.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected walkIn(): Promise<void> {
    const s = this.sel();
    const b = this.board();
    if (!s || !b) return Promise.resolve();
    const starts = b.slots.slice(this.selIndex, this.selIndex + this.wHours()).map((x) => x.start);
    const phone = normalizeIndianPhone(this.wPhone());
    if (this.wPhone().trim() && !phone) {
      this.toast.error('Enter a valid 10-digit mobile number or leave it empty.');
      return Promise.resolve();
    }
    return this.run(
      () => firstValueFrom(this.api.walkIn({
        resourceType: s.resourceType, date: this.date(), slotStarts: starts,
        customer: { name: this.wName().trim(), ...(phone ? { phone } : {}) }, players: 1,
        idempotencyKey: crypto.randomUUID(),
      })),
      'Walk-in booked',
    );
  }

  protected block(singleUnit: boolean): Promise<void> {
    const s = this.sel();
    if (!s) return Promise.resolve();
    return this.run(async () => {
      const res = await firstValueFrom(this.api.block({
        resourceType: s.resourceType, date: this.date(), slotStarts: [s.cell.slotStart],
        ...(singleUnit ? { unitNo: s.unitNo } : {}), reason: this.reason().trim() || 'Blocked',
      }));
      if (res.skipped.length) this.toast.info(`${res.skipped.length} unit(s) were already booked and were left untouched.`);
    }, 'Slot blocked');
  }
  protected unblock(groupId: string): Promise<void> {
    return this.run(() => firstValueFrom(this.api.unblock(groupId)), 'Block removed');
  }
  protected cancel(groupId: string): Promise<void> {
    if (!confirm('Cancel this entire booking (all its slots)?')) return Promise.resolve();
    return this.run(() => firstValueFrom(this.api.adminCancel(groupId)), 'Booking cancelled');
  }
  protected outcome(groupId: string, status: 'completed' | 'no_show'): Promise<void> {
    return this.run(() => firstValueFrom(this.api.setOutcome(groupId, status)), status === 'completed' ? 'Marked completed' : 'Marked no-show');
  }
}
