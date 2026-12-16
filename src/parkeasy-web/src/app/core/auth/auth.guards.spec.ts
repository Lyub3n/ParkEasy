import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('auth guards', () => {
  let state = { authenticated: false, admin: false };
  let router: Router;

  beforeEach(() => {
    state = { authenticated: false, admin: false };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => state.authenticated, isAdmin: () => state.admin } },
      ],
    });
    router = TestBed.inject(Router);
  });

  const run = (guard: typeof authGuard, url = '/availability?x=1') =>
    TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));

  it('authGuard lets an authenticated user through', () => {
    state.authenticated = true;
    expect(run(authGuard)).toBeTrue();
  });

  it('authGuard sends guests to /login with ONLY returnUrl', () => {
    const tree = run(authGuard) as UrlTree;
    expect(router.serializeUrl(tree)).toBe('/login?returnUrl=%2Favailability%3Fx%3D1');
    expect(tree.queryParamMap.has('reason')).toBeFalse();
  });

  it('authGuard omits an unsafe returnUrl', () => {
    const tree = run(authGuard, '//evil.com') as UrlTree;
    expect(router.serializeUrl(tree)).toBe('/login');
  });

  it('guestGuard redirects authenticated users to /availability', () => {
    state.authenticated = true;
    expect(router.serializeUrl(run(guestGuard) as UrlTree)).toBe('/availability');
  });

  it('guestGuard lets guests through', () => {
    expect(run(guestGuard)).toBeTrue();
  });

  it('adminGuard redirects non-admins to /availability', () => {
    state.authenticated = true;
    expect(router.serializeUrl(run(adminGuard) as UrlTree)).toBe('/availability');
  });

  it('adminGuard lets admins through', () => {
    state.authenticated = true;
    state.admin = true;
    expect(run(adminGuard)).toBeTrue();
  });
});
