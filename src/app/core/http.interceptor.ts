import {
  HttpClient,
  HttpContextToken,
  HttpErrorResponse,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoaderService } from './loader.service';
import { ApiError } from './models';
import { ToastService } from './toast.service';

/** Set on requests that must not trigger the global loader (background polling, silent refresh). */
export const SKIP_LOADER = new HttpContextToken<boolean>(() => false);
/** Set on requests whose network/server errors should not pop a toast. */
export const SILENT = new HttpContextToken<boolean>(() => false);

let refreshInFlight: Observable<unknown> | null = null;

function toApiError(err: HttpErrorResponse): ApiError {
  if (err.status === 0) {
    return new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your internet connection and try again.');
  }
  const body = err.error as { error?: { code?: string; message?: string; details?: unknown }; requestId?: string } | null;
  return new ApiError(
    err.status,
    body?.error?.code ?? 'UNKNOWN_ERROR',
    body?.error?.message ?? 'Something went wrong. Please try again.',
    body?.error?.details,
    body?.requestId,
  );
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);

  const loader = inject(LoaderService);
  const toast = inject(ToastService);
  const router = inject(Router);
  const http = inject(HttpClient);

  const tracked = !req.context.get(SKIP_LOADER);
  if (tracked) loader.start();

  const request = req.clone({ withCredentials: true });
  const isAuthCall = request.url.includes('/auth/login') || request.url.includes('/auth/refresh') || request.url.includes('/auth/logout');
  const isAdminCall = request.url.includes('/admin/') || request.url.includes('/auth/me');

  const handleFailure = (err: HttpErrorResponse): Observable<never> => {
    const apiError = toApiError(err);
    if (!req.context.get(SILENT) && (apiError.status === 0 || apiError.status >= 500)) {
      toast.error(apiError.message);
    }
    return throwError(() => apiError);
  };

  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      // Admin session expired: silently rotate the refresh token once, then replay the request.
      if (err.status === 401 && isAdminCall && !isAuthCall) {
        refreshInFlight ??= http
          .post(`${environment.apiUrl}/auth/refresh`, {}, { withCredentials: true, context: req.context })
          .pipe(shareReplay(1), finalize(() => (refreshInFlight = null)));
        return refreshInFlight.pipe(
          switchMap(() => next(request)),
          catchError((second: HttpErrorResponse) => {
            if (second.status === 401) void router.navigate(['/admin/login'], { queryParams: { expired: 1 } });
            return handleFailure(second);
          }),
        );
      }
      return handleFailure(err);
    }),
    finalize(() => {
      if (tracked) loader.stop();
    }),
  );
};
