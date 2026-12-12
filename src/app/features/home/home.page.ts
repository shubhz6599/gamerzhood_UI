import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';
import type { PublicResource, PublicSettings, ResourceAvailability } from '../../core/models';
import { SocketService } from '../../core/socket.service';
import { fmtTime, inr, todayKey } from '../../core/time';
import { RevealDirective, TiltDirective } from '../../shared/directives';
import { GameLoader } from '../../shared/loaders';

const FAQ = [
  { q: 'How does booking work?', a: 'Pick the racing simulator or a PS5, choose consecutive slots, enter your name and phone, and confirm. We hold your slots for a few minutes while you finish.' },
  { q: 'Do I pay online?', a: 'No. You pay at the venue when you arrive. Just show your booking ID.' },
  { q: 'Can I book the same time as someone else?', a: 'The racing simulator is one rig, so one booking per slot. We have 3 PS5 stations, so up to 3 groups can play at the same time.' },
  { q: 'What if I need to cancel?', a: 'You can cancel from the booking screen up to 2 hours before your slot. For later changes, call or WhatsApp us.' },
  { q: 'How many players per PS5?', a: 'Up to 4 players can share a PS5 station, with extra controllers available.' },
];

@Component({
  selector: 'app-home',
  imports: [RouterLink, RevealDirective, TiltDirective, GameLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- HERO -->
    <section class="hero">
      <div class="orb o1" aria-hidden="true"></div>
      <div class="orb o2" aria-hidden="true"></div>
      <div class="grid-floor" aria-hidden="true"></div>
      <div class="container hero-inner">
        <div class="copy">
          <span class="badge cyan">● Live slot booking</span>
          <h1 class="h-display"><span class="glitch" data-text="LEVEL UP">LEVEL UP</span><br /><span class="neon-text">YOUR GAME NIGHT</span></h1>
          <p class="lead muted">Full racing simulator and PS5 stations in Ahilyanagar. Book your slot in 30 seconds, see availability update live, pay at the venue.</p>
          <div class="row">
            <a routerLink="/book" class="neon-btn primary">Book a slot</a>
            <a href="#setups" class="neon-btn">See setups</a>
          </div>
          <div class="stats">
            <div><strong class="h-display">1</strong><span>Racing rig</span></div>
            <div><strong class="h-display">3</strong><span>PS5 stations</span></div>
            <div><strong class="h-display">{{ settings()?.openTime ?? '11:00' }}</strong><span>Opens daily</span></div>
          </div>
        </div>
        <div class="scene" aria-hidden="true">
          <div class="cube" appTilt="14">
            <div class="face f1">🏎️</div><div class="face f2">🎮</div><div class="face f3">🏁</div>
            <div class="face f4">🕹️</div><div class="face f5">🎧</div><div class="face f6">⚡</div>
          </div>
        </div>
      </div>
    </section>

    <!-- LIVE TODAY -->
    <section class="section" id="live">
      <div class="container">
        <div class="row between" appReveal>
          <div><h2>Today's <span class="neon-text">live slots</span></h2><p class="muted">Updates in real time as people book.</p></div>
          <a routerLink="/book" class="neon-btn sm">Pick a slot</a>
        </div>
        @if (loading()) {
          <app-game-loader variant="rev" label="Reading the grid" />
        } @else {
          <div class="grid grid-2">
            @for (r of live(); track r.resourceType) {
              <div class="hud" appReveal>
                <div class="row between"><h3>{{ r.name }}</h3><span class="badge" [class]="freeNow(r) > 0 ? 'green' : 'red'">{{ freeNow(r) > 0 ? 'Free slots today' : 'Fully booked' }}</span></div>
                <div class="chips">
                  @for (s of r.slots; track s.start) {
                    <span class="chip" [class]="s.status" [class.flash]="flash().includes(r.resourceType + '|' + s.start)" [title]="s.available + ' of ' + s.total + ' free'">
                      {{ time(s.start) }}@if (r.unitCount > 1 && s.bookable) { <small>{{ s.available }}</small> }
                    </span>
                  }
                </div>
              </div>
            }
          </div>
        }
      </div>
    </section>

    <!-- SETUPS -->
    <section class="section" id="setups">
      <div class="container">
        <h2 appReveal>Choose your <span class="neon-text">setup</span></h2>
        <div class="grid grid-2">
          @for (r of resources(); track r.key; let i = $index) {
            <article class="glow-card setup" [appReveal]="i * 120" appTilt="6">
              <div class="art">{{ r.key.includes('ps5') ? '🎮' : '🏎️' }}</div>
              <h3>{{ r.name }}</h3>
              <p class="muted">{{ r.description }}</p>
              <ul>
                <li>{{ r.unitCount }} {{ r.unitCount > 1 ? 'stations' : 'rig' }} available</li>
                <li>Up to {{ r.maxPlayers }} {{ r.maxPlayers > 1 ? 'players' : 'player' }}</li>
              </ul>
              <div class="row between">
                <div class="price"><strong class="h-display">{{ money(r.pricePerSlot) }}</strong><small> / hour</small>
                  @if (r.peakPricePerSlot) { <div class="muted small">Peak {{ money(r.peakPricePerSlot) }}</div> }
                </div>
                <a routerLink="/book" class="neon-btn sm">Book</a>
              </div>
            </article>
          }
        </div>
      </div>
    </section>

    <!-- HOW IT WORKS -->
    <section class="section">
      <div class="container">
        <h2 appReveal>How it <span class="neon-text">works</span></h2>
        <div class="grid grid-3">
          @for (s of steps; track s.t; let i = $index) {
            <div class="glow-card step" [appReveal]="i * 100">
              <span class="num h-display">{{ i + 1 }}</span>
              <h3>{{ s.t }}</h3>
              <p class="muted">{{ s.d }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <!-- FAQ -->
    <section class="section">
      <div class="container narrow">
        <h2 appReveal>FAQ</h2>
        <div class="stack">
          @for (f of faq; track f.q) {
            <details class="glow-card static" appReveal>
              <summary>{{ f.q }}</summary>
              <p class="muted">{{ f.a }}</p>
            </details>
          }
        </div>
      </div>
    </section>

    <!-- CTA -->
    <section class="section">
      <div class="container">
        <div class="cta hud center" appReveal>
          <h2>Ready player one?</h2>
          <p class="muted">Slots go fast on weekends. Grab yours now.</p>
          <div class="row" style="justify-content:center">
            <a routerLink="/book" class="neon-btn primary">Book now</a>
            <a [href]="'https://wa.me/' + biz.whatsapp" target="_blank" rel="noopener" class="neon-btn success">WhatsApp us</a>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .hero { position: relative; overflow: hidden; padding: clamp(40px, 8vw, 100px) 0 clamp(40px, 6vw, 80px); }
    .hero-inner { position: relative; display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 24px; align-items: center; }
    .copy h1 { margin: 16px 0; }
    .lead { font-size: 1.12rem; max-width: 52ch; }
    .stats { display: flex; gap: 28px; margin-top: 30px; flex-wrap: wrap; }
    .stats div { display: grid; }
    .stats strong { font-size: 1.7rem; color: var(--cyan); }
    .stats span { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.12em; }
    .orb { position: absolute; border-radius: 50%; filter: blur(70px); opacity: 0.45; animation: floatY 9s ease-in-out infinite; }
    .o1 { width: 340px; height: 340px; background: var(--purple); top: -80px; right: 8%; }
    .o2 { width: 260px; height: 260px; background: var(--cyan); bottom: -60px; left: 4%; animation-delay: -4s; }
    .grid-floor { position: absolute; left: -10%; right: -10%; bottom: 0; height: 40%; opacity: 0.35;
      background: linear-gradient(transparent, rgba(139, 92, 255, 0.35)), repeating-linear-gradient(90deg, rgba(0, 229, 255, 0.4) 0 1px, transparent 1px 60px), repeating-linear-gradient(0deg, rgba(0, 229, 255, 0.4) 0 1px, transparent 1px 40px);
      transform: perspective(300px) rotateX(58deg); transform-origin: bottom; mask-image: linear-gradient(transparent, #000 60%); }
    .scene { display: grid; place-items: center; perspective: 900px; min-height: 280px; }
    .cube { position: relative; width: 170px; height: 170px; transform-style: preserve-3d; animation: spin3d 16s linear infinite; }
    .face { position: absolute; inset: 0; display: grid; place-items: center; font-size: 3.4rem; border: 1px solid var(--cyan); background: rgba(0, 229, 255, 0.07); box-shadow: inset 0 0 28px rgba(0, 229, 255, 0.3), 0 0 22px rgba(139, 92, 255, 0.3); backface-visibility: visible; }
    .f1 { transform: translateZ(85px); } .f2 { transform: rotateY(90deg) translateZ(85px); } .f3 { transform: rotateY(180deg) translateZ(85px); }
    .f4 { transform: rotateY(-90deg) translateZ(85px); } .f5 { transform: rotateX(90deg) translateZ(85px); } .f6 { transform: rotateX(-90deg) translateZ(85px); }
    @keyframes spin3d { from { transform: rotateX(-20deg) rotateY(0); } to { transform: rotateX(-20deg) rotateY(360deg); } }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .chip { position: relative; padding: 6px 10px; border-radius: 8px; font-family: var(--font-ui); font-weight: 600; font-size: 0.9rem; border: 1px solid var(--line); background: rgba(255, 255, 255, 0.03); }
    .chip small { margin-left: 6px; color: var(--amber); }
    .chip.available { color: var(--green); border-color: rgba(57, 255, 136, 0.4); }
    .chip.limited { color: var(--amber); border-color: rgba(255, 194, 51, 0.45); }
    .chip.full, .chip.blocked { color: var(--red); border-color: rgba(255, 59, 92, 0.35); text-decoration: line-through; opacity: 0.7; }
    .chip.past, .chip.closed { opacity: 0.3; }
    .chip.flash { animation: flashSlot 1.5s ease-out; }
    .setup .art { font-size: 3rem; margin-bottom: 8px; filter: drop-shadow(0 0 14px var(--purple)); }
    .setup ul { margin: 0 0 16px; padding-left: 18px; color: var(--muted); }
    .price strong { font-size: 1.5rem; color: var(--cyan); } .small { font-size: 0.8rem; }
    .step .num { font-size: 2.2rem; color: var(--magenta); text-shadow: 0 0 16px var(--magenta); }
    .narrow { max-width: 760px; }
    details summary { cursor: pointer; font-family: var(--font-ui); font-weight: 700; font-size: 1.1rem; letter-spacing: 0.04em; }
    details p { margin: 10px 0 0; }
    .cta { padding: clamp(28px, 5vw, 56px); }
    @media (max-width: 860px) { .hero-inner { grid-template-columns: 1fr; } .scene { min-height: 220px; order: -1; } .cube { width: 120px; height: 120px; }
      .f1 { transform: translateZ(60px); } .f2 { transform: rotateY(90deg) translateZ(60px); } .f3 { transform: rotateY(180deg) translateZ(60px); }
      .f4 { transform: rotateY(-90deg) translateZ(60px); } .f5 { transform: rotateX(90deg) translateZ(60px); } .f6 { transform: rotateX(-90deg) translateZ(60px); } .face { font-size: 2.4rem; } }
    @media (prefers-reduced-motion: reduce) { .cube { animation: none; transform: rotateX(-20deg) rotateY(30deg); } }
  `,
})
export class HomePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly socket = inject(SocketService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly biz = environment.business;
  protected readonly faq = FAQ;
  protected readonly steps = [
    { t: 'Pick your setup', d: 'Racing simulator or PS5. See what is free right now.' },
    { t: 'Choose your slots', d: 'Select one or more consecutive hours. Slots update live.' },
    { t: 'Confirm and play', d: 'Confirm with your name and phone, then pay when you arrive.' },
  ];

  protected readonly resources = signal<PublicResource[]>([]);
  protected readonly settings = signal<PublicSettings | null>(null);
  protected readonly live = signal<ResourceAvailability[]>([]);
  protected readonly loading = signal(true);
  protected readonly flash = signal<string[]>([]);

  protected readonly time = fmtTime;
  protected readonly money = inr;

  protected freeNow(r: ResourceAvailability): number {
    return r.slots.filter((s) => s.bookable).length;
  }

  ngOnInit(): void {
    const today = todayKey();
    this.api.resources().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (r) => this.resources.set(r), error: () => undefined });
    this.api.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (s) => this.settings.set(s), error: () => undefined });
    this.api.availability(today).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (a) => {
        this.live.set(a.resources);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.socket.watchDate(today);
    this.destroyRef.onDestroy(() => this.socket.unwatchDate(today));
    this.socket.slotUpdate$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((u) => {
      this.live.update((list) =>
        list.map((r) =>
          r.resourceType !== u.resourceType
            ? r
            : { ...r, slots: r.slots.map((s) => (s.start !== u.slotStart || s.status === 'past' || s.status === 'closed' ? s : { ...s, available: u.available, status: u.status, bookable: u.available > 0 })) },
        ),
      );
      const key = `${u.resourceType}|${u.slotStart}`;
      this.flash.update((f) => [...f, key]);
      setTimeout(() => this.flash.update((f) => f.filter((k) => k !== key)), 1600);
    });
    this.socket.reconnected$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.api.snapshot(today).subscribe({ next: (a) => this.live.set(a.resources), error: () => undefined });
    });
  }
}
