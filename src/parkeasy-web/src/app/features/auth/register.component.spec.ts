import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RegisterComponent } from './register.component';

const AUTH_RESPONSE = {
  accessToken: 'tok',
  expiresIn: 900,
  user: { id: '1', email: 'a@b.bg', fullName: 'Ана', role: 'User' },
};

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let http: HttpTestingController;
  let navigateByUrl: jasmine.Spy;
  let queryParams: Record<string, string>;

  function setup(): void {
    navigateByUrl = jasmine.createSpy('navigateByUrl').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigateByUrl, createUrlTree: () => ({}), serializeUrl: () => '', events: { subscribe: () => ({ unsubscribe() {} }) } } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
      ],
    });
    fixture = TestBed.createComponent(RegisterComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  function fill(): void {
    const el = fixture.nativeElement as HTMLElement;
    const set = (name: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    set('fullName', 'Ана');
    set('email', 'a@b.bg');
    set('password', 'password1');
    fixture.detectChanges();
  }

  const submitButton = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;

  beforeEach(() => {
    queryParams = {};
  });

  it('navigates to /availability after successful register', () => {
    setup();
    fill();
    submitButton().click();
    http.expectOne('/api/auth/register').flush(AUTH_RESPONSE);
    expect(navigateByUrl).toHaveBeenCalledWith('/availability');
  });

  it('honors a safe returnUrl and ignores an external one', () => {
    queryParams = { returnUrl: '//evil.example' };
    setup();
    fill();
    submitButton().click();
    http.expectOne('/api/auth/register').flush(AUTH_RESPONSE);
    expect(navigateByUrl).toHaveBeenCalledWith('/availability');
  });

  it('sets email_taken on the email control and stays on the page', () => {
    setup();
    fill();
    submitButton().click();
    http
      .expectOne('/api/auth/register')
      .flush({ code: 'email_taken' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Този имейл вече е регистриран.');
    expect(el.querySelector<HTMLInputElement>('input[formControlName="fullName"]')!.value).toBe('Ана');
    expect(submitButton().disabled).toBeFalse();
  });

  it('disables the submit button while pending', () => {
    setup();
    fill();
    submitButton().click();
    fixture.detectChanges();
    expect(submitButton().disabled).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-spinner')).not.toBeNull();
    http.expectOne('/api/auth/register').flush(null, { status: 500, statusText: 'err' });
    fixture.detectChanges();
    expect(submitButton().disabled).toBeFalse();
  });
});
