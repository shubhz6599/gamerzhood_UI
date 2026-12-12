import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthStore } from '../state/auth.store';

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.checked()) await auth.check();
  return auth.isLoggedIn() ? true : router.createUrlTree(['/admin/login']);
};

export const adminOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  return auth.isAdmin() ? true : router.createUrlTree(['/admin']);
};

/** Already logged in? Skip the login page. */
export const loginPageGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.checked()) await auth.check();
  return auth.isLoggedIn() ? router.createUrlTree(['/admin']) : true;
};
