import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Availability } from '../../core/api/availability.models';
import { MondayNativeDateAdapter } from '../../core/i18n/monday-date-adapter';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityComponent } from './availability.component';

describe('Reserve tracer', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const today = formatDate(todayInOffice());

  const data: Availability = {
    date: today,
    zones: [
      {
        zoneId: 'z1',
        zoneName: 'Зона А',
        free: 1,
        total: 1,
        canWaitlist: false,
        spots: [{ id: 's1', label: '7', hasEvCharger: false, isAccessible: false, state: 'free' }],
      },
    ],
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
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

  it('click Резервирай + confirm sends one POST, then reloads availability and mine', async () => {
    await harness.navigateByUrl('/availability', AvailabilityComponent);
    http.match('/api/zones').forEach((r) => r.flush([]));
    http.match((r) => r.url === '/api/availability').forEach((r) => r.flush(data));
    http.match((r) => r.url === '/api/reservations/mine').forEach((r) => r.flush({ items: [], page: 1, pageSize: 20, total: 0 }));
    await settle();

    const tileBtn = Array.from((harness.routeNativeElement as HTMLElement).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Резервирай'),
    )!;
    tileBtn.click();
    await settle();

    const dialogBtn = Array.from(document.querySelectorAll('mat-dialog-actions button')).find((b) =>
      b.textContent?.includes('Резервирай'),
    ) as HTMLButtonElement;
    expect(document.querySelector('mat-dialog-content')?.textContent).toContain('Зона А');
    dialogBtn.click();
    const posts = http.match((r) => r.method === 'POST' && r.url === '/api/reservations');
    expect(posts.length).toBe(1);
    expect(posts[0].request.body).toEqual({ spotId: 's1', date: today });
    posts[0].flush({}, { status: 201, statusText: 'Created' });
    // afterClosed fires once the dialog's close animation finishes
    for (let i = 0; i < 40 && document.querySelector('mat-dialog-container') !== null; i++) {
      await settle();
      await new Promise((r) => setTimeout(r, 25));
    }
    await settle();

    expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
    const mineReqs = http.match((r) => r.url === '/api/reservations/mine');
    expect(mineReqs.length).toBe(1);
    expect(mineReqs[0].request.params.get('from')).toBe(today);
    expect(mineReqs[0].request.params.get('to')).toBe(today);
  });
});
