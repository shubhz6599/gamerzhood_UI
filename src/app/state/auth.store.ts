import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { ApiError, type AdminUser } from '../core/models';

interface AuthState {
  user: AdminUser | null;
  checked: boolean;
  loading: boolean;
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState<AuthState>({ user: null, checked: false, loading: false }),
  withComputed((s) => ({
    isLoggedIn: computed(() => !!s.user()),
    isAdmin: computed(() => s.user()?.role === 'admin'),
  })),
  withMethods((store) => {
    const api = inject(ApiService);
    return {
      /** Asks the server whether the httpOnly session cookie is still valid. */
      async check(): Promise<boolean> {
        try {
          const { user } = await firstValueFrom(api.me());
          patchState(store, { user, checked: true });
          return true;
        } catch {
          patchState(store, { user: null, checked: true });
          return false;
        }
      },

      async login(email: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
        patchState(store, { loading: true });
        try {
          const { user } = await firstValueFrom(api.login(email, password));
          patchState(store, { user, checked: true, loading: false });
          return { ok: true };
        } catch (e) {
          patchState(store, { loading: false });
          return { ok: false, message: e instanceof ApiError ? e.message : 'Login failed' };
        }
      },

      async logout(): Promise<void> {
        try {
          await firstValueFrom(api.logout());
        } catch {
          /* cookie is cleared server-side; ignore network errors */
        }
        patchState(store, { user: null });
      },
    };
  }),
);
