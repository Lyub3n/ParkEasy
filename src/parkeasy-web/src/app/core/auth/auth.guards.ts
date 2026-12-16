import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { safeReturnUrl } from './return-url';

/** Guests are sent to /login with ONLY returnUrl (never reason, D-05). */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return true;
  }
  const returnUrl = safeReturnUrl(state.url);
  return router.createUrlTree(['/login'], returnUrl ? { queryParams: { returnUrl } } : {});
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/availability']) : true;
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) {
    const returnUrl = safeReturnUrl(state.url);
    return router.createUrlTree(['/login'], returnUrl ? { queryParams: { returnUrl } } : {});
  }
  return auth.isAdmin() ? true : router.createUrlTree(['/availability']);
};
