import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Availability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { AuthService } from '../../core/auth/auth.service';
import { MondayNativeDateAdapter } from '../../core/i18n/monday-date-adapter';
import { MyDataStore } from '../../core/state/my-data.store';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityComponent } from './availability.component';

describe('Waitlist and offers on the availability screen', () => {
  const today = formatDate(todayInOffice());
  const user = signal<{ id: string; email: string; fullName: string; role: string } | null>(null);
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  const world: { avail: Availability; entries: WaitlistEntry[]; offers: Reservation[]; dayMine: Reservation[] } = {
    avail: { date: today, zones: [] },
    entries: [],
    offers: [],
    dayMine: [],
  };

  const fullZone: Availability = {
    date: today,
    zones: [
      {
        zoneId: 'z1',
        zoneName: 'Зона А',
        free: 0,
        total: 1,
        canWaitlist: true,
        spots: [{ id: 's1', label: '7', hasEvCharger: false, isAccessible: false, state: 'taken' }],
      },
    ],
  };
  const offerZone: Availability = {
    date: today,
    zones: [
      {
        zoneId: 'z1',
        zoneName: 'Зона А',
        free: 0,
        total: 2,
        canWaitlist: false,
        spots: [
          { id: 's1', label: '7', hasEvCharger: false, isAccessible: false, state: 'mine' },
          { id: 's2', label: '8', hasEvCharger: false, isAccessible: false, state: 'offered' },
        ],
      },
    ],
  };

  const entry = (over: Partial<WaitlistEntry> = {}): WaitlistEntry => ({
    id: 'w1',
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: today,
    requireEvCharger: false,
    requireAccessible: false,
    status: 'Waiting',
    offeredReservationId: null,
    offerExpiresAt: null,
    createdAt: '2026-12-16T10:00:00Z',
    ...over,
  });
  const offer = (expiresAt: string, id = 'r1'): Reservation => ({
    id,
    spotId: 's1',
    spotLabel: '7',
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: today,
    status: 'Pending',
    source: 'Waitlist',
    offerExpiresAt: expiresAt,
  });
  const inMinutes = (m: number): string => new Date(Date.now() + m * 60_000).toISOString();
  const page = (items: Reservation[]) => ({ items, page: 1, pageSize: 20, total: items.length });

  function flushAll(): void {
    http.match('/api/zones').forEach((r) => r.flush([]));
    http.match((r) => r.url === '/api/availability').forEach((r) => r.flush(world.avail));
    http.match('/api/waitlist/mine').forEach((r) => r.flush(world.entries));
    http.match((r) => r.url === '/api/reservations/mine').forEach((r) =>
      r.flush(page(r.request.params.get('status') === 'Pending' ? world.offers : world.dayMine)),
    );
  }

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function boot(url = '/availability'): Promise<void> {
    await harness.navigateByUrl(url, AvailabilityComponent);
    await settle();
    flushAll();
    await settle();
    flushAll();
    await settle();
    el = harness.routeNativeElement as HTMLElement;
  }

  const button = (root: ParentNode, text: string): HTMLButtonElement | undefined =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(text));
  const dialogButton = (text: string): HTMLButtonElement | undefined => button(document.querySelector('mat-dialog-actions') ?? document, text);

  async function closeAnimation(): Promise<void> {
    for (let i = 0; i < 40 && document.querySelector('mat-dialog-container') !== null; i++) {
      await settle();
      await new Promise((r) => setTimeout(r, 25));
    }
    await settle();
  }

  beforeEach(async () => {
    world.avail = fullZone;
    world.entries = [];
    world.offers = [];
    world.dayMine = [];
    user.set({ id: 'A', email: 'a@b.c', fullName: 'A', role: 'Employee' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'availability', component: AvailabilityComponent }]),
        { provide: MAT_DATE_LOCALE, useValue: 'bg' },
        { provide: DateAdapter, useClass: MondayNativeDateAdapter },
        { provide: MAT_DATE_FORMATS, useValue: MAT_NATIVE_DATE_FORMATS },
        { provide: AuthService, useValue: { user, isAuthenticated: () => user() !== null } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    user.set(null);
    TestBed.tick();
    document.querySelectorAll('.cdk-overlay-container').forEach((n) => (n.innerHTML = ''));
  });

  async function openJoinDialog(): Promise<void> {
    button(el, 'Запиши ме')!.click();
    await settle();
  }

  describe('joining', () => {
    it('forwards EV and accessible filters and lists the matching chips', async () => {
      await boot('/availability?ev=true&accessible=true');
      await openJoinDialog();
      const text = document.querySelector('mat-dialog-content')?.textContent ?? '';
      expect(text).toContain('Зарядна станция');
      expect(text).toContain('Достъпно място');
      dialogButton('Запиши ме')!.click();
      const posts = http.match((r) => r.method === 'POST' && r.url === '/api/waitlist');
      expect(posts.length).toBe(1);
      expect(posts[0].request.body).toEqual({ zoneId: 'z1', date: today, requireEvCharger: true, requireAccessible: true });
    });

    it('sends false/false and shows "Без специални изисквания" with no filters', async () => {
      await boot();
      await openJoinDialog();
      expect(document.querySelector('mat-dialog-content')?.textContent).toContain('Без специални изисквания');
      dialogButton('Запиши ме')!.click();
      const posts = http.match((r) => r.method === 'POST' && r.url === '/api/waitlist');
      expect(posts[0].request.body).toEqual({ zoneId: 'z1', date: today, requireEvCharger: false, requireAccessible: false });
    });

    it('a double click sends one POST', async () => {
      await boot();
      await openJoinDialog();
      const btn = dialogButton('Запиши ме')!;
      btn.click();
      btn.click();
      expect(http.match((r) => r.method === 'POST' && r.url === '/api/waitlist').length).toBe(1);
    });

    const failures: [string, number, string, string][] = [
      ['already_waiting', 409, 'already_waiting', 'Вече сте в списъка на чакащите.'],
      ['spots_available', 409, 'spots_available', 'Има налични места за тази дата.'],
      ['date_out_of_range', 400, 'date_out_of_range', 'Избраната дата е извън позволения период.'],
    ];
    for (const [name, status, code, message] of failures) {
      it(`${status} ${name} shows the translated text and reloads data`, async () => {
        await boot();
        await openJoinDialog();
        dialogButton('Запиши ме')!.click();
        http
          .expectOne((r) => r.method === 'POST' && r.url === '/api/waitlist')
          .flush({ code }, { status, statusText: 'err' });
        await settle();
        expect(document.querySelector('mat-dialog-content [role="alert"]')?.textContent).toContain(message);
        expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
        expect(http.match('/api/waitlist/mine').length).toBeGreaterThan(0);
      });
    }
  });

  describe('waiting and leaving', () => {
    it('a Waiting entry replaces the join button with "Чакате" and "Напусни"; leave sends DELETE once', async () => {
      world.entries = [entry()];
      await boot();
      expect(el.textContent).toContain('Чакате');
      expect(el.textContent).toContain('Чакате от 16.12.2026');
      expect(button(el, 'Запиши ме')).toBeUndefined();
      expect(el.textContent).not.toMatch(/позиция/i);
      button(el, 'Напусни')!.click();
      await settle();
      expect(document.querySelector('mat-dialog-content')?.textContent).toContain('Ще излезете от списъка на чакащите за Зона А');
      const confirm = dialogButton('Напусни')!;
      confirm.click();
      confirm.click();
      const deletes = http.match((r) => r.method === 'DELETE' && r.url === '/api/waitlist/w1');
      expect(deletes.length).toBe(1);
      deletes[0].flush(null, { status: 204, statusText: 'No Content' });
      await closeAnimation();
    });

    it('an Offered entry shows "Имате оферта" and no "Напусни" or join button', async () => {
      world.entries = [entry({ status: 'Offered', offeredReservationId: 'r1' })];
      await boot();
      expect(el.textContent).toContain('Имате оферта');
      expect(button(el, 'Напусни')).toBeUndefined();
      expect(button(el, 'Запиши ме')).toBeUndefined();
    });
  });

  describe('offers', () => {
    beforeEach(() => {
      world.avail = offerZone;
      world.offers = [offer(inMinutes(10))];
      world.dayMine = [offer(inMinutes(10))];
    });

    it('shows the banner with a countdown and accept/decline; only the own Pending tile has buttons', async () => {
      await boot();
      const banner = el.querySelector('app-offer-banner')!;
      expect(banner.textContent).toContain('Предложено място 7 в Зона А');
      expect(banner.textContent).toMatch(/Изтича след\s+00:\d\d:\d\d/);
      expect(button(banner, 'Приеми офертата')).toBeDefined();
      expect(button(banner, 'Откажи офертата')).toBeDefined();
      const tiles = Array.from(el.querySelectorAll('app-spot-tile'));
      expect(tiles.length).toBe(2);
      expect(button(tiles[0], 'Приеми офертата')).toBeDefined();
      expect(button(tiles[0], 'Откажи офертата')).toBeDefined();
      expect(tiles[1].querySelectorAll('button').length).toBe(0); // offered to someone else
    });

    it('accept sends one POST even on a double click, then reloads', async () => {
      await boot();
      const btn = button(el.querySelector('app-offer-banner')!, 'Приеми офертата')!;
      btn.click();
      btn.click();
      const posts = http.match((r) => r.method === 'POST' && r.url === '/api/reservations/r1/accept');
      expect(posts.length).toBe(1);
      posts[0].flush({}, { status: 200, statusText: 'OK' });
      await settle();
      expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
    });

    const failures: [number, string, string][] = [
      [410, 'offer_expired', 'Офертата е изтекла.'],
      [409, 'offer_not_pending', 'Резервацията вече не е активна.'],
    ];
    for (const [status, code, message] of failures) {
      it(`accept ${status} ${code} shows its message and reloads`, async () => {
        await boot();
        button(el.querySelector('app-offer-banner')!, 'Приеми офертата')!.click();
        http
          .expectOne((r) => r.url === '/api/reservations/r1/accept')
          .flush({ code }, { status, statusText: 'err' });
        await settle();
        expect(el.querySelector('app-offer-banner [role="alert"]')?.textContent).toContain(message);
        expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
      });
    }

    it('decline shows the queue-leaving warning before any POST', async () => {
      await boot();
      button(el.querySelector('app-offer-banner')!, 'Откажи офертата')!.click();
      await settle();
      expect(document.querySelector('mat-dialog-content')?.textContent).toContain(
        'Ако откажете, излизате от опашката за това място. Сигурни ли сте?',
      );
      expect(http.match((r) => r.url.endsWith('/decline')).length).toBe(0);
      dialogButton('Откажи офертата')!.click();
      const posts = http.match((r) => r.method === 'POST' && r.url === '/api/reservations/r1/decline');
      expect(posts.length).toBe(1);
      posts[0].flush(null, { status: 204, statusText: 'No Content' });
      await closeAnimation();
    });

    it('a poll that finds a new offer reloads spots and the date reservation', async () => {
      world.offers = [];
      world.dayMine = [];
      world.avail = fullZone;
      await boot();
      expect(el.querySelector('app-offer-banner .banner')).toBeNull();
      world.offers = [offer(inMinutes(10))];
      TestBed.inject(MyDataStore).refresh();
      flushAll();
      await settle();
      expect(el.querySelector('app-offer-banner .banner')).not.toBeNull();
      expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
      expect(http.match((r) => r.url === '/api/reservations/mine' && r.params.get('status') === null).length).toBe(1);
    });

    it('a poll that finds the offer gone reloads spots and the date reservation', async () => {
      await boot();
      world.offers = [];
      TestBed.inject(MyDataStore).refresh();
      flushAll();
      await settle();
      expect(el.querySelector('app-offer-banner .banner')).toBeNull();
      expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
    });

    it('when user A becomes user B nothing of A stays, B is loaded and a late answer for A is ignored', async () => {
      await boot();
      expect(el.querySelector('app-offer-banner .banner')).not.toBeNull();
      TestBed.inject(MyDataStore).refresh();
      const inFlightForA = http.match(() => true);
      world.offers = [];
      world.dayMine = [];
      world.avail = fullZone;
      world.entries = [];
      user.set({ id: 'B', email: 'b@b.c', fullName: 'B', role: 'Employee' });
      TestBed.tick();
      await settle();
      expect(el.querySelector('app-offer-banner .banner')).toBeNull();
      // A's late answers arrive now
      inFlightForA.forEach((r) => {
        if (r.request.url === '/api/waitlist/mine') {
          r.flush([entry()]);
        } else if (r.request.url === '/api/reservations/mine') {
          r.flush(page([offer(inMinutes(10))]));
        } else if (r.request.url === '/api/availability') {
          r.flush(offerZone);
        }
      });
      await settle();
      flushAll();
      await settle();
      expect(el.querySelector('app-offer-banner .banner')).toBeNull();
      expect(el.textContent).not.toContain('Чакате');
    });

    it('expiry disables the buttons, keeps "Офертата изтече." and reloads once', async () => {
      world.offers = []; // boot without offers so the 1 s ticker is created later, under the mocked clock
      await boot();
      jasmine.clock().install();
      try {
        jasmine.clock().mockDate(new Date());
        world.offers = [offer(new Date(Date.now() + 3000).toISOString())];
        TestBed.inject(MyDataStore).refresh();
        flushAll();
        harness.detectChanges();
        const banner = el.querySelector('app-offer-banner')!;
        expect(button(banner, 'Приеми офертата')!.disabled).toBeFalse();

        jasmine.clock().tick(2000);
        harness.detectChanges();
        expect(button(banner, 'Приеми офертата')!.disabled).toBeFalse();
        expect(http.match('/api/waitlist/mine').length).toBe(0);

        jasmine.clock().tick(1000);
        harness.detectChanges();
        expect(button(banner, 'Приеми офертата')!.disabled).toBeTrue();
        expect(button(banner, 'Откажи офертата')!.disabled).toBeTrue();
        expect(banner.textContent).toContain('Офертата изтече.');
        expect(http.match('/api/waitlist/mine').length).toBe(1);
        expect(http.match((r) => r.url === '/api/reservations/mine' && r.params.get('status') === 'Pending').length).toBe(1);

        // the server still reports Pending: the offer stays and nothing reloads again
        flushAll();
        jasmine.clock().tick(5000);
        harness.detectChanges();
        expect(banner.textContent).toContain('Офертата изтече.');
        expect(http.match('/api/waitlist/mine').length).toBe(0);
        expect(http.match((r) => r.url === '/api/reservations/mine' && r.params.get('status') === 'Pending').length).toBe(0);
      } finally {
        user.set(null);
        TestBed.tick();
        jasmine.clock().uninstall();
      }
    });
  });

  it('never renders a queue position', async () => {
    world.entries = [entry()];
    await boot();
    expect(el.textContent).not.toMatch(/позиция|#\d|\d+-?(ти|ви|ри)\s+на опашката/i);
  });

  it('a network error on join shows the server text and reloads data', async () => {
    await boot();
    await openJoinDialog();
    dialogButton('Запиши ме')!.click();
    http
      .expectOne((r) => r.method === 'POST' && r.url === '/api/waitlist')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await settle();
    expect(document.querySelector('mat-dialog-content [role="alert"]')?.textContent).toContain('Възникна проблем със сървъра');
    expect(http.match((r) => r.url === '/api/availability').length).toBe(1);
  });
});
