import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { merge } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { translateError } from '../../core/api/error-messages';
import { ReservationsApi } from '../../core/api/reservations.api';
import { Reservation } from '../../core/api/reservations.models';
import { MyDataStore } from '../../core/state/my-data.store';
import {
  DeclineOfferDialogComponent,
  DeclineOfferDialogData,
} from '../availability/decline-offer-dialog.component';
import { OfferBannerComponent } from '../availability/offer-banner.component';
import { HistorySectionComponent } from './history-section.component';
import { UpcomingSectionComponent } from './upcoming-section.component';
import { WaitingSectionComponent } from './waiting-section.component';

@Component({
  selector: 'app-my-reservations',
  imports: [OfferBannerComponent, UpcomingSectionComponent, WaitingSectionComponent, HistorySectionComponent],
  styles: `
    :host { display: block; }
    h1 { font-size: 1.75rem; font-weight: 600; margin: 0 0 16px; }
    .offer-error { color: #d32f2f; margin: 0 0 12px; }
    h2 { font-size: 1.25rem; font-weight: 600; margin: 24px 0 8px; }
  `,
  template: `
    <h1>Моите резервации</h1>
    @if (offers().length > 0) {
      <section aria-labelledby="h-offers">
        <h2 id="h-offers">Оферти</h2>
        <app-offer-banner
          [offers]="offers()"
          [busy]="busyOffer()"
          [error]="offerError()"
          (accept)="acceptOffer($event)"
          (decline)="declineOffer($event)"
        />
      </section>
    } @else if (offerError()) {
      <p class="offer-error" role="alert">{{ offerError() }}</p>
    }
    <section aria-labelledby="h-upcoming">
      <h2 id="h-upcoming">Предстоящи</h2>
      <app-upcoming-section [refreshTrigger]="tick()" (changed)="refreshAll()" />
    </section>
    <section aria-labelledby="h-waiting">
      <h2 id="h-waiting">Чакам за място</h2>
      <app-waiting-section [refreshTrigger]="tick()" (changed)="refreshAll()" />
    </section>
    <section aria-labelledby="h-history">
      <h2 id="h-history">История</h2>
      <app-history-section [refreshTrigger]="tick()" />
    </section>
  `,
})
export class MyReservationsComponent {
  private readonly store = inject(MyDataStore);
  private readonly reservationsApi = inject(ReservationsApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly offers = this.store.offers;
  protected readonly busyOffer = signal<string | null>(null);
  protected readonly offerError = signal<string | null>(null);
  /** Bumped by refreshAll(); every section re-requests when it changes (D-11). */
  protected readonly tick = signal(0);

  constructor() {
    // Polling changes the offers: reload the sections only (store.refresh() here would loop).
    merge(this.store.offersChanged, this.store.userChanged)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.tick.update((n) => n + 1));
  }

  /** Offers, Upcoming, Waiting and История all reload after any action (success or failure). */
  protected refreshAll(): void {
    this.store.refresh();
    this.tick.update((n) => n + 1);
  }

  protected acceptOffer(r: Reservation): void {
    if (this.busyOffer() !== null) {
      return;
    }
    this.busyOffer.set(r.id);
    this.offerError.set(null);
    // No retry: the POST is never repeated automatically (D-05).
    this.reservationsApi.accept(r.id).subscribe({
      next: () => {
        this.busyOffer.set(null);
        this.snackBar.open('Мястото е прието.', undefined, { duration: 5000 });
        this.refreshAll();
      },
      error: (err: unknown) => {
        this.busyOffer.set(null);
        this.offerError.set(translateError(err).message);
        this.refreshAll();
      },
    });
  }

  protected declineOffer(r: Reservation): void {
    if (this.busyOffer() !== null) {
      return;
    }
    this.offerError.set(null);
    this.dialog
      .open<DeclineOfferDialogComponent, DeclineOfferDialogData, boolean>(DeclineOfferDialogComponent, {
        data: { reservationId: r.id, onFailure: () => this.refreshAll() },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Офертата е отказана.', undefined, { duration: 5000 });
          this.refreshAll();
        }
      });
  }
}
