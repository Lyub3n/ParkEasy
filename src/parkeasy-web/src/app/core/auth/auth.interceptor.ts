import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { safeReturnUrl } from './return-url';

/** Marks a request that was already retried once (prevents refresh loops, D-03). */
const RETRIED = new HttpContextToken<boolean>(() => false);

const AUTH_URL = /\/auth\/(login|register|refresh|logout)(?:[?#]|$)/;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // D-06: the token is attached only to our own API.
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }

  const auth = inject(AuthService);
  const router = inject(Router);

  const withToken = (r: HttpRequest<unknown>, token: string | null) =>
    token ? r.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : r;

  const retry = (token: string) =>
    next(withToken(req.clone({ context: req.context.set(RETRIED, true) }), token));

  const sentToken = auth.accessToken();

  return next(withToken(req, sentToken)).pipe(
    catchError((err: unknown) => {
      if (
        !(err instanceof HttpErrorResponse) ||
        err.status !== 401 ||
        AUTH_URL.test(req.url) ||
        req.context.get(RETRIED)
      ) {
        return throwError(() => err);
      }

      // Late 401: a newer token already exists, retry with it without another refresh.
      const current = auth.accessToken();
      if (current && current !== sentToken) {
        return retry(current);
      }

      return auth.refresh().pipe(
        catchError((refreshErr: unknown) => {
          // D-05: only a 401 refresh failure ends the session; network/5xx keep the user.
          if (
            refreshErr instanceof HttpErrorResponse &&
            refreshErr.status === 401 &&
            !auth.isAuthenticated()
          ) {
            const returnUrl = safeReturnUrl(router.url);
            void router.navigate(['/login'], {
              queryParams: returnUrl ? { reason: 'expired', returnUrl } : { reason: 'expired' },
            });
          }
          return throwError(() => err);
        }),
        switchMap((token) => (token ? retry(token) : throwError(() => err))),
      );
    }),
  );
};
