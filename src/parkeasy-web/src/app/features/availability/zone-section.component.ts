import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { SpotAvailability, ZoneAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { OfferView } from '../../core/state/my-data.store';
import { MatIconModule } from '@angular/material/icon';
import { actionsFor } from './spot-actions';
import { SpotTileComponent } from './spot-tile.component';

@Component({
  selector: 'app-zone-section',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatProgressBarModule, SpotTileComponent],
  styles: `
    :host { display: block; }
    mat-card { padding: 16px; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
    h2 { margin: 0; font-size: 1.25rem; font-weight: 600; line-height: 1.2; }
    .occupancy { flex: 1 1 160px; min-width: 120px; --mat-progress-bar-active-indicator-color: #009688; }
    .count, .none { font-size: 0.875rem; color: #667085; }
    .muted { margin: 0; font-size: 0.875rem; color: #667085; }
    .full { font-size: 0.875rem; padding: 2px 8px; border-radius: 12px; background: #eceef4; color: #1d2433; }
    .chip-wait { display: inline-flex; align-items: center; gap: 4px; font-size: 0.875rem; padding: 2px 8px; border-radius: 12px; background: #e0f2f1; color: #00695c; }
    .chip-wait.offer { background: #fde7a8; color: #7a4b00; }
    .chip-wait mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
  `,
  template: `
    <mat-card>
      <section [attr.aria-labelledby]="'zone-' + zone().zoneId">
        <header>
          <h2 [id]="'zone-' + zone().zoneId">{{ zone().zoneName }}</h2>
          @if (zone().total > 0) {
            <mat-progress-bar class="occupancy" mode="determinate" [value]="occupancy()" aria-hidden="true" />
            <span class="count">{{ zone().free }}/{{ zone().total }} свободни</span>
            @if (zone().free === 0) {
              <span class="full">Пълна</span>
            }
          } @else {
            <span class="none">Няма места</span>
          }
          @if (entry(); as e) {
            @if (e.status === 'Offered') {
              <span class="chip-wait offer">
                <mat-icon aria-hidden="true">schedule</mat-icon>Имате оферта
              </span>
            } @else {
              <span class="chip-wait">
                <mat-icon aria-hidden="true">hourglass_empty</mat-icon>Чакате
              </span>
              <span class="count">Чакате от {{ since(e.createdAt) }}</span>
              <button mat-button type="button" (click)="leave.emit(e)">Напусни</button>
            }
          } @else if (zone().canWaitlist) {
            <button mat-stroked-button type="button" (click)="join.emit(zone())">Запиши ме</button>
          }
        </header>
        <div class="grid" role="list">
          @for (spot of zone().spots; track spot.id) {
            <app-spot-tile [spot]="spot">
              @for (action of actionsFor(spot, mine()); track action) {
                @switch (action) {
                  @case ('reserve') {
                    <button mat-flat-button type="button" (click)="reserve.emit({ spot, zone: zone() })">Резервирай</button>
                  }
                  @case ('alreadyReserved') {
                    <p class="muted">Вече имате резервация за тази дата</p>
                  }
                  @case ('acceptOffer') {
                    <button mat-flat-button type="button" [disabled]="offerDisabled(spot)" (click)="acceptOffer.emit({ spot, zone: zone() })">
                      Приеми офертата
                    </button>
                  }
                  @case ('declineOffer') {
                    <button mat-stroked-button type="button" [disabled]="offerDisabled(spot)" (click)="declineOffer.emit({ spot, zone: zone() })">
                      Откажи офертата
                    </button>
                  }
                  @case ('cancel') {
                    <button mat-stroked-button type="button" (click)="cancel.emit({ spot, zone: zone() })">
                      Откажи резервацията
                    </button>
                  }
                }
              }
            </app-spot-tile>
          }
        </div>
      </section>
    </mat-card>
  `,
})
export class ZoneSectionComponent {
  readonly zone = input.required<ZoneAvailability>();
  readonly reserve = output<{ spot: SpotAvailability; zone: ZoneAvailability }>();
  readonly cancel = output<{ spot: SpotAvailability; zone: ZoneAvailability }>();
  readonly join = output<ZoneAvailability>();
  readonly acceptOffer = output<{ spot: SpotAvailability; zone: ZoneAvailability }>();
  readonly declineOffer = output<{ spot: SpotAvailability; zone: ZoneAvailability }>();
  /** The user's own offers (with expiry state) and the id of an in-flight accept/decline. */
  readonly offers = input<readonly OfferView[]>([]);
  readonly busy = input<string | null>(null);
  protected offerDisabled(spot: SpotAvailability): boolean {
    const offer = this.offers().find((o) => o.reservation.spotId === spot.id);
    return this.busy() !== null || (offer?.expired ?? false);
  }
  readonly leave = output<WaitlistEntry>();
  /** The user's Waiting/Offered waitlist entries for the selected date (D-06). */
  readonly waitlist = input<readonly WaitlistEntry[]>([]);
  protected readonly entry = computed(
    () =>
      this.waitlist().find((e) => e.zoneId === this.zone().zoneId && (e.status === 'Waiting' || e.status === 'Offered')) ??
      null,
  );
  /** dd.MM.yyyy in Europe/Sofia; never a queue position (D-09). */
  protected since(createdAt: string): string {
    const iso = /(Z|[+-]\d{2}:?\d{2})$/.test(createdAt) ? createdAt : createdAt + 'Z';
    return new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', year: 'numeric' })
      .format(new Date(iso))
      .replace(/\s?г\.$/, '');
  }
  /** The user's reservations for the selected date (D-03). */
  readonly mine = input<readonly Reservation[]>([]);
  protected readonly actionsFor = actionsFor;
  protected readonly occupancy = computed(() => {
    const z = this.zone();
    return z.total > 0 ? ((z.total - z.free) / z.total) * 100 : 0;
  });
}
