import { BreakpointObserver } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { MyDataStore } from '../state/my-data.store';
import { ShellComponent } from './shell.component';

describe('ShellComponent navigation', () => {
  const offers = signal<unknown[]>([]);
  const isAdmin = signal(false);
  let narrow$: BehaviorSubject<{ matches: boolean }>;

  function setup() {
    narrow$ = new BehaviorSubject<{ matches: boolean }>({ matches: false });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ id: 'u', fullName: 'Иван', email: 'a@b.c', role: 'Employee' }), isAdmin, logout: () => narrow$ } },
        { provide: MyDataStore, useValue: { offers } },
        { provide: BreakpointObserver, useValue: { observe: () => narrow$ } },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    offers.set([]);
    isAdmin.set(false);
  });

  it('shows Наличност and Моите резервации for everyone', () => {
    const el = setup().nativeElement as HTMLElement;
    const text = el.querySelector('nav')!.textContent!;
    expect(text).toContain('Наличност');
    expect(text).toContain('Моите резервации');
  });

  it('hides the badge at 0 offers and shows the count with an aria description otherwise', async () => {
    const fixture = setup();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.mat-badge-hidden')).not.toBeNull();

    offers.set([{}, {}]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const badge = el.querySelector('.nav-badge')!;
    expect(badge.classList.contains('mat-badge-hidden')).toBeFalse();
    const content = badge.querySelector('.mat-badge-content');
    expect(content?.textContent).toContain('2');
    const link = badge.closest('a')!;
    expect(link.getAttribute('aria-label')).toBe('Моите резервации, 2 чакащи оферти');
  });

  it('collapses the links into a Меню button at <=600px', () => {
    const fixture = setup();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('button[aria-label="Меню"]')).toBeNull();
    narrow$.next({ matches: true });
    fixture.detectChanges();
    expect(el.querySelector('nav')).toBeNull();
    expect(el.querySelector('button[aria-label="Меню"]')).not.toBeNull();
  });
});
