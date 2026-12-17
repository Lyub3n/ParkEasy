import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AvailabilityApi } from '../../core/api/availability.api';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { ZoneSectionComponent } from './zone-section.component';

/** Tracer: fetches today's availability and renders zones with tiles. Filters/states follow. */
@Component({
  selector: 'app-availability',
  imports: [ZoneSectionComponent],
  template: `
    @for (zone of data()?.zones ?? []; track zone.zoneId) {
      <app-zone-section [zone]="zone" />
    }
  `,
})
export class AvailabilityComponent {
  private readonly api = inject(AvailabilityApi);
  protected readonly data = toSignal(this.api.get({ date: formatDate(todayInOffice()) }));
}
