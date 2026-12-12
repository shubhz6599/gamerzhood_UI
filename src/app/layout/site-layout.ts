import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../../environments/environment';
import { SocketService } from '../core/socket.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-site-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="top" [class.scrolled]="scrolled()">
      <div class="container bar">
        <a routerLink="/" class="brand h-display" aria-label="Gamerzhood home"><span class="neon-text">GAMERZ</span>HOOD</a>

        <nav class="links" aria-label="Main">
          <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Home</a>
          <a routerLink="/book" routerLinkActive="on">Book</a>
          <a routerLink="/my-bookings" routerLinkActive="on">My bookings</a>
          <a [href]="wa" target="_blank" rel="noopener">Contact</a>
        </nav>

        <div class="row">
          <span class="live" [class]="socket.status()" [title]="'Realtime: ' + socket.status()">
            <i></i>{{ socket.status() === 'live' ? 'LIVE' : socket.status() === 'offline' ? 'OFFLINE' : '...' }}
          </span>
          <button type="button" class="icon-btn" (click)="toast.toggleSound()" [attr.aria-pressed]="toast.soundEnabled()" aria-label="Toggle sound effects">
            {{ toast.soundEnabled() ? '🔊' : '🔇' }}
          </button>
          <a routerLink="/book" class="neon-btn primary sm cta">Book now</a>
        </div>
      </div>
    </header>

    @if (socket.status() === 'offline') {
      <div class="conn-banner" role="alert">Connection lost. Reconnecting... slot availability may be out of date.</div>
    }

    <main><router-outlet /></main>

    <footer class="foot">
      <div class="container grid grid-3">
        <div>
          <div class="h-display brand"><span class="neon-text">GAMERZ</span>HOOD</div>
          <p class="muted">Racing simulator and PS5 gaming parlour.</p>
        </div>
        <div>
          <h4>Visit us</h4>
          <p class="muted">{{ biz.address }}<br /><a [href]="biz.mapsUrl" target="_blank" rel="noopener">Open in Maps</a></p>
        </div>
        <div>
          <h4>Contact</h4>
          <p class="muted">{{ biz.phoneDisplay }}<br /><a [href]="wa" target="_blank" rel="noopener">Chat on WhatsApp</a></p>
        </div>
      </div>
      <p class="center muted small">© {{ year }} Gamerzhood. Please play responsibly. <a routerLink="/admin" class="muted">Staff</a></p>
    </footer>

    <nav class="bottom-nav" aria-label="Quick navigation">
      <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }"><span>🏠</span>Home</a>
      <a routerLink="/book" routerLinkActive="on" class="mid"><span>🎮</span>Book</a>
      <a routerLink="/my-bookings" routerLinkActive="on"><span>🎟️</span>Mine</a>
    </nav>
  `,
  styles: `
    .top { position: sticky; top: 0; z-index: 100; padding-top: var(--safe-top); transition: background 0.3s, border-color 0.3s; border-bottom: 1px solid transparent; }
    .top.scrolled { background: rgba(7, 7, 13, 0.82); backdrop-filter: blur(14px); border-color: var(--line); }
    .bar { height: var(--header-h); display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .brand { font-size: 1.2rem; letter-spacing: 0.1em; color: var(--text); text-decoration: none; white-space: nowrap; }
    .brand:hover { text-decoration: none; }
    .links { display: flex; gap: 6px; }
    .links a { color: var(--muted); font-family: var(--font-ui); font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; padding: 8px 14px; border-radius: 8px; text-decoration: none; }
    .links a:hover, .links a.on { color: var(--cyan); background: rgba(0, 229, 255, 0.07); }
    .live { display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-ui); font-weight: 700; font-size: 0.75rem; letter-spacing: 0.14em; color: var(--muted); }
    .live i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
    .live.live { color: var(--green); }
    .live.live i { background: var(--green); box-shadow: 0 0 8px var(--green); animation: blink 1.6s ease-in-out infinite; }
    .live.offline { color: var(--red); }
    .live.offline i { background: var(--red); }
    .icon-btn { background: none; border: 1px solid var(--line); border-radius: 8px; width: 36px; height: 36px; cursor: pointer; font-size: 1rem; }
    .conn-banner { background: rgba(255, 59, 92, 0.15); color: var(--red); text-align: center; padding: 8px 16px; font-size: 0.9rem; border-bottom: 1px solid rgba(255, 59, 92, 0.4); }
    main { min-height: 70dvh; }
    .foot { border-top: 1px solid var(--line); padding: 40px 0 calc(24px + var(--safe-bottom)); margin-top: 40px; background: rgba(0, 0, 0, 0.25); }
    .small { font-size: 0.85rem; margin: 24px 0 0; }
    .bottom-nav { display: none; }
    @media (max-width: 760px) {
      .links, .cta { display: none; }
      .bottom-nav {
        position: fixed; left: 0; right: 0; bottom: 0; z-index: 100; display: grid; grid-template-columns: repeat(3, 1fr);
        padding-bottom: var(--safe-bottom); background: rgba(10, 10, 24, 0.92); backdrop-filter: blur(16px); border-top: 1px solid var(--line);
      }
      .bottom-nav a { display: grid; justify-items: center; gap: 2px; padding: 8px 0; color: var(--muted); font-family: var(--font-ui); font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; font-size: 0.75rem; text-decoration: none; min-height: 56px; }
      .bottom-nav a span { font-size: 1.25rem; }
      .bottom-nav a.on { color: var(--cyan); }
      .bottom-nav a.mid span { filter: drop-shadow(0 0 8px var(--magenta)); }
      .foot { padding-bottom: calc(90px + var(--safe-bottom)); }
    }
  `,
})
export class SiteLayout {
  protected readonly socket = inject(SocketService);
  protected readonly toast = inject(ToastService);
  protected readonly biz = environment.business;
  protected readonly wa = `https://wa.me/${environment.business.whatsapp}`;
  protected readonly year = new Date().getFullYear();
  protected readonly scrolled = signal(false);

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolled.set(window.scrollY > 12);
  }
}
