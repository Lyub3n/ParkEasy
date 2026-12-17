import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Availability } from '../../core/api/availability.models';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { MondayNativeDateAdapter } from '../../core/i18n/monday-date-adapter';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityComponent } from './availability.component';

describe('Waitlist tracer', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const today = formatDate(todayInOffice());

  const data: Availability = {
    date: today,
    zones: [
      {
        zoneId: 'z1',
        zoneName: 'Зона А',
        free: 0,
        total: 1,
        canWaitlist: true,
        spots: [{ id: 's1', label: '7', hasEvCharger: true, isAccessible: true, state: 'taken' }],
      },
    ],
  };
  const entry: WaitlistEntry = {
    id: 'w1',
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: today,
    requireEvCharger: true,
    requireAccessible: true,
    status: 'Waiting',
    offeredReservationId: null,
    offerExpiresAt: null,
    createdAt: '2026-12-16T10:00:00Z',
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: signal({ id: 'u1', email: 'a@b.c', fullName: 'A', role: 'Employee' }), isAuthenticated: () => true } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'availability', component: AvailabilityComponent }]),
        { provide: MAT_DATE_LOCALE, useValue: 'bg' },
        { provide: DateAdapter, useClass: MondayNativeDateAdapter },
        { provide: MAT_DATE_FORMATS, useValue: MAT_NATIVE_DATE_FORMATS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => (el.innerHTML = ''));
  });

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('"Запиши ме" + confirm sends one POST /api/waitlist with filter flags, then the zone shows "Чакате"', async () => {
    await harness.navigateByUrl('/availability?ev=true&accessible=true', AvailabilityComponent);
    http.match('/api/zones').forEach((r) => r.flush([]));
    http.match((r) => r.url === '/api/availability').forEach((r) => r.flush(data));
    http.match((r) => r.url === '/api/reservations/mine').forEach((r) => r.flush({ items: [], page: 1, pageSize: 20, total: 0 }));
    http.match('/api/waitlist/mine').forEach((r) => r.flush([]));
    await settle();
    http.match('/api/waitlist/mine').forEach((r) => r.flush([]));
    http.match((r) => r.url === '/api/reservations/mine').forEach((r) => r.flush({ items: [], page: 1, pageSize: 20, total: 0 }));
    await settle();

    const el = harness.routeNativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Чакате');
    const join = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Запиши ме'))!;
    join.click();
    await settle();

    const dialogBtn = Array.from(document.querySelectorAll('mat-dialog-actions button')).find((b) =>
      b.textContent?.includes('Запиши ме'),
    ) as HTMLButtonElement;
    expect(document.querySelector('mat-dialog-content')?.textContent).toContain('Зарядна станция');
    dialogBtn.click();
    const posts = http.match((r) => r.method === 'POST' && r.url === '/api/waitlist');
    expect(posts.length).toBe(1);
    expect(posts[0].request.body).toEqual({ zoneId: 'z1', date: today, requireEvCharger: true, requireAccessible: true });
    posts[0].flush({ ...entry }, { status: 201, statusText: 'Created' });
    for (let i = 0; i < 40 && document.querySelector('mat-dialog-container') !== null; i++) {
      await settle();
      await new Promise((r) => setTimeout(r, 25));
    }
    await settle();

    http.match((r) => r.url === '/api/availability').forEach((r) => r.flush(data));
    http.match((r) => r.url === '/api/reservations/mine').forEach((r) => r.flush({ items: [], page: 1, pageSize: 20, total: 0 }));
    http.match('/api/waitlist/mine').forEach((r) => r.flush([entry]));
    await settle();

    expect(el.textContent).toContain('Чакате');
    expect(el.textContent).not.toContain('Запиши ме');
  });
});
