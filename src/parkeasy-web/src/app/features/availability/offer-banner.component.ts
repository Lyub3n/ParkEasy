import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Reservation } from '../../core/api/reservations.models';
import { OfferView } from '../../core/state/my-data.store';
import { formatCountdown } from '../../shared/countdown';
import { displayDate } from './reserve-dialog.component';

/** Coarse text for the live region: changes only at a few thresholds, never every second. */
export function liveText(offer: OfferView): string {
  if (offer.expired) {
    return 'Офертата изтече.';
  }
  if (offer.secondsLeft <= 10) {
    return 'Остават под 10 секунди.';
  }
  if (offer.secondsLeft <= 30) {
    return 'Остават под 30 секунди.';
  }
  if (offer.secondsLeft <= 60) {
    return 'Остава под минута.';
  }
  return '';
}

@Component({
  selector: 'app-offer-banner',
  imports: [MatButtonModule, MatIconModule],
  styles: `
    :host { display: block; }
    .banner {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px;
      padding: 12px 16px; margin-bottom: 12px;
      background: #fff4d6; border: 1px solid #f1d27a; border-radius: 8px;
    }
    mat-icon { color: #7a4b00; }
    .text { flex: 1 1 240px; }
    .text p { margin: 0; }
    .count { font-variant-numeric: tabular-nums; font-weight: 600; }
    .expired { color: #d32f2f; font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .error { color: #d32f2f; margin: 0 0 12px; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  `,
  template: `
    @for (o of offers(); track o.reservation.id) {
      <div class="banner" role="status" aria-live="polite">
        <mat-icon aria-hidden="true">schedule</mat-icon>
        <div class="text">
          <p>
            Предложено място {{ o.reservation.spotLabel }} в {{ o.reservation.zoneName }} за
            {{ shown(o.reservation) }}
          </p>
          @if (o.expired) {
            <p class="expired">Офертата изтече.</p>
          } @else {
            <p aria-hidden="true">Изтича след <span class="count">{{ countdown(o) }}</span></p>
          }
          <span class="sr-only">{{ live(o) }}</span>
        </div>
        <div class="actions">
          <button
            mat-flat-button
            type="button"
            [disabled]="o.expired || busy() !== null"
            (click)="accept.emit(o.reservation)"
          >
            Приеми офертата
          </button>
          <button
            mat-stroked-button
            type="button"
            [disabled]="o.expired || busy() !== null"
            (click)="decline.emit(o.reservation)"
          >
            Откажи офертата
          </button>
        </div>
      </div>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
})
export class OfferBannerComponent {
  readonly offers = input<readonly OfferView[]>([]);
  /** Id of the reservation an accept/decline is in flight for; all buttons are disabled meanwhile. */
  readonly busy = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly accept = output<Reservation>();
  readonly decline = output<Reservation>();

  protected readonly shown = (r: Reservation): string => displayDate(r.date);
  protected readonly countdown = (o: OfferView): string => formatCountdown(o.secondsLeft);
  protected readonly live = liveText;
  protected readonly count = computed(() => this.offers().length);
}
