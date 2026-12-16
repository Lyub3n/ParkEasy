import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { AuthResponse } from './auth.models';

const user = { id: 'u1', email: 'a@b.bg', fullName: 'Ана', role: 'User' };
const auth = (token: string): AuthResponse => ({ accessToken: token, expiresIn: 900, user });

describe('AuthService', () => {
  let svc: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('login keeps token and user in signals only, storage stays empty (D-01)', () => {
    svc.login({ email: 'a@b.bg', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(auth('T1'));

    expect(svc.accessToken()).toBe('T1');
    expect(svc.user()?.fullName).toBe('Ана');
    expect(svc.isAuthenticated()).toBeTrue();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('restoreSession 200 → authenticated', async () => {
    const p = svc.restoreSession();
    http.expectOne('/api/auth/refresh').flush(auth('R1'));
    await p;
    expect(svc.isAuthenticated()).toBeTrue();
    expect(svc.accessToken()).toBe('R1');
    expect(localStorage.length).toBe(0);
  });

  it('restoreSession 401 → guest silently', async () => {
    const p = svc.restoreSession();
    http.expectOne('/api/auth/refresh').flush({ code: 'invalid_refresh_token' }, { status: 401, statusText: 'Unauthorized' });
    await p;
    expect(svc.isAuthenticated()).toBeFalse();
    expect(svc.accessToken()).toBeNull();
  });

  it('restoreSession network error → guest and resolves', async () => {
    const p = svc.restoreSession();
    http.expectOne('/api/auth/refresh').error(new ProgressEvent('error'));
    await p;
    expect(svc.isAuthenticated()).toBeFalse();
  });

  it('logout during an in-flight refresh leaves the user logged out', () => {
    svc.login({ email: 'a@b.bg', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(auth('T1'));

    svc.refresh().subscribe();
    svc.logout().subscribe();
    http.expectOne('/api/auth/logout').flush(null);
    http.expectOne('/api/auth/refresh').flush(auth('R1'));

    expect(svc.accessToken()).toBeNull();
    expect(svc.user()).toBeNull();
  });

  it('login during an in-flight refresh keeps the login token', () => {
    svc.refresh().subscribe({ error: () => undefined });
    svc.login({ email: 'a@b.bg', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(auth('L1'));
    http.expectOne('/api/auth/refresh').flush(auth('R1'));

    expect(svc.accessToken()).toBe('L1');
  });

  it('shares one refresh call between concurrent callers', () => {
    svc.refresh().subscribe();
    svc.refresh().subscribe();
    http.expectOne('/api/auth/refresh').flush(auth('R1'));
    expect(svc.accessToken()).toBe('R1');
  });
});
