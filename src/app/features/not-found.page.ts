import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container nf">
      <h1 class="h-display glitch" data-text="404">404</h1>
      <h2>Game over: page not found</h2>
      <p class="muted">The page you are looking for does not exist.</p>
      <a routerLink="/" class="neon-btn primary">Back to home</a>
    </section>
  `,
  styles: `.nf { min-height: 100dvh; display: grid; place-content: center; justify-items: center; text-align: center; gap: 8px; }`,
})
export class NotFoundPage {}
