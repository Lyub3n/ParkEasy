import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subject, Subscription, interval } from 'rxjs';
import { translateError } from '../api/error-messages';
import { ReservationsApi } from '../api/reservations.api';
import { Reservation } from '../api/reservations.models';
import { WaitlistApi } from '../api/waitlist.api';
import { WaitlistEntry } from '../api/waitlist.models';
import { AuthService } from '../auth/auth.service';
import { remainingSeconds, utcMs } from '../../shared/countdown';

export const POLL_INTERVAL_MS = 30_000;

export interface OfferView {
  reservation: Reservation;
  secondsLeft: number;
  expired: boolean;
}

/**
 * Shared "my data": waitlist entries, offers and (later) upcoming reservations.
 * Everything here belongs to ONE signed-in person (D-10): on logout or any change of
 * the user id every signal is reset, polling restarts for the new user, and a response
 * that was requested for a previous user is dropped (generation counter).
 */
@Injectable({ providedIn: 'root' })
export class MyDataStore {
  private readonly auth = inject(AuthService);
  private readonly waitlistApi = inject(WaitlistApi);
  private readonly reservationsApi = inject(ReservationsApi);

  readonly waitlist = signal<WaitlistEntry[]>([]);
  /** Upcoming reservations; filled by the my-reservations screen, cleared with everything else (D-10). */
  readonly upcoming = signal<Reservation[]>([]);
  readonly error = signal<string | null>(null);

  private readonly rawOffers = signal<Reservation[]>([]);
  private readonly now = signal(Date.now());

  /** Pending offers, soonest expiry first. Expired ones stay (flagged) until the next server answer drops them. */
  readonly offers = computed<OfferView[]>(() => {
    const nowMs = this.now();
    return this.rawOffers()
      .map((reservation) => {
        const secondsLeft = remainingSeconds(reservation.offerExpiresAt ?? '', nowMs);
        return { reservation, secondsLeft, expired: secondsLeft === 0 };
      })
      .sort((a, b) => utcMs(a.reservation.offerExpiresAt ?? '') - utcMs(b.reservation.offerExpiresAt ?? ''));
  });

  /** Emitted when a load finds a new or a vanished offer id (D-07). */
  readonly offersChanged = new Subject<void>();
  /** Emitted when the signed-in person changes (including logout), after the data was cleared (D-10). */
  readonly userChanged = new Subject<void>();

  private generation = 0;
  private currentUserId: string | null | undefined = undefined;
  private loadedOnce = false;
  private readonly expiryRefreshed = new Set<string>();
  private pollSub: Subscription | null = null;
  private tickHandle: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const id = this.auth.isAuthenticated() ? (this.auth.user()?.id ?? null) : null;
      untracked(() => this.onUserChanged(id));
    });
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') {
        this.refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      this.stopPolling();
      this.stopTicker();
    });
  }

  /** Reloads waitlist entries and offers. Does nothing without a signed-in user. */
  refresh(): void {
    if (!this.auth.isAuthenticated() || this.currentUserId == null) {
      return;
    }
    const gen = this.generation;
    this.waitlistApi.mine().subscribe({
      next: (entries) => {
        if (gen === this.generation) {
          this.waitlist.set(entries);
          this.error.set(null);
        }
      },
      error: (err: unknown) => {
        if (gen === this.generation) {
          this.error.set(translateError(err).message);
        }
      },
    });
    this.reservationsApi.mine({ status: 'Pending', pageSize: 50 }).subscribe({
      next: (page) => {
        if (gen === this.generation) {
          this.applyOffers(page.items);
        }
      },
      error: (err: unknown) => {
        if (gen === this.generation) {
          this.error.set(translateError(err).message);
        }
      },
    });
  }

  private applyOffers(items: Reservation[]): void {
    const nowMs = Date.now();
    const prevIds = new Set(this.rawOffers().map((r) => r.id));
    // An offer already on screen survives (flagged expired) while the server still lists it.
    const next = items.filter(
      (r) => r.status === 'Pending' && r.offerExpiresAt && (prevIds.has(r.id) || utcMs(r.offerExpiresAt) > nowMs),
    );
    const nextIds = new Set(next.map((r) => r.id));
    const changed = prevIds.size !== nextIds.size || [...nextIds].some((id) => !prevIds.has(id));
    for (const id of [...this.expiryRefreshed]) {
      if (!nextIds.has(id)) {
        this.expiryRefreshed.delete(id);
      }
    }
    this.now.set(nowMs);
    this.rawOffers.set(next);
    this.syncTicker();
    if (changed && this.loadedOnce) {
      this.offersChanged.next();
    }
    this.loadedOnce = true;
  }

  private onUserChanged(id: string | null): void {
    if (id === this.currentUserId) {
      return;
    }
    const hadUser = this.currentUserId !== undefined;
    this.generation++;
    this.currentUserId = id;
    this.stopPolling();
    this.stopTicker();
    this.waitlist.set([]);
    this.upcoming.set([]);
    this.rawOffers.set([]);
    this.error.set(null);
    this.expiryRefreshed.clear();
    this.loadedOnce = false;
    if (id !== null) {
      this.pollSub = interval(POLL_INTERVAL_MS).subscribe(() => {
        if (document.visibilityState === 'visible') {
          this.refresh();
        }
      });
      this.refresh();
    }
    if (hadUser) {
      this.userChanged.next();
    }
  }

  private syncTicker(): void {
    if (this.rawOffers().length === 0) {
      this.stopTicker();
      return;
    }
    if (this.tickHandle === null) {
      this.tickHandle = setInterval(() => this.tick(), 1000);
    }
  }

  private tick(): void {
    const nowMs = Date.now();
    this.now.set(nowMs);
    // One reload per expired offer id, even if the server still lists it as Pending (D-08).
    const fresh = this.rawOffers().filter(
      (r) => r.offerExpiresAt && utcMs(r.offerExpiresAt) <= nowMs && !this.expiryRefreshed.has(r.id),
    );
    if (fresh.length > 0) {
      fresh.forEach((r) => this.expiryRefreshed.add(r.id));
      this.refresh();
    }
  }

  private stopPolling(): void {
    this.pollSub?.unsubscribe();
    this.pollSub = null;
  }

  private stopTicker(): void {
    if (this.tickHandle !== null) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }
}
