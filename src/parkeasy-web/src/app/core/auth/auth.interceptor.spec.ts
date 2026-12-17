import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthResponse } from './auth.models';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const user = { id: 'u1', email: 'a@b.bg', fullName: 'Ана', role: 'User' };
const auth = (token: string): AuthResponse => ({ accessToken: token, expiresIn: 900, user });
const unauthorized = (code?: string) => ({ status: 401, statusText: 'Unauthorized', ...(code ? {} : {}) });

describe('authInterceptor', () => {
  let http: HttpClient;
  let mock: HttpTestingController;
  let svc: AuthService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
    svc = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    mock.verify();
    jasmine.clock().uninstall();
  });

  const login = (token: string) => {
    svc.login({ email: 'a@b.bg', password: 'x' }).subscribe();
    mock.expectOne('/api/auth/login').flush(auth(token));
  };

  it('attaches the token to /api requests only', () => {
    login('T1');
    http.get('/api/spots').subscribe();
    http.get('https://other.example/api/spots').subscribe();
    http.get('/health').subscribe();

    expect(mock.expectOne('/api/spots').request.headers.get('Authorization')).toBe('Bearer T1');
    expect(mock.expectOne('https://other.example/api/spots').request.headers.has('Authorization')).toBeFalse();
    expect(mock.expectOne('/health').request.headers.has('Authorization')).toBeFalse();
  });

  it('parallel 401s trigger exactly one refresh and each request is retried once', () => {
    login('T1');
    const results: string[] = [];
    for (const n of ['a', 'b', 'c']) {
      http.get<string>(`/api/${n}`).subscribe((r) => results.push(r));
    }
    for (const n of ['a', 'b', 'c']) {
      mock.expectOne(`/api/${n}`).flush(null, unauthorized());
    }
    mock.expectOne('/api/auth/refresh').flush(auth('T2'));
    for (const n of ['a', 'b', 'c']) {
      const retry = mock.expectOne(`/api/${n}`);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer T2');
      retry.flush(n);
    }
    expect(results).toEqual(['a', 'b', 'c']);
  });

  it('a retried request that 401s again is not refreshed again', () => {
    login('T1');
    let failed: number | undefined;
    http.get('/api/a').subscribe({ error: (e) => (failed = e.status) });
    mock.expectOne('/api/a').flush(null, unauthorized());
    mock.expectOne('/api/auth/refresh').flush(auth('T2'));
    mock.expectOne('/api/a').flush(null, unauthorized());
    mock.expectNone('/api/auth/refresh');
    expect(failed).toBe(401);
  });

  it('401 from auth endpoints does not trigger refresh', () => {
    for (const url of ['/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/logout']) {
      let status: number | undefined;
      http.post(url, {}).subscribe({ error: (e: HttpErrorResponse) => (status = e.status) });
      mock.expectOne(url).flush(null, unauthorized());
      expect(status).withContext(url).toBe(401);
      // no additional refresh request was issued
      mock.expectNone('/api/auth/refresh');
    }
    mock.verify();
  });

  it('refresh_conflict waits ~300 ms and refreshes once more', () => {
    jasmine.clock().install();
    login('T1');
    http.get('/api/a').subscribe();
    mock.expectOne('/api/a').flush(null, unauthorized());
    mock.expectOne('/api/auth/refresh').flush({ code: 'refresh_conflict' }, unauthorized());
    mock.expectNone('/api/auth/refresh');
    jasmine.clock().tick(300);
    mock.expectOne('/api/auth/refresh').flush(auth('T2'));
    const retry = mock.expectOne('/api/a');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer T2');
    retry.flush({});
  });

  it('failed refresh 401 clears session and redirects to /login?reason=expired&returnUrl', async () => {
    login('T1');
    await router.navigateByUrl('/');
    spyOnProperty(router, 'url').and.returnValue('/availability?x=1');
    const nav = spyOn(router, 'navigate').and.resolveTo(true);
    http.get('/api/a').subscribe({ error: () => undefined });
    mock.expectOne('/api/a').flush(null, unauthorized());
    mock.expectOne('/api/auth/refresh').flush({ code: 'invalid_refresh_token' }, unauthorized());

    expect(svc.isAuthenticated()).toBeFalse();
    expect(nav).toHaveBeenCalledWith(['/login'], {
      queryParams: { reason: 'expired', returnUrl: '/availability?x=1' },
    });
  });

  it('omits returnUrl when current url is not a safe internal path', () => {
    login('T1');
    spyOnProperty(router, 'url').and.returnValue('//evil.com');
    const nav = spyOn(router, 'navigate').and.resolveTo(true);
    http.get('/api/a').subscribe({ error: () => undefined });
    mock.expectOne('/api/a').flush(null, unauthorized());
    mock.expectOne('/api/auth/refresh').flush(null, unauthorized());
    expect(nav).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'expired' } });
  });

  for (const status of [0, 500, 503]) {
    it(`refresh failing with status ${status} keeps the session and does not redirect`, () => {
      login('T1');
      const nav = spyOn(router, 'navigate').and.resolveTo(true);
      http.get('/api/a').subscribe({ error: () => undefined });
      mock.expectOne('/api/a').flush(null, unauthorized());
      const refresh = mock.expectOne('/api/auth/refresh');
      if (status === 0) {
        refresh.error(new ProgressEvent('error'));
      } else {
        refresh.flush(null, { status, statusText: 'err' });
      }
      expect(svc.isAuthenticated()).toBeTrue();
      expect(nav).not.toHaveBeenCalled();
    });
  }

  it('late 401 (token A sent, current token B) retries with B without a new refresh', () => {
    login('A');
    http.get('/api/slow').subscribe();
    const slow = mock.expectOne('/api/slow');
    expect(slow.request.headers.get('Authorization')).toBe('Bearer A');

    // another request refreshed meanwhile
    http.get('/api/fast').subscribe();
    mock.expectOne('/api/fast').flush(null, unauthorized());
    mock.expectOne('/api/auth/refresh').flush(auth('B'));
    mock.expectOne('/api/fast').flush({});

    slow.flush(null, unauthorized());
    mock.expectNone('/api/auth/refresh');
    const retry = mock.expectOne('/api/slow');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer B');
    retry.flush({});
  });
});
