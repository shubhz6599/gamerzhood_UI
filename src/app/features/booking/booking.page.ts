import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import type { GroupView } from '../../core/models';
import { SocketService } from '../../core/socket.service';
import { dayOf, fmtLongDate, fmtRange, fmtTime, inr, monthOf, todayKey, weekdayOf } from '../../core/time';
import { BookingStore, priceFor, type Step } from '../../state/booking.store';
import { CountdownRing } from '../../shared/countdown-ring';
import { GameLoader } from '../../shared/loaders';
import { StatusBadge } from '../../shared/status-badge';

@Component({
  selector: 'app-booking',
  imports: [RouterLink, CountdownRing, GameLoader, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container page">
      <h1 class="h-display title">Book your <span class="neon-text">slot</span></h1>

      <!-- stepper -->
      <ol class="stepper" aria-label="Booking steps">
        @for (s of stepLabels; track s.n) {
          <li [class.active]="store.step() === s.n" [class.done]="store.step() > s.n">
            <span class="dot">{{ store.step() > s.n ? '✓' : s.n }}</span><span class="lbl">{{ s.t }}</span>
          </li>
        }
      </ol>

      @if (!store.ready()) {
        <app-game-loader variant="pad" label="Loading store" />
      } @else {
        <!-- STEP 1 -->
        @if (store.step() === 1) {
          <div class="grid grid-2">
            @for (r of store.resources(); track r.key) {
              <button type="button" class="glow-card pick" [class.sel]="store.resourceKey() === r.key" (click)="store.selectResource(r.key)">
                <span class="art">{{ r.key.includes('ps5') ? '🎮' : '🏎️' }}</span>
                <h3>{{ r.name }}</h3>
                <p class="muted">{{ r.description }}</p>
                <div class="row between">
                  <span class="badge purple">{{ r.unitCount }} {{ r.unitCount > 1 ? 'stations' : 'rig' }}</span>
                  <strong class="h-display">{{ money(r.pricePerSlot) }}<small class="muted">/hr</small></strong>
                </div>
              </button>
            }
          </div>
          <div class="actions"><button type="button" class="neon-btn primary" [disabled]="!store.resourceKey()" (click)="store.goToStep(2)">Choose time</button></div>
        }

        <!-- STEP 2 -->
        @if (store.step() === 2) {
          <div class="hud">
            <div class="row between">
              <h3>{{ store.resourceInfo()?.name }}</h3>
              <span class="badge" [class]="socket.status() === 'live' ? 'green' : 'red'">{{ socket.status() === 'live' ? '● Live' : 'Reconnecting' }}</span>
            </div>

            <div class="dates" role="listbox" aria-label="Choose a date">
              @for (d of store.dates(); track d) {
                <button type="button" class="date" role="option" [attr.aria-selected]="store.date() === d" [class.sel]="store.date() === d" (click)="store.setDate(d)">
                  <small>{{ d === today ? 'Today' : weekday(d) }}</small><strong>{{ day(d) }}</strong><small>{{ month(d) }}</small>
                </button>
              }
            </div>

            @if (store.loadingAvailability() && !store.availability()) {
              <app-game-loader [variant]="store.resourceKey() === 'ps5' ? 'pad' : 'rev'" label="Checking availability" />
            } @else if (store.availabilityError()) {
              <div class="center stack"><p class="error-text">{{ store.availabilityError() }}</p><button type="button" class="neon-btn sm" (click)="store.refresh(false)">Try again</button></div>
            } @else {
              <p class="muted small">Tap a slot. Tap the next one to extend (up to {{ store.settings()?.maxSlots }} in a row). All times are IST.</p>
              <div class="slots">
                @for (s of store.slots(); track s.start) {
                  <button
                    type="button" class="slot" [class]="s.status" [class.selected]="store.selected().includes(s.start)"
                    [class.flash]="store.flashing().includes(store.resourceKey() + '|' + s.start)"
                    [disabled]="!s.bookable" [attr.aria-pressed]="store.selected().includes(s.start)"
                    (click)="store.toggleSlot(s.start)">
                    <strong>{{ time(s.start) }}</strong>
                    <small>
                      @switch (s.status) {
                        @case ('past') { Over }
                        @case ('closed') { Closed }
                        @case ('blocked') { Blocked }
                        @case ('full') { {{ s.total > 1 ? 'Full' : 'Taken' }} }
                        @default { {{ s.total > 1 ? s.available + ' left' : 'Free' }} }
                      }
                    </small>
                  </button>
                }
              </div>
              <div class="legend"><span class="available">Available</span><span class="limited">Filling up</span><span class="full">Full / taken</span><span class="sel">Yours</span></div>
            }
          </div>

          <div class="summary-bar glow-card static">
            <div>
              @if (store.selectedSlots().length) {
                <strong>{{ range(store.selectedSlots()[0].start, store.selectedSlots()[store.selectedSlots().length - 1].end) }}</strong>
                <span class="muted"> · {{ store.selectedSlots().length }} hr · {{ long(store.date()) }}</span>
              } @else { <span class="muted">No slot selected</span> }
            </div>
            <div class="row">
              <strong class="h-display">{{ money(store.estimate()) }}</strong>
              <button type="button" class="neon-btn ghost sm" (click)="store.goToStep(1)">Back</button>
              <button type="button" class="neon-btn primary sm" [disabled]="!store.selected().length" (click)="store.goToStep(3)">Continue</button>
            </div>
          </div>
        }

        <!-- STEP 3 -->
        @if (store.step() === 3) {
          <div class="grid grid-2">
            <form class="hud stack" (submit)="$event.preventDefault(); submitHold()">
              <h3>Your details</h3>
              <label class="field">Name
                <input class="input" name="name" autocomplete="name" maxlength="60" [class.invalid]="touched() && store.customer().name.trim().length < 2"
                  [value]="store.customer().name" (input)="store.setCustomer({ name: val($event) })" />
                @if (touched() && store.customer().name.trim().length < 2) { <span class="error-text">Enter your name</span> }
              </label>
              <label class="field">Mobile number
                <input class="input" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="98765 43210" [class.invalid]="touched() && !store.phoneNormalized()"
                  [value]="store.customer().phone" (input)="store.setCustomer({ phone: val($event) })" />
                @if (touched() && !store.phoneNormalized()) { <span class="error-text">Enter a valid 10-digit Indian mobile number</span> }
              </label>
              <label class="field">Email (optional)
                <input class="input" name="email" type="email" autocomplete="email" [value]="store.customer().email" (input)="store.setCustomer({ email: val($event) })" />
              </label>
              <label class="field">Players
                <select class="input" name="players" [value]="store.customer().players" (change)="store.setCustomer({ players: +val($event) })">
                  @for (n of playerOptions(); track n) { <option [value]="n" [selected]="n === store.customer().players">{{ n }}</option> }
                </select>
              </label>

              @if (store.settings()?.otpRequiredForBooking) {
                <div class="otp">
                  @if (store.otpOk()) { <span class="badge green">✓ Phone verified</span> }
                  @else {
                    <button type="button" class="neon-btn sm" [disabled]="!store.phoneNormalized()" (click)="sendOtp()">Send code</button>
                    @if (store.otpSent()) {
                      <input class="input" inputmode="numeric" maxlength="6" placeholder="6-digit code" [value]="otpCode()" (input)="otpCode.set(val($event))" />
                      <button type="button" class="neon-btn sm success" [disabled]="otpCode().length !== 6" (click)="checkOtp()">Verify</button>
                    }
                  }
                </div>
              }

              <div class="row between">
                <button type="button" class="neon-btn ghost" (click)="store.goToStep(2)">Back</button>
                <button type="submit" class="neon-btn primary" [disabled]="store.submitting()">
                  @if (store.submitting()) { <span class="spinner"></span> } Hold my slots
                </button>
              </div>
            </form>

            <aside class="hud stack">
              <h3>Summary</h3>
              <p><strong>{{ store.resourceInfo()?.name }}</strong><br /><span class="muted">{{ long(store.date()) }}</span></p>
              @for (s of store.selectedSlots(); track s.start) {
                <div class="row between"><span>{{ range(s.start, s.end) }}</span><span>{{ money(priceOf(s.start)) }}</span></div>
              }
              <hr class="sep" />
              <div class="row between"><strong>Total</strong><strong class="h-display">{{ money(store.estimate()) }}</strong></div>
              <p class="muted small">Pay at the venue. We hold your slots for {{ store.settings()?.holdMinutes }} minutes while you confirm.</p>
            </aside>
          </div>
        }

        <!-- STEP 4 -->
        @if (store.step() === 4 && store.hold(); as hold) {
          <div class="grid grid-2">
            <div class="hud stack center">
              <h3>Slots held for you</h3>
              @if (hold.holdExpiresAt) {
                <app-countdown-ring [deadline]="hold.holdExpiresAt" [totalSeconds]="(store.settings()?.holdMinutes ?? 5) * 60" [offsetMs]="store.serverOffsetMs()" (expired)="store.handleHoldExpired()" />
              }
              <p class="muted small">Confirm before the timer ends or the slots go back to other players.</p>
            </div>
            <div class="hud stack">
              <h3>Review</h3>
              <p><strong>{{ nameOf(hold.resourceType) }}</strong><br /><span class="muted">{{ long(hold.dateKey) }}</span></p>
              @for (s of hold.slots; track s.slotStart) {
                <div class="row between"><span>{{ range(s.slotStart, s.slotEnd) }} <small class="muted">· {{ unitLabel(hold, s.unitNo) }}</small></span><span>{{ money(s.price) }}</span></div>
              }
              <hr class="sep" />
              <div class="row between"><strong>Total (pay at venue)</strong><strong class="h-display">{{ money(hold.total) }}</strong></div>
              <p class="muted small">{{ hold.customer.name }} · {{ hold.customer.phone }} · {{ hold.players }} player(s)</p>
              <div class="row between">
                <button type="button" class="neon-btn danger sm" (click)="store.cancelHold()">Release slots</button>
                <button type="button" class="neon-btn success" [disabled]="store.submitting() || socket.status() !== 'live'" (click)="store.confirmBooking()">
                  @if (store.submitting()) { <span class="spinner"></span> } Confirm booking
                </button>
              </div>
              @if (socket.status() !== 'live') { <p class="error-text">Reconnecting to the server... confirm unlocks once we are back online.</p> }
            </div>
          </div>
        }

        <!-- STEP 5 -->
        @if (store.step() === 5 && store.confirmed(); as c) {
          <div class="ticket hud center">
            <div class="check">✓</div>
            <h2>{{ c.status === 'cancelled' ? 'Booking cancelled' : "You're in!" }}</h2>
            <app-status-badge [status]="c.status" />
            <div class="stub">
              <div><small class="muted">Booking ID</small><strong class="h-display">{{ shortId(c.groupId) }}</strong></div>
              <div><small class="muted">Setup</small><strong>{{ nameOf(c.resourceType) }}</strong></div>
              <div><small class="muted">Date</small><strong>{{ long(c.dateKey) }}</strong></div>
              <div><small class="muted">Time</small><strong>{{ range(c.slots[0].slotStart, c.slots[c.slots.length - 1].slotEnd) }}</strong></div>
              <div><small class="muted">Pay at venue</small><strong class="h-display">{{ money(c.total) }}</strong></div>
            </div>
            <div class="row" style="justify-content:center">
              <button type="button" class="neon-btn sm" (click)="downloadIcs(c)">Add to calendar</button>
              <a class="neon-btn sm success" [href]="waShare(c)" target="_blank" rel="noopener">Share on WhatsApp</a>
              @if (c.status !== 'cancelled') { <button type="button" class="neon-btn sm danger" (click)="store.cancelConfirmed()">Cancel booking</button> }
            </div>
            <div class="row" style="justify-content:center">
              <button type="button" class="neon-btn ghost sm" (click)="store.newBooking()">Book another</button>
              <a routerLink="/" class="neon-btn ghost sm">Home</a>
            </div>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .page { padding: 24px 0 120px; }
    .title { margin-bottom: 18px; }
    .stepper { list-style: none; display: flex; gap: 8px; padding: 0; margin: 0 0 22px; overflow-x: auto; }
    .stepper li { display: flex; align-items: center; gap: 8px; flex: 1 0 auto; color: var(--muted); font-family: var(--font-ui); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; font-size: 0.85rem; }
    .stepper .dot { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--line); }
    .stepper li.active { color: var(--cyan); } .stepper li.active .dot { border-color: var(--cyan); box-shadow: var(--glow-cyan); }
    .stepper li.done { color: var(--green); } .stepper li.done .dot { border-color: var(--green); }
    @media (max-width: 640px) { .stepper .lbl { display: none; } .stepper li { flex: 1; justify-content: center; } }
    .pick { text-align: left; cursor: pointer; font: inherit; color: inherit; display: grid; gap: 8px; }
    .pick.sel { border-color: var(--magenta); box-shadow: var(--glow-magenta); } .pick .art { font-size: 2.6rem; }
    .actions { margin-top: 20px; display: flex; justify-content: flex-end; }
    .dates { display: flex; gap: 8px; overflow-x: auto; padding: 14px 2px; scroll-snap-type: x proximity; }
    .date { flex: 0 0 64px; scroll-snap-align: start; display: grid; justify-items: center; padding: 8px 0; background: rgba(255,255,255,0.03); border: 1px solid var(--line); border-radius: 10px; color: var(--text); cursor: pointer; font-family: var(--font-ui); min-height: 64px; }
    .date strong { font-size: 1.3rem; line-height: 1; } .date small { color: var(--muted); text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.08em; }
    .date.sel { border-color: var(--cyan); background: rgba(0,229,255,0.12); box-shadow: var(--glow-cyan); }
    .slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; margin-top: 10px; }
    .slot { display: grid; gap: 2px; justify-items: center; padding: 12px 6px; min-height: 58px; border-radius: 10px; border: 1px solid var(--line); background: rgba(255,255,255,0.03); color: var(--text); cursor: pointer; font-family: var(--font-ui); transition: transform .12s, box-shadow .2s, border-color .2s; }
    .slot strong { font-size: 1.02rem; } .slot small { font-size: 0.78rem; letter-spacing: 0.06em; text-transform: uppercase; }
    .slot.available { border-color: rgba(57,255,136,0.4); } .slot.available small { color: var(--green); }
    .slot.limited { border-color: rgba(255,194,51,0.5); } .slot.limited small { color: var(--amber); }
    .slot:hover:not(:disabled) { transform: translateY(-2px); box-shadow: var(--glow-cyan); }
    .slot:disabled { cursor: not-allowed; opacity: 0.4; } .slot.full, .slot.blocked { border-color: rgba(255,59,92,0.35); } .slot.full small, .slot.blocked small { color: var(--red); }
    .slot.selected { background: linear-gradient(135deg, rgba(255,43,214,0.35), rgba(139,92,255,0.35)); border-color: var(--magenta); box-shadow: var(--glow-magenta); opacity: 1; }
    .slot.flash { animation: flashSlot 1.5s ease-out; }
    .legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 14px; font-size: 0.78rem; letter-spacing: .08em; text-transform: uppercase; font-family: var(--font-ui); }
    .legend .available { color: var(--green); } .legend .limited { color: var(--amber); } .legend .full { color: var(--red); } .legend .sel { color: var(--magenta); }
    .summary-bar { position: sticky; bottom: calc(66px + var(--safe-bottom)); margin-top: 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: rgba(10,10,26,0.94); z-index: 20; }
    @media (min-width: 761px) { .summary-bar { bottom: 16px; } }
    .small { font-size: 0.85rem; } .sep { border: 0; border-top: 1px dashed var(--line); width: 100%; }
    .otp { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .ticket { max-width: 620px; margin: 0 auto; display: grid; gap: 14px; justify-items: center; }
    .check { width: 72px; height: 72px; display: grid; place-items: center; border-radius: 50%; font-size: 2.2rem; color: var(--green); border: 2px solid var(--green); box-shadow: 0 0 26px var(--green); animation: pop .5s cubic-bezier(.2,.9,.3,1.4); }
    .stub { width: 100%; display: grid; gap: 10px; text-align: left; padding: 16px; border: 1px dashed var(--line); border-radius: 10px; background: rgba(0,0,0,0.25); }
    .stub div { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
    @keyframes pop { from { transform: scale(0); } }
  `,
})
export class BookingPage implements OnInit, OnDestroy {
  protected readonly store = inject(BookingStore);
  protected readonly socket = inject(SocketService);
  protected readonly biz = environment.business;

  protected readonly today = todayKey();
  protected readonly touched = signal(false);
  protected readonly otpCode = signal('');
  protected readonly stepLabels: Array<{ n: Step; t: string }> = [
    { n: 1, t: 'Setup' }, { n: 2, t: 'Time' }, { n: 3, t: 'Details' }, { n: 4, t: 'Confirm' }, { n: 5, t: 'Done' },
  ];

  protected readonly time = fmtTime;
  protected readonly money = inr;
  protected readonly range = fmtRange;
  protected readonly long = fmtLongDate;
  protected readonly weekday = weekdayOf;
  protected readonly day = dayOf;
  protected readonly month = monthOf;

  ngOnInit(): void {
    void this.store.init();
  }
  ngOnDestroy(): void {
    // Leaving the page keeps a running hold alive on the server; it is restored from sessionStorage on return.
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected playerOptions(): number[] {
    const max = this.store.resourceInfo()?.maxPlayers ?? 1;
    return Array.from({ length: max }, (_, i) => i + 1);
  }
  protected priceOf(start: string): number {
    return priceFor(this.store.resourceInfo(), start, this.store.settings());
  }
  protected nameOf(key: string): string {
    return this.store.resources().find((r) => r.key === key)?.name ?? key;
  }
  protected unitLabel(h: GroupView, unitNo: number): string {
    const info = this.store.resources().find((r) => r.key === h.resourceType);
    return info && info.unitCount > 1 ? `Station ${unitNo}` : 'Rig';
  }
  protected shortId(id: string): string {
    return id.slice(0, 8).toUpperCase();
  }

  protected async submitHold(): Promise<void> {
    this.touched.set(true);
    if (!this.store.detailsValid()) return;
    await this.store.createHold();
  }
  protected async sendOtp(): Promise<void> {
    await this.store.requestOtp();
  }
  protected async checkOtp(): Promise<void> {
    if (await this.store.verifyOtp(this.otpCode())) this.otpCode.set('');
  }

  protected waShare(c: GroupView): string {
    const text = `Gamerzhood booking ${this.shortId(c.groupId)}: ${this.nameOf(c.resourceType)}, ${fmtLongDate(c.dateKey)}, ${fmtRange(c.slots[0]!.slotStart, c.slots[c.slots.length - 1]!.slotEnd)}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  protected downloadIcs(c: GroupView): void {
    const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gamerzhood//Booking//EN', 'BEGIN:VEVENT',
      `UID:${c.groupId}@gamerzhood`, `DTSTAMP:${fmt(new Date().toISOString())}`,
      `DTSTART:${fmt(c.slots[0]!.slotStart)}`, `DTEND:${fmt(c.slots[c.slots.length - 1]!.slotEnd)}`,
      `SUMMARY:Gamerzhood - ${this.nameOf(c.resourceType)}`, `LOCATION:${this.biz.address}`,
      `DESCRIPTION:Booking ${this.shortId(c.groupId)}. Pay at the venue.`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `gamerzhood-${this.shortId(c.groupId)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
