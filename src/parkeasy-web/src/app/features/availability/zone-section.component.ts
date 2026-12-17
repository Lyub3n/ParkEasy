import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { SpotAvailability, ZoneAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';
import { actionsFor } from './spot-actions';
import { SpotTileComponent } from './spot-tile.component';

@Component({
  selector: 'app-zone-section',
  imports: [MatButtonModule, MatCardModule, MatProgressBarModule, SpotTileComponent],
  styles: `
    :host { display: block; }
    mat-card { padding: 16px; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
    h2 { margin: 0; font-size: 1.25rem; font-weight: 600; line-height: 1.2; }
    .occupancy { flex: 1 1 160px; min-width: 120px; --mat-progress-bar-active-indicator-color: #009688; }
    .count, .none { font-size: 0.875rem; color: #667085; }
    .muted { margin: 0; font-size: 0.875rem; color: #667085; }
    .full { font-size: 0.875rem; padding: 2px 8px; border-radius: 12px; background: #eceef4; color: #1d2433; }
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
  /** The user's reservations for the selected date (D-03). */
  readonly mine = input<readonly Reservation[]>([]);
  protected readonly actionsFor = actionsFor;
  protected readonly occupancy = computed(() => {
    const z = this.zone();
    return z.total > 0 ? ((z.total - z.free) / z.total) * 100 : 0;
  });
}
