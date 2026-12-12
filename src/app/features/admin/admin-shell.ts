import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SocketService } from '../../core/socket.service';
import { AuthStore } from '../../state/auth.store';

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="bar">
      <div class="container row between">
        <a routerLink="/admin" class="brand h-display"><span class="neon-text">GAMERZ</span>HOOD <small>ADMIN</small></a>
        <nav class="row">
          <a routerLink="/admin" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Live board</a>
          <a routerLink="/admin/bookings" routerLinkActive="on">Bookings</a>
          @if (auth.isAdmin()) {
            <a routerLink="/admin/reports" routerLinkActive="on">Reports</a>
            <a routerLink="/admin/settings" routerLinkActive="on">Settings</a>
          }
        </nav>
        <div class="row">
          <span class="badge" [class]="socket.status() === 'live' ? 'green' : 'red'">{{ socket.status() === 'live' ? '● Live' : 'Offline' }}</span>
          <span class="muted who">{{ auth.user()?.name }} · {{ auth.user()?.role }}</span>
          <button type="button" class="neon-btn ghost sm" (click)="logout()">Logout</button>
        </div>
      </div>
    </header>
    <main class="container page"><router-outlet /></main>
  `,
  styles: `
    .bar { position: sticky; top: 0; z-index: 50; background: rgba(7,7,13,.9); backdrop-filter: blur(12px); border-bottom: 1px solid var(--line); padding: 10px 0; }
    .brand { color: var(--text); text-decoration: none; letter-spacing: .1em; } .brand small { color: var(--magenta); font-size: .6rem; }
    nav a { color: var(--muted); font-family: var(--font-ui); font-weight: 700; letter-spacing: .1em; text-transform: uppercase; padding: 8px 12px; border-radius: 8px; text-decoration: none; }
    nav a.on, nav a:hover { color: var(--cyan); background: rgba(0,229,255,.08); }
    .page { padding: 24px 0 60px; } .who { font-size: .85rem; }
    @media (max-width: 760px) { .who { display: none; } nav { order: 3; width: 100%; overflow-x: auto; flex-wrap: nowrap; } }
  `,
})
export class AdminShell {
  protected readonly auth = inject(AuthStore);
  protected readonly socket = inject(SocketService);
  private readonly router = inject(Router);

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }
}
