import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import { provideRouter } from '@angular/router';
import { Reservation } from '../../core/api/reservations.models';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { MyDataStore, OfferView } from '../../core/state/my-data.store';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { selectUpcoming } from './upcoming-section.component';
import { MyReservationsComponent } from './my-reservations.component';

describe('MyReservationsComponent', () => {
  const today = formatDate(todayInOffice());
  const offers = signal<OfferView[]>([]);
  const refresh = jasmine.createSpy('refresh');
  const offersChanged = new Subject<void>();
  const userChanged = new Subject<void>();
  let http: HttpTestingController;
  let fixture: ComponentFixture<MyReservationsComponent>;
  let el: HTMLElement;

  const res = (id: string, over: Partial<Reservation> = {}): Reservation => ({
    id,
    spotId: 's' + id,
    spotLabel: id,
    zoneId: 'z',
    zoneName: 'Зона А',
    date: today,
    status: 'Confirmed',
    source: 'Direct',
    offerExpiresAt: null,
    ...over,
  });
  const entry = (id: string, status: string): WaitlistEntry => ({
    id,
    zoneId: 'z',
    zoneName: 'Зона ' + id,
    date: today,
    requireEvCharger: false,
    requireAccessible: false,
    status,
    offeredReservationId: null,
    offerExpiresAt: null,
    createdAt: '2026-12-16T10:00:00Z',
  });
  const paged = (items: Reservation[], total = items.length, page = 1) => ({ items, page, pageSize: 10, total });

  const upcomingReqs = () =>
    http.match((r) => r.url === '/api/reservations/mine' && r.params.get('status') === 'Confirmed');
  const historyReqs = () => http.match((r) => r.url === '/api/reservations/mine' && r.params.get('view') === 'history');
  const waitingReqs = () => http.match('/api/waitlist/mine');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** The dialog closes after its exit animation; poll until the parent has reloaded. */
  async function waitForRefresh(): Promise<void> {
    for (let i = 0; i < 60 && refresh.calls.count() === 0; i++) {
      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();
    }
    expect(refresh).toHaveBeenCalled();
    await settle();
  }

  interface World {
    upcoming: Reservation[] | 'error';
    history: Reservation[] | 'error';
    historyTotal?: number;
    waiting: WaitlistEntry[] | 'error';
  }

  function flushWorld(w: World): void {
    const fail = { status: 500, statusText: 'Server Error' };
    upcomingReqs().forEach((r) =>
      w.upcoming === 'error' ? r.flush({}, fail) : r.flush(paged(w.upcoming)),
    );
    historyReqs().forEach((r) =>
      w.history === 'error'
        ? r.flush({}, fail)
        : r.flush(paged(w.history, w.historyTotal ?? w.history.length, Number(r.request.params.get('page')))),
    );
    waitingReqs().forEach((r) => (w.waiting === 'error' ? r.flush({}, fail) : r.flush(w.waiting)));
  }

  async function boot(w: World): Promise<void> {
    fixture = TestBed.createComponent(MyReservationsComponent);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    flushWorld(w);
    await settle();
  }

  beforeEach(() => {
    offers.set([]);
    refresh.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MyDataStore, useValue: { offers, refresh, offersChanged, userChanged } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  const text = () => el.textContent ?? '';

  it('selectUpcoming keeps Confirmed rows from today, nearest first', () => {
    const rows = [
      res('c', { date: '2999-01-03' }),
      res('x', { date: '2000-01-01' }),
      res('a', { date: '2999-01-01' }),
      res('p', { date: '2999-01-02', status: 'Pending' }),
    ];
    expect(selectUpcoming(rows, today).map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('shows all four section headings without tabs (offers hidden when none)', async () => {
    await boot({ upcoming: [], history: [], waiting: [] });
    expect(text()).not.toContain('Оферти');
    for (const h of ['Предстоящи', 'Чакам за място', 'История']) {
      expect(text()).toContain(h);
    }
    expect(el.querySelector('mat-tab-group')).toBeNull();
  });

  it('shows the exact empty copy for each section', async () => {
    await boot({ upcoming: [], history: [], waiting: [] });
    expect(text()).toContain('Нямате предстоящи резервации');
    expect(text()).toContain('Изберете свободно място от Наличност.');
    expect(text()).toContain('Към наличността');
    expect(text()).toContain('Не чакате за място.');
    expect(text()).toContain('Все още няма история.');
  });

  it('shows the offers section when an offer exists', async () => {
    offers.set([{ reservation: res('o', { status: 'Pending', offerExpiresAt: '2999-01-01T00:00:00Z' }), secondsLeft: 600, expired: false }]);
    await boot({ upcoming: [], history: [], waiting: [] });
    expect(text()).toContain('Оферти');
    expect(text()).toContain('Приеми офертата');
  });

  it('history requests carry view=history, pageSize=10 and page; second page renders', async () => {
    await boot({ upcoming: [], history: [res('h1', { status: 'Cancelled' })], historyTotal: 12, waiting: [] });
    expect(text()).toContain('Отказана');
    el.querySelector<HTMLElement>('.mat-mdc-paginator-navigation-next')!.click();
    await settle();
    const reqs = historyReqs();
    expect(reqs.length).toBe(1);
    expect(reqs[0].request.params.get('pageSize')).toBe('10');
    expect(reqs[0].request.params.get('page')).toBe('2');
    reqs[0].flush(paged([res('h2', { status: 'Expired', spotLabel: 'ВТОРА' })], 12, 2));
    await settle();
    expect(text()).toContain('ВТОРА');
    expect(text()).toContain('Изтекла оферта');
    expect(text()).not.toMatch(/Expired|Cancelled|Declined/);
  });

  it('one failing section shows its error while the others render; retry recovers', async () => {
    await boot({ upcoming: [res('u1')], history: [res('h1', { status: 'Declined' })], waiting: 'error' });
    expect(text()).toContain('Опитай пак');
    expect(text()).toContain('Място u1');
    expect(text()).toContain('Отказана оферта');
    const retry = Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Опитай пак'))!;
    retry.click();
    await settle();
    expect(upcomingReqs().length + historyReqs().length).toBe(0);
    waitingReqs()[0].flush([entry('W1', 'Waiting')]);
    await settle();
    expect(text()).toContain('Зона W1');
    expect(text()).not.toContain('Опитай пак');
  });

  it('lists only Waiting entries; Offered ones have no leave button', async () => {
    await boot({ upcoming: [], history: [], waiting: [entry('W1', 'Waiting'), entry('O1', 'Offered')] });
    expect(text()).toContain('Зона W1');
    expect(text()).not.toContain('Зона O1');
    const leave = Array.from(el.querySelectorAll('button')).filter((b) => b.textContent!.includes('Напусни списъка'));
    expect(leave.length).toBe(1);
  });

  function confirmCancel(): HTMLButtonElement {
    const overlay = document.querySelector('.cdk-overlay-container')!;
    return overlay.querySelector<HTMLButtonElement>('button.destructive')!;
  }

  async function openCancel(): Promise<void> {
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent!.includes('Откажи резервацията'))!
      .click();
    await settle();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();
  }

  it('cancelling an upcoming reservation: dialog text, single DELETE, all sections reload incl. История', async () => {
    await boot({ upcoming: [res('u1')], history: [], waiting: [] });
    await openCancel();
    expect(document.querySelector('.cdk-overlay-container')!.textContent).toContain(
      'Да откажем ли резервацията за',
    );
    const btn = confirmCancel();
    btn.click();
    btn.click();
    const del = http.match((r) => r.method === 'DELETE' && r.url === '/api/reservations/u1');
    expect(del.length).toBe(1);
    del[0].flush(null, { status: 204, statusText: 'No Content' });
    await waitForRefresh();
    const hist = historyReqs();
    expect(hist.length).toBe(1);
    expect(upcomingReqs().length).toBe(1);
    expect(waitingReqs().length).toBe(1);
    hist[0].flush(paged([res('u1', { status: 'Cancelled' })]));
    await settle();
    expect(text()).toContain('Отказана');
  });

  it('a failed cancel shows a translated error and reloads the sections', async () => {
    await boot({ upcoming: [res('u1')], history: [], waiting: [] });
    await openCancel();
    confirmCancel().click();
    http
      .expectOne((r) => r.method === 'DELETE' && r.url === '/api/reservations/u1')
      .flush({ title: 'conflict' }, { status: 409, statusText: 'Conflict' });
    await settle();
    const dialogText = document.querySelector('.cdk-overlay-container')!.textContent ?? '';
    expect(dialogText).toContain('Данните са обновени.');
    expect(dialogText).not.toMatch(/Conflict|conflict/);
    expect(historyReqs().length).toBe(1);
    expect(refresh).toHaveBeenCalled();
  });

  it('accepting an offer re-requests История', async () => {
    offers.set([{ reservation: res('o', { status: 'Pending', offerExpiresAt: '2999-01-01T00:00:00Z' }), secondsLeft: 600, expired: false }]);
    await boot({ upcoming: [], history: [], waiting: [] });
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Приеми офертата'))!.click();
    http.expectOne('/api/reservations/o/accept').flush(res('o'));
    await settle();
    expect(historyReqs().length).toBe(1);
  });

  it('leaving the waitlist re-requests История', async () => {
    await boot({ upcoming: [], history: [], waiting: [entry('W1', 'Waiting')] });
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Напусни списъка'))!.click();
    await settle();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();
    const confirm = Array.from(document.querySelectorAll('.cdk-overlay-container button')).find(
      (b) => b.textContent!.trim() === 'Напусни',
    ) as HTMLButtonElement;
    confirm.click();
    http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/waitlist/W1').flush(null, { status: 204, statusText: 'No Content' });
    await waitForRefresh();
    expect(historyReqs().length).toBe(1);
  });

  for (const [name, subject] of [['offersChanged', offersChanged], ['userChanged', userChanged]] as const) {
    it('reloads upcoming, waiting and history on store.' + name + ' without calling store.refresh()', async () => {
      await boot({ upcoming: [], history: [], waiting: [] });
      refresh.calls.reset();
      subject.next();
      await settle();
      expect(upcomingReqs().length).toBe(1);
      expect(historyReqs().length).toBe(1);
      expect(waitingReqs().length).toBe(1);
      expect(refresh).not.toHaveBeenCalled();
    });
  }

  it('keeps the offer_expired message visible after the refresh removes the last offer, and clears it on the next offer action', async () => {
    offers.set([{ reservation: res('o', { status: 'Pending', offerExpiresAt: '2999-01-01T00:00:00Z' }), secondsLeft: 600, expired: false }]);
    await boot({ upcoming: [], history: [], waiting: [] });
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Приеми офертата'))!.click();
    offers.set([]);
    http
      .expectOne('/api/reservations/o/accept')
      .flush({ code: 'offer_expired' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(text()).toContain('Офертата е изтекла.');
    offers.set([{ reservation: res('p', { status: 'Pending', offerExpiresAt: '2999-01-01T00:00:00Z' }), secondsLeft: 600, expired: false }]);
    await settle();
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Приеми офертата'))!.click();
    await settle();
    expect(text()).not.toContain('Офертата е изтекла.');
    http.match(() => true);
  });
});