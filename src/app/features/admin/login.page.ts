import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../state/auth.store';

@Component({
  selector: 'app-admin-login',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="wrap">
      <form class="hud stack card" (submit)="$event.preventDefault(); submit()">
        <h1 class="h-display"><span class="neon-text">STAFF</span> LOGIN</h1>
        @if (expired) { <p class="badge amber">Session expired, please sign in again</p> }
        <label class="field">Email
          <input class="input" type="email" autocomplete="username" [value]="email()" (input)="email.set(val($event))" required />
        </label>
        <label class="field">Password
          <input class="input" type="password" autocomplete="current-password" [value]="password()" (input)="password.set(val($event))" required />
        </label>
        @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
        <button type="submit" class="neon-btn primary block" [disabled]="auth.loading() || !email() || !password()">
          @if (auth.loading()) { <span class="spinner"></span> } Sign in
        </button>
        <a routerLink="/" class="muted center">← Back to site</a>
      </form>
    </section>
  `,
  styles: `.wrap { min-height: 100dvh; display: grid; place-items: center; padding: 20px; } .card { width: min(420px, 100%); } h1 { font-size: 1.8rem; text-align: center; }`,
})
export class AdminLoginPage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly expired = inject(ActivatedRoute).snapshot.queryParamMap.has('expired');

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected async submit(): Promise<void> {
    this.error.set('');
    const res = await this.auth.login(this.email().trim(), this.password());
    if (res.ok) await this.router.navigateByUrl('/admin');
    else this.error.set(res.message);
  }
}
