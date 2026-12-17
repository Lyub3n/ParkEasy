import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Reservation } from '../api/reservations.models';
import { WaitlistEntry } from '../api/waitlist.models';
import { AuthService } from '../auth/auth.service';
import { MyDataStore } from './my-data.store';

describe('MyDataStore', () => {
  const START = new Date(Date.UTC(2026, 11, 17, 10, 0, 0));
  const user = signal<{ id: string } | null>(null);
  let http: HttpTestingController;
  let store: MyDataStore;

  const iso = (offsetSeconds: number): string => new Date(START.getTime() + offsetSeconds * 1000).toISOString();
  const offer = (id: string, offsetSeconds: number): Reservation => ({
    id,
    spotId: 's-' + id,
    spotLabel: id,
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: '2026-12-17',
    status: 'Pending',
    source: 'Waitlist',
    offerExpiresAt: iso(offsetSeconds),
  });
  const entry = (id: string): WaitlistEntry => ({
    id,
    zoneId: 'z1',
    zoneName: 'Зона А',
    date: '2026-12-17',
    requireEvCharger: false,
    requireAccessible: false,
    status: 'Waiting',
    offeredReservationId: null,
    offerExpiresAt: null,
    createdAt: iso(-3600),
  });
  const page = (items: Reservation[]) => ({ items, page: 1, pageSize: 50, total: items.length });

  const waitlistReqs = (): TestRequest[] => http.match('/api/waitlist/mine');
  const offerReqs = (): TestRequest[] => http.match((r) => r.url === '/api/reservations/mine');

  /** Answers every pending load request. */
  function answer(entries: WaitlistEntry[], offers: Reservation[]): void {
    waitlistReqs().forEach((r) => r.flush(entries));
    offerReqs().forEach((r) => r.flush(page(offers)));
  }

  function signIn(id: string | null): void {
    user.set(id ? { id } : null);
    TestBed.tick();
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(START);
    user.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user, isAuthenticated: () => user() !== null } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(MyDataStore);
    TestBed.tick();
  });

  afterEach(() => {
    signIn(null);
    jasmine.clock().uninstall();
  });

  it('makes no requests and does not poll while signed out', () => {
    store.refresh();
    jasmine.clock().tick(90_000);
    expect(waitlistReqs().length).toBe(0);
    expect(offerReqs().length).toBe(0);
  });

  it('loads on sign-in and polls every 30 s while the tab is visible', () => {
    signIn('A');
    expect(waitlistReqs().length).toBe(1);
    expect(offerReqs().length).toBe(1);
    jasmine.clock().tick(30_000);
    expect(waitlistReqs().length).toBe(1);
    expect(offerReqs().length).toBe(1);
  });

  it('skips the tick while the tab is hidden and refreshes on becoming visible', () => {
    signIn('A');
    answer([], []);
    const visibility = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
    jasmine.clock().tick(60_000);
    expect(waitlistReqs().length).toBe(0);
    visibility.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(waitlistReqs().length).toBe(1);
    expect(offerReqs().length).toBe(1);
  });

  it('logout clears every signal and stops polling', () => {
    signIn('A');
    answer([entry('w1')], [offer('o1', 600)]);
    expect(store.waitlist().length).toBe(1);
    expect(store.offers().length).toBe(1);
    signIn(null);
    expect(store.waitlist()).toEqual([]);
    expect(store.offers()).toEqual([]);
    expect(store.upcoming()).toEqual([]);
    jasmine.clock().tick(120_000);
    expect(waitlistReqs().length).toBe(0);
    expect(offerReqs().length).toBe(0);
  });

  it('a user id change (A to B, still authenticated) clears A and ignores a late answer for A', () => {
    signIn('A');
    answer([entry('wA')], [offer('oA', 600)]);
    jasmine.clock().tick(30_000);
    const lateForA = http.match(() => true); // A's poll is still in flight
    expect(lateForA.length).toBe(2);

    signIn('B');
    expect(store.waitlist()).toEqual([]);
    expect(store.offers()).toEqual([]);

    lateForA.forEach((r) => r.flush(r.request.url === '/api/waitlist/mine' ? [entry('wA')] : page([offer('oA', 600)])));
    expect(store.waitlist()).toEqual([]);
    expect(store.offers()).toEqual([]);

    answer([entry('wB')], [offer('oB', 600)]);
    expect(store.waitlist().map((e) => e.id)).toEqual(['wB']);
    expect(store.offers().map((o) => o.reservation.id)).toEqual(['oB']);
  });

  it('emits userChanged when the person changes', () => {
    signIn('A');
    answer([], []);
    let count = 0;
    store.userChanged.subscribe(() => count++);
    signIn('B');
    expect(count).toBe(1);
  });

  it('keeps an expired offer visible, reloads once per offer id and drops it when the server stops listing it', () => {
    signIn('A');
    answer([], [offer('o1', 3)]);
    expect(store.offers()[0].expired).toBeFalse();

    jasmine.clock().tick(2000);
    expect(waitlistReqs().length).toBe(0);
    expect(store.offers()[0].secondsLeft).toBe(1);

    jasmine.clock().tick(1000);
    expect(store.offers()[0].expired).toBeTrue();
    expect(offerReqs().length).toBe(1); // exactly one reload at expiry
    waitlistReqs();
    // the server still says Pending: the offer stays, flagged expired, and no further reload happens
    answer([], [offer('o1', 3)]);
    expect(store.offers().length).toBe(1);
    expect(store.offers()[0].expired).toBeTrue();
    jasmine.clock().tick(5000);
    expect(offerReqs().length).toBe(0);

    let changed = 0;
    store.offersChanged.subscribe(() => changed++);
    jasmine.clock().tick(25_000); // regular poll at 30 s
    answer([], []);
    expect(store.offers()).toEqual([]);
    expect(changed).toBe(1);
  });

  it('emits offersChanged for a new offer but not for the first load', () => {
    signIn('A');
    let changed = 0;
    store.offersChanged.subscribe(() => changed++);
    answer([], []);
    expect(changed).toBe(0);
    jasmine.clock().tick(30_000);
    answer([], [offer('o2', 600)]);
    expect(changed).toBe(1);
    expect(store.offers().map((o) => o.reservation.id)).toEqual(['o2']);
  });

  it('lists offers soonest first and ignores a Pending reservation that is already expired when first seen', () => {
    signIn('A');
    answer([], [offer('late', 900), offer('soon', 60), offer('gone', -10)]);
    expect(store.offers().map((o) => o.reservation.id)).toEqual(['soon', 'late']);
  });
});
