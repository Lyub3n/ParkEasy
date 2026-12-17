import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { AuthService } from './core/auth/auth.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('contains a router-outlet', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).not.toBeNull();
  });

  it('uses the Material Symbols Outlined font set for mat-icon', () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    auth.login({ email: 'a@b.bg', password: 'password1' }).subscribe();
    http.expectOne('/api/auth/login').flush({
      accessToken: 't',
      expiresIn: 900,
      user: { id: '1', email: 'a@b.bg', fullName: 'Ана Иванова', role: 'User' },
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const icon = (fixture.nativeElement as HTMLElement).querySelector('mat-icon');
    expect(icon).not.toBeNull();
    expect(icon!.classList.contains('material-symbols-outlined')).toBe(true);
    expect(icon!.classList.contains('mat-ligature-font')).toBe(true);
    expect(icon!.classList.contains('material-icons')).toBe(false);
  });

  it('hides the user menu for guests', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('mat-toolbar')?.textContent).toContain('ParkEasy');
    expect(el.querySelector('.user-name')).toBeNull();
  });

  it('shows the user name and Изход menu for an authenticated user', async () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    auth.login({ email: 'a@b.bg', password: 'password1' }).subscribe();
    http.expectOne('/api/auth/login').flush({
      accessToken: 't',
      expiresIn: 900,
      user: { id: '1', email: 'a@b.bg', fullName: 'Ана Иванова', role: 'User' },
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const name = (fixture.nativeElement as HTMLElement).querySelector('.user-name');
    expect(name?.textContent).toContain('Ана Иванова');
    expect(name?.getAttribute('title')).toBe('Ана Иванова');
  });
});
