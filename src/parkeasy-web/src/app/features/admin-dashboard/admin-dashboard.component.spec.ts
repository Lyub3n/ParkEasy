import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AdminDashboardComponent } from './admin-dashboard.component';

const SUMMARY = '/api/admin/dashboard/summary';
const OCC = '/api/admin/dashboard/occupancy';
const TOP = '/api/admin/dashboard/top-users';

describe('AdminDashboardComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const today = todayInOffice();
  const iso = (offset: number) => formatDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'dash', component: AdminDashboardComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.match(() => true));

  const settle = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  const el = () => harness.routeNativeElement as HTMLElement;
  const req = (url: string): TestRequest => http.expectOne((r) => r.url === url);
  const summary = (over: object = {}) => ({
    from: iso(0), to: iso(13), totalReservations: 10, averageOccupancy: 0.2, cancellations: 3, waitingNow: 1, ...over,
  });
  const row = (date: string, zoneId: string, activeSpots: number, confirmed: number) => ({
    date, zoneId, zoneName: 'Зона ' + zoneId, activeSpots, confirmed, occupancy: activeSpots ? confirmed / activeSpots : 0,
  });

  async function open(url = '/dash') {
    await harness.navigateByUrl(url, AdminDashboardComponent);
    await settle();
  }

  it('sends the default range to all three endpoints and refetches on period change', async () => {
    await open();
    for (const url of [SUMMARY, OCC, TOP]) {
      const r = req(url);
      expect(r.request.params.get('from')).toBe(iso(0));
      expect(r.request.params.get('to')).toBe(iso(13));
      r.flush(url === SUMMARY ? summary() : []);
    }
    await settle();

    const chip = Array.from(el().querySelectorAll('mat-chip-option')).find((c) =>
      c.textContent!.includes('Последните 7'),
    )!.querySelector('button.mdc-evolution-chip__action') as HTMLElement;
    chip.click();
    await settle();
    expect(TestBed.inject(Router).url).toContain('period=last7');
    for (const url of [SUMMARY, OCC, TOP]) {
      const r = req(url);
      expect(r.request.params.get('from')).toBe(iso(-6));
      expect(r.request.params.get('to')).toBe(iso(0));
      r.flush(url === SUMMARY ? summary() : []);
    }
  });

  it('shows "-" cancellations at 0 reservations and a percentage otherwise', async () => {
    await open();
    req(SUMMARY).flush(summary({ totalReservations: 0, cancellations: 0 }));
    req(OCC).flush([]);
    req(TOP).flush([]);
    await settle();
    expect(el().querySelector('[data-kpi="cancellations"]')!.textContent!.trim()).toBe('-');

    TestBed.inject(Router).navigateByUrl('/dash?period=last7');
    await settle();
    req(SUMMARY).flush(summary({ totalReservations: 4, cancellations: 1 }));
    req(OCC).flush([]);
    req(TOP).flush([]);
    await settle();
    expect(el().querySelector('[data-kpi="cancellations"]')!.textContent!.trim()).toBe('25%');
  });

  it('shows occupancy today x100, never 0%', async () => {
    await open();
    req(SUMMARY).flush(summary());
    req(OCC).flush([row(iso(0), 'a', 250, 64), row(iso(1), 'a', 250, 0)]);
    req(TOP).flush([]);
    await settle();
    expect(el().querySelector('[data-kpi="occupancy"]')!.textContent!.trim()).toBe('26%');
  });

  it('fails sections independently and Опитай пак recovers', async () => {
    await open();
    req(SUMMARY).flush(summary());
    req(OCC).flush([row(iso(0), 'a', 10, 5)]);
    req(TOP).flush({ code: 'x' }, { status: 500, statusText: 'err' });
    await settle();
    expect(el().querySelector('[data-kpi="reservations"]')!.textContent).toContain('10');
    expect(el().querySelector('app-occupancy-chart')).not.toBeNull();
    const retry = Array.from(el().querySelectorAll('button')).find((b) => b.textContent!.includes('Опитай пак')) as HTMLElement;
    expect(retry).toBeTruthy();
    retry.click();
    await settle();
    req(TOP).flush([{ userId: 'u1', fullName: 'Мария Петрова', confirmedCount: 7 }]);
    await settle();
    expect(el().querySelector('.top')!.textContent).toContain('Мария Петрова');
    expect(el().querySelector('.top')!.textContent).toContain('7');
  });

  it('empty occupancy renders the empty text', async () => {
    await open();
    req(SUMMARY).flush(summary());
    req(OCC).flush([]);
    req(TOP).flush([]);
    await settle();
    expect(el().textContent).toContain('Няма данни за избрания период.');
  });

  it('chart exposes role=img and a data table', async () => {
    await open();
    req(SUMMARY).flush(summary());
    req(OCC).flush([row(iso(0), 'a', 10, 5)]);
    req(TOP).flush([]);
    await settle();
    expect(el().querySelector('[role="img"]')).not.toBeNull();
    expect(el().querySelector('details table')).not.toBeNull();
    expect(el().querySelector('details summary')!.textContent).toContain('Данни по дни');
  });

  it('a zone at 120% shows 120%, a full bar and Висока заетост', async () => {
    await open();
    req(SUMMARY).flush(summary());
    req(OCC).flush([row(iso(0), 'a', 5, 6)]);
    req(TOP).flush([]);
    await settle();
    const zone = el().querySelector('.zone')!;
    expect(zone.textContent).toContain('120%');
    expect(zone.textContent).toContain('Висока заетост');
    const bar = zone.querySelector('mat-progress-bar')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
  });

  it('clicking the selected period chip keeps it selected', async () => {
    await open();
    for (const url of [SUMMARY, OCC, TOP]) {
      req(url).flush(url === SUMMARY ? summary() : []);
    }
    await settle();
    const chips = () => Array.from(el().querySelectorAll('mat-chip-option'));
    const selected = () => chips().filter((c) => c.classList.contains('mat-mdc-chip-selected'));
    await new Promise((r) => setTimeout(r, 50));
    await settle();
    expect(selected().length).toBe(1);
    const label = selected()[0].textContent;
    (selected()[0].querySelector('button.mdc-evolution-chip__action') as HTMLElement).click();
    await settle();
    http.match(() => true);
    await settle();
    expect(selected().length).toBe(1);
    expect(selected()[0].textContent).toBe(label);
  });
});