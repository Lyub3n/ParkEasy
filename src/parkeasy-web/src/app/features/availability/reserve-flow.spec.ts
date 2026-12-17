import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Availability, SpotAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';
import { MondayNativeDateAdapter } from '../../core/i18n/monday-date-adapter';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityComponent } from './availability.component';

describe('Reservation screen (QA-05)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const today = formatDate(todayInOffice());

  const spot = (id: string, state: SpotAvailability['state'], label = id): SpotAvailability => ({
    id,
    label,
    hasEvCharger: false,
    isAccessible: false,
    state,
  });
  const availability = (spots: SpotAvailability[]): Availability => ({
    date: today,
    zones: [{ zoneId: 'z1', zoneName: 'Зона А', free: 1, total: spots.length, canWaitlist: false, spots }],
  });
  const reservation = (spotId: string, status: Reservation['status'] = 'Confirmed'): Reservation => ({
    id: 'r1',
    spotId,
    spotLabel: spotId,
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: today,
    status,
    source: 'Direct',
    offerExpiresAt: null,
  });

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

  const page = () => harness.routeNativeElement as HTMLElement;
  const avail = () => http.match((r) => r.url === '/api/availability');
  const mineReqs = () => http.match((r) => r.url === '/api/reservations/mine');
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function load(spots: SpotAvailability[], mine: Reservation[]): Promise<void> {
    await harness.navigateByUrl('/availability', AvailabilityComponent);
    http.match('/api/zones').forEach((r) => r.flush([]));
    avail().forEach((r) => r.flush(availability(spots)));
    mineReqs().forEach((r) => r.flush({ items: mine, page: 1, pageSize: 20, total: mine.length }));
    await settle();
  }

  const button = (root: ParentNode, text: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined;
  const dialogButton = (text: string) => button(document.querySelector('mat-dialog-container')!, text)!;

  async function openReserveDialog(): Promise<void> {
    button(page(), 'Резервирай')!.click();
    await settle();
  }

  async function waitDialogClosed(): Promise<void> {
    for (let i = 0; i < 40 && document.querySelector('mat-dialog-container') !== null; i++) {
      await settle();
      await sleep(25);
    }
    await settle();
  }

  const snack = () => document.querySelector('.mat-mdc-snack-bar-container')?.textContent ?? '';

  describe('reserve', () => {
    it('success: one POST {spotId, date}, snackbar, reload of availability and mine', async () => {
      await load([spot('s1', 'free')], []);
      await openReserveDialog();
      dialogButton('Резервирай').click();
      const posts = http.match((r) => r.method === 'POST' && r.url === '/api/reservations');
      expect(posts.length).toBe(1);
      expect(posts[0].request.body).toEqual({ spotId: 's1', date: today });
      posts[0].flush({}, { status: 201, statusText: 'Created' });
      await waitDialogClosed();
      expect(snack()).toContain('Мястото е резервирано.');
      expect(avail().length).toBe(1);
      expect(mineReqs().length).toBe(1);
    });

    it('double click sends exactly one POST and disables the buttons', async () => {
      await load([spot('s1', 'free')], []);
      await openReserveDialog();
      const btn = dialogButton('Резервирай');
      btn.click();
      btn.click();
      harness.detectChanges();
      expect(btn.disabled).toBeTrue();
      expect(dialogButton('Назад').disabled).toBeTrue();
      expect(http.match((r) => r.method === 'POST' && r.url === '/api/reservations').length).toBe(1);
    });

    const failures: [string, number, string | null, string, boolean][] = [
      ['409 spot_taken', 409, 'spot_taken', 'Мястото вече е резервирано.', false],
      ['409 user_already_reserved', 409, 'user_already_reserved', 'Вече имате резервация за тази дата.', false],
      ['409 spot_inactive', 409, 'spot_inactive', 'Мястото или зоната не са активни.', false],
      ['409 unknown code', 409, 'something_new', 'Нещо се обърка. Опитайте отново.', true],
      ['400 date_out_of_range', 400, 'date_out_of_range', 'Избраната дата е извън позволения период.', false],
      ['410 offer_expired', 410, 'offer_expired', 'Офертата е изтекла.', true],
      ['404 not_found', 404, 'not_found', 'Не беше намерено.', false],
      ['500', 500, null, 'Възникна проблем със сървъра. Опитайте отново след малко.', true],
      ['network error (0)', 0, null, 'Възникна проблем със сървъра. Опитайте отново след малко.', true],
    ];

    for (const [name, status, code, text, retryable] of failures) {
      it(`${name}: dialog stays open with "${text}", data reloads, no second POST`, async () => {
        await load([spot('s1', 'free')], []);
        await openReserveDialog();
        dialogButton('Резервирай').click();
        const posts = http.match((r) => r.method === 'POST' && r.url === '/api/reservations');
        expect(posts.length).toBe(1);
        if (status === 0) {
          posts[0].error(new ProgressEvent('error'));
        } else {
          posts[0].flush(code ? { code } : {}, { status, statusText: 'x' });
        }
        await settle();
        const alert = document.querySelector('mat-dialog-container [role="alert"]');
        expect(alert?.textContent).toContain(text);
        expect(document.querySelector('mat-dialog-container')).not.toBeNull();
        expect(avail().length).toBe(1);
        expect(mineReqs().length).toBe(1);
        if (retryable) {
          expect(dialogButton('Резервирай').disabled).toBeFalse();
        } else {
          expect(button(document.querySelector('mat-dialog-container')!, 'Резервирай')).toBeUndefined();
          expect(dialogButton('Назад').disabled).toBeFalse();
        }
        expect(http.match((r) => r.method === 'POST').length).toBe(0);
      });
    }

    it('a free tile with an existing reservation has no "Резервирай" button', async () => {
      await load([spot('s1', 'free'), spot('s2', 'mine')], [reservation('s2', 'Pending')]);
      expect(button(page(), 'Резервирай')).toBeUndefined();
      expect(page().textContent).toContain('Вече имате резервация за тази дата');
    });

    it('a cancelled reservation does not block reserving', async () => {
      await load([spot('s1', 'free')], [reservation('s9', 'Cancelled')]);
      expect(button(page(), 'Резервирай')).toBeDefined();
    });
  });

  describe('cancel', () => {
    it('Confirmed mine tile: confirm dialog, one DELETE, snackbar, reload', async () => {
      await load([spot('s2', 'mine', '5')], [reservation('s2')]);
      button(page(), 'Откажи резервацията')!.click();
      await settle();
      const text = document.querySelector('mat-dialog-container')!.textContent!;
      expect(text).toContain('Да откажем ли резервацията');
      expect(text).toContain('място 5');
      const del = dialogButton('Откажи резервацията');
      del.click();
      del.click();
      const dels = http.match((r) => r.method === 'DELETE');
      expect(dels.length).toBe(1);
      expect(dels[0].request.url).toBe('/api/reservations/r1');
      dels[0].flush(null, { status: 204, statusText: 'No Content' });
      await waitDialogClosed();
      expect(snack()).toContain('Резервацията е отказана.');
      expect(avail().length).toBe(1);
      expect(mineReqs().length).toBe(1);
    });

    it('409 on cancel keeps the dialog, shows the message and reloads', async () => {
      await load([spot('s2', 'mine')], [reservation('s2')]);
      button(page(), 'Откажи резервацията')!.click();
      await settle();
      dialogButton('Откажи резервацията').click();
      http.expectOne((r) => r.method === 'DELETE').flush({ code: 'offer_not_pending' }, { status: 409, statusText: 'x' });
      await settle();
      expect(document.querySelector('mat-dialog-container [role="alert"]')?.textContent).toContain(
        'Резервацията вече не е активна.',
      );
      expect(avail().length).toBe(1);
      expect(mineReqs().length).toBe(1);
      expect(http.match((r) => r.method === 'DELETE').length).toBe(0);
    });

    it('a Pending mine tile offers no cancel here', async () => {
      await load([spot('s2', 'mine')], [reservation('s2', 'Pending')]);
      expect(button(page(), 'Откажи резервацията')).toBeUndefined();
    });
  });
});
