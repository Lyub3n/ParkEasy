import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpHeaders } from '@angular/common/http';
import { Availability } from '../../core/api/availability.models';
import { MondayNativeDateAdapter } from '../../core/i18n/monday-date-adapter';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityComponent } from './availability.component';

const ZONE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

const payload = (zones: Availability['zones']): Availability => ({ date: formatDate(todayInOffice()), zones });

const zone = (over: Partial<Availability['zones'][number]> = {}): Availability['zones'][number] => ({
  zoneId: ZONE,
  zoneName: 'Зона А',
  free: 1,
  total: 1,
  canWaitlist: false,
  spots: [{ id: 's1', label: '1', hasEvCharger: false, isAccessible: false, state: 'free' }],
  ...over,
});

describe('AvailabilityComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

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
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => (el.innerHTML = ''));
  });

  const el = () => harness.routeNativeElement as HTMLElement;
  const availabilityReqs = () => http.match((r) => r.url === '/api/availability');

  async function open(url = '/availability'): Promise<void> {
    await harness.navigateByUrl(url, AvailabilityComponent);
    http.match('/api/zones').forEach((r) => r.flush([{ id: ZONE, name: 'Зона А', description: null, isActive: true }]));
  }

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function lastReq(): Promise<TestRequest> {
    const reqs = availabilityReqs();
    expect(reqs.length).toBeGreaterThan(0);
    return reqs[reqs.length - 1];
  }

  it('shows loading on first load, then zones', async () => {
    await open();
    harness.detectChanges();
    expect(el().textContent).toContain('Зареждане на местата…');
    const req = await lastReq();
    expect(req.request.params.get('date')).toBe(formatDate(todayInOffice()));
    expect(req.request.params.has('hasEvCharger')).toBeFalse();
    req.flush(payload([zone()]));
    await settle();
    expect(el().textContent).toContain('Зона А');
    expect(el().textContent).not.toContain('Зареждане на местата…');
  });

  it('sends hasEvCharger only when ev=true in URL', async () => {
    await open('/availability?ev=true&accessible=true');
    harness.detectChanges();
    const req = await lastReq();
    expect(req.request.params.get('hasEvCharger')).toBe('true');
    expect(req.request.params.get('isAccessible')).toBe('true');
    expect(req.request.params.get('date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    req.flush(payload([zone()]));
  });

  it('empty without filters', async () => {
    await open();
    (await lastReq()).flush(payload([]));
    await settle();
    expect(el().textContent).toContain('Няма налични места');
    expect(el().textContent).toContain('Няма активни места за избраната дата. Опитайте с друга дата.');
  });

  it('empty with filters offers "Изчисти филтрите" which resets query params', async () => {
    await open('/availability?ev=true');
    (await lastReq()).flush(payload([zone({ free: 0, total: 0, spots: [] })]));
    await settle();
    expect(el().textContent).toContain('Няма места, отговарящи на филтрите');
    const btn = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Изчисти филтрите'))!;
    btn.click();
    await settle();
    expect(router.url).toBe('/availability');
    (await lastReq()).flush(payload([zone()]));
  });

  it('error shows alert; "Опитай пак" refetches with same filters and succeeds', async () => {
    await open('/availability?ev=true');
    (await lastReq()).flush({}, { status: 500, statusText: 'err' });
    await settle();
    const alert = el().querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Не успяхме да заредим местата. Проверете връзката си и опитайте пак.');
    (Array.from(alert.querySelectorAll('button')).find((b) => b.textContent?.includes('Опитай пак')))!.click();
    const retry = await lastReq();
    expect(retry.request.params.get('hasEvCharger')).toBe('true');
    retry.flush(payload([zone()]));
    await settle();
    expect(el().querySelector('[role="alert"]')).toBeNull();
    expect(el().textContent).toContain('Зона А');
  });

  it('after an error a filter change fetches again', async () => {
    await open();
    (await lastReq()).flush({}, { status: 500, statusText: 'err' });
    await settle();
    await router.navigate([], { queryParams: { ev: 'true' } });
    await settle();
    const req = await lastReq();
    expect(req.request.params.get('hasEvCharger')).toBe('true');
    req.flush(payload([zone()]));
    await settle();
    expect(el().textContent).toContain('Зона А');
  });

  it('429 uses the Retry-After message', async () => {
    await open();
    (await lastReq()).flush({}, { status: 429, statusText: 'x', headers: new HttpHeaders({ 'Retry-After': '7' }) });
    await settle();
    expect(el().textContent).toContain('Опитайте отново след 7 сек.');
  });

  it('zone with total=0 and no filters shows "Няма места", no "Пълна", no NaN', async () => {
    await open();
    (await lastReq()).flush(payload([zone({ free: 0, total: 0, spots: [] })]));
    await settle();
    expect(el().textContent).toContain('Няма места');
    expect(el().textContent).not.toContain('Пълна');
    expect(el().textContent).not.toMatch(/NaN|Infinity/);
  });

  it('full zone still renders tiles', async () => {
    await open();
    (await lastReq()).flush(
      payload([zone({ free: 0, total: 1, spots: [{ id: 's', label: '5', hasEvCharger: false, isAccessible: false, state: 'taken' }] })]),
    );
    await settle();
    expect(el().textContent).toContain('Пълна');
    expect(el().querySelectorAll('[role="listitem"]').length).toBe(1);
  });

  describe('refetch on filter/date change', () => {
    const busy = () => el().querySelector('.zones')!.getAttribute('aria-busy');
    const bar = () => el().querySelector('.pending mat-progress-bar');

    async function loaded(zones: Availability['zones'], url = '/availability'): Promise<void> {
      await open(url);
      (await lastReq()).flush(payload(zones));
      await settle();
    }

    it('keeps old zones with aria-busy and progress bar, without the loading text', async () => {
      await loaded([zone()]);
      expect(busy()).toBe('false');
      expect(bar()).toBeNull();
      await router.navigate([], { queryParams: { ev: 'true' } });
      await settle();
      expect(busy()).toBe('true');
      expect(bar()).not.toBeNull();
      expect(el().textContent).toContain('Зона А');
      expect(el().textContent).not.toContain('Зареждане на местата…');
      (await lastReq()).flush(payload([zone({ zoneName: 'Зона Б' })]));
      await settle();
      expect(busy()).toBe('false');
      expect(bar()).toBeNull();
      expect(el().textContent).toContain('Зона Б');
      expect(el().textContent).not.toContain('Зона А');
    });

    it('keeps old zones while a date change is pending', async () => {
      await loaded([zone()]);
      const other = new Date(todayInOffice());
      other.setDate(other.getDate() + 1);
      await router.navigate([], { queryParams: { date: formatDate(other) } });
      await settle();
      expect(busy()).toBe('true');
      expect(el().textContent).toContain('Зона А');
      expect(el().textContent).not.toContain('Зареждане на местата…');
      (await lastReq()).flush(payload([zone()]));
    });

    it('does not show the empty state while pending', async () => {
      await loaded([]);
      expect(el().textContent).toContain('Няма налични места');
      await router.navigate([], { queryParams: { ev: 'true' } });
      await settle();
      expect(el().textContent).not.toContain('Няма налични места');
      expect(el().textContent).not.toContain('Няма места, отговарящи на филтрите');
      (await lastReq()).flush(payload([zone({ free: 0, total: 0, spots: [] })]));
      await settle();
      expect(el().textContent).toContain('Няма места, отговарящи на филтрите');
    });

    it('does not apply the new pending filter to the old data', async () => {
      await loaded([zone(), zone({ zoneId: 'z2', zoneName: 'Празна зона', free: 0, total: 0, spots: [] })]);
      expect(el().textContent).toContain('Празна зона');
      await router.navigate([], { queryParams: { ev: 'true' } });
      await settle();
      // old data was fetched without filters, so the empty zone must stay visible
      expect(el().textContent).toContain('Празна зона');
      (await lastReq()).flush(payload([zone(), zone({ zoneId: 'z2', zoneName: 'Празна зона', free: 0, total: 0, spots: [] })]));
      await settle();
      // now data was fetched with ev=true, so the empty zone is hidden
      expect(el().textContent).not.toContain('Празна зона');
    });

    it('keeps filtering by the old filters when the filter is cleared while pending', async () => {
      await loaded(
        [zone(), zone({ zoneId: 'z2', zoneName: 'Празна зона', free: 0, total: 0, spots: [] })],
        '/availability?ev=true',
      );
      expect(el().textContent).not.toContain('Празна зона');
      await router.navigate([], { queryParams: {} });
      await settle();
      expect(el().textContent).not.toContain('Празна зона');
      (await lastReq()).flush(payload([zone(), zone({ zoneId: 'z2', zoneName: 'Празна зона', free: 0, total: 0, spots: [] })]));
      await settle();
      expect(el().textContent).toContain('Празна зона');
    });

    it('removes old zones on error', async () => {
      await loaded([zone()]);
      await router.navigate([], { queryParams: { ev: 'true' } });
      await settle();
      (await lastReq()).flush({}, { status: 500, statusText: 'err' });
      await settle();
      expect(el().querySelector('[role="alert"]')).not.toBeNull();
      expect(el().querySelector('app-zone-section')).toBeNull();
      expect(el().textContent).not.toContain('Зона А');
      expect(busy()).toBe('false');
    });

    it('shows the loading text only on the first load', async () => {
      await open();
      harness.detectChanges();
      expect(el().textContent).toContain('Зареждане на местата…');
      expect(busy()).toBe('true');
      (await lastReq()).flush(payload([zone()]));
      await settle();
      await router.navigate([], { queryParams: { accessible: 'true' } });
      await settle();
      expect(el().textContent).not.toContain('Зареждане на местата…');
      (await lastReq()).flush(payload([zone()]));
    });
  });

  describe('date input', () => {
    const input = () => el().querySelector('input')!;
    const calendar = () => document.querySelector('mat-calendar');

    it('is readonly and typing does not change the filter', async () => {
      await open();
      (await lastReq()).flush(payload([zone()]));
      await settle();
      expect(input().hasAttribute('readonly')).toBeTrue();
      input().dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
      await settle();
      // readonly: the browser never edits the value, so no parse path runs
      expect(input().value).not.toContain('05.01.2027');
      expect(router.url).toBe('/availability');
      expect(availabilityReqs().length).toBe(0);
    });

    for (const [name, make] of [
      ['click', () => new MouseEvent('click', { bubbles: true })],
      ['Enter', () => new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })],
      ['Space', () => new KeyboardEvent('keydown', { key: ' ', bubbles: true })],
      ['ArrowDown', () => new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })],
    ] as [string, () => Event][]) {
      it(`${name} opens the calendar`, async () => {
        await open();
        (await lastReq()).flush(payload([zone()]));
        await settle();
        expect(calendar()).toBeNull();
        input().dispatchEvent(make());
        await settle();
        expect(calendar()).not.toBeNull();
      });
    }
  });
});
