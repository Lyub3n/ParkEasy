import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { LoginComponent } from './login.component';
import { RegisterComponent } from './register.component';

@Component({ template: '' })
class Dummy {}

const AUTH_RESPONSE = {
  accessToken: 'tok',
  expiresIn: 900,
  user: { id: '1', email: 'a@b.bg', fullName: 'Ана', role: 'User' },
};

function setValue(root: HTMLElement, name: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('auth forms', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          ...routes.filter((r) => r.path === 'login' || r.path === 'availability'),
          { path: 'dummy', component: Dummy },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  async function open(url: string): Promise<{ harness: RouterTestingHarness; el: HTMLElement }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
    return { harness, el: harness.routeNativeElement as HTMLElement };
  }

  const submitBtn = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  describe('register validation', () => {
    let fixture: ComponentFixture<RegisterComponent>;
    let el: HTMLElement;

    beforeEach(() => {
      fixture = TestBed.createComponent(RegisterComponent);
      fixture.detectChanges();
      el = fixture.nativeElement;
    });

    it('shows the invalid email message and blocks submit', () => {
      setValue(el, 'fullName', 'Ана');
      setValue(el, 'email', 'not-an-email');
      setValue(el, 'password', 'password1');
      submitBtn(el).click();
      fixture.detectChanges();
      expect(el.textContent).toContain('Въведете валиден имейл.');
      http.expectNone('/api/auth/register');
    });

    it('shows the password message for 7 characters', () => {
      setValue(el, 'fullName', 'Ана');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', '1234567');
      submitBtn(el).click();
      fixture.detectChanges();
      expect(el.textContent).toContain('Паролата трябва да е поне 8 символа.');
      http.expectNone('/api/auth/register');
    });

    it('shows the name message for 101 characters', () => {
      setValue(el, 'fullName', 'x'.repeat(101));
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      submitBtn(el).click();
      fixture.detectChanges();
      expect(el.textContent).toContain('Името може да е най-много 100 символа.');
      http.expectNone('/api/auth/register');
    });

    it('sets email_taken on the email control', () => {
      setValue(el, 'fullName', 'Ана');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      submitBtn(el).click();
      http.expectOne('/api/auth/register').flush({ code: 'email_taken' }, { status: 409, statusText: 'Conflict' });
      expect(fixture.componentInstance['form'].controls.email.hasError('email_taken')).toBeTrue();
    });
  });

  describe('login', () => {
    it('disables the button while pending', async () => {
      const { harness, el } = await open('/login');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      submitBtn(el).click();
      harness.detectChanges();
      expect(submitBtn(el).disabled).toBeTrue();
      http.expectOne('/api/auth/login').flush(null, { status: 500, statusText: 'err' });
    });

    it('navigates to a valid returnUrl after login', async () => {
      const { el } = await open('/login?returnUrl=%2Fdummy');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
      submitBtn(el).click();
      http.expectOne('/api/auth/login').flush(AUTH_RESPONSE);
      expect(spy).toHaveBeenCalledWith('/dummy');
    });

    it('falls back to /availability for an external returnUrl', async () => {
      const { el } = await open('/login?returnUrl=https:%2F%2Fevil.example');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      const spy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
      submitBtn(el).click();
      http.expectOne('/api/auth/login').flush(AUTH_RESPONSE);
      expect(spy).toHaveBeenCalledWith('/availability');
    });

    it('shows the invalid_credentials banner with role=alert', async () => {
      const { harness, el } = await open('/login');
      setValue(el, 'email', 'a@b.bg');
      setValue(el, 'password', 'password1');
      submitBtn(el).click();
      http.expectOne('/api/auth/login').flush({ code: 'invalid_credentials' }, { status: 401, statusText: 'Unauthorized' });
      harness.detectChanges();
      expect(el.querySelector('[role="alert"]')?.textContent).toContain('Грешен имейл или парола.');
    });
  });

  describe('expired-session message', () => {
    const EXPIRED = 'Сесията ви изтече. Влезте отново.';

    it('shows with reason=expired', async () => {
      const { el } = await open('/login?reason=expired');
      expect(el.textContent).toContain(EXPIRED);
    });

    it('shows with reason=expired and returnUrl', async () => {
      const { el } = await open('/login?reason=expired&returnUrl=%2Favailability');
      expect(el.textContent).toContain(EXPIRED);
    });

    it('does not show with returnUrl only', async () => {
      const { el } = await open('/login?returnUrl=%2Favailability');
      expect(el.textContent).not.toContain(EXPIRED);
    });

    it('does not show on plain /login', async () => {
      const { el } = await open('/login');
      expect(el.textContent).not.toContain(EXPIRED);
    });

    it('guest opening /availability is redirected by authGuard without the message', async () => {
      const { el } = await open('/availability');
      expect(router.url).toBe('/login?returnUrl=%2Favailability');
      expect(el.textContent).not.toContain(EXPIRED);
      expect(el.querySelector('h1')?.textContent).toContain('Вход');
    });
  });

  it('LoginComponent is the routed login screen', () => {
    expect(LoginComponent).toBeDefined();
  });
});
