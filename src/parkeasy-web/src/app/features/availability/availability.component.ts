import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { catchError, startWith } from 'rxjs/operators';
import { AvailabilityApi } from '../../core/api/availability.api';
import { Availability } from '../../core/api/availability.models';
import { ZonesApi } from '../../core/api/zones.api';
import { formatDate, maxDate, parseDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityFilters, hasActiveFilters, parseFilters, serializeFilters } from './availability-filters';
import { ZoneSectionComponent } from './zone-section.component';

interface ViewState {
  pending: boolean;
  data: Availability | null;
}

@Component({
  selector: 'app-availability',
  imports: [
    MatCardModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ZoneSectionComponent,
  ],
  styles: `
    :host { display: block; }
    .filters { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 16px; margin-bottom: 8px; }
    .filters mat-form-field { min-width: 200px; }
    .pending { height: 4px; margin-bottom: 16px; }
    .zones { display: flex; flex-direction: column; gap: 24px; }
    mat-chip-option.mdc-evolution-chip--selected, mat-chip-option[aria-selected='true'] {
      --mat-chip-elevated-selected-container-color: #009688;
      --mat-chip-selected-label-text-color: #fff;
    }
    @media (max-width: 600px) {
      .filters { flex-direction: column; align-items: stretch; }
      .filters mat-form-field { width: 100%; }
      mat-chip-option { min-height: 44px; }
    }
  `,
  template: `
    <mat-card class="filters">
      <mat-form-field>
        <mat-label>Дата</mat-label>
        <input
          matInput
          readonly
          [matDatepicker]="picker"
          [min]="min"
          [max]="max"
          [value]="dateValue()"
          (dateChange)="onDate($event.value)"
          (click)="picker.open()"
          (keydown.enter)="picker.open(); $event.preventDefault()"
          (keydown.space)="picker.open(); $event.preventDefault()"
          (keydown.arrowDown)="picker.open(); $event.preventDefault()"
        />
        <mat-datepicker-toggle matIconSuffix [for]="picker" />
        <mat-datepicker #picker />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Зона</mat-label>
        <mat-select [value]="filters().zoneId" (selectionChange)="update({ zoneId: $event.value }, false)">
          <mat-option [value]="null">Всички зони</mat-option>
          @for (z of zones(); track z.id) {
            <mat-option [value]="z.id">{{ z.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-chip-listbox multiple aria-label="Филтри за местата">
        <mat-chip-option [selected]="filters().ev" (selectionChange)="update({ ev: $event.selected }, true)">
          ⚡ Зарядна станция
        </mat-chip-option>
        <mat-chip-option
          [selected]="filters().accessible"
          (selectionChange)="update({ accessible: $event.selected }, true)"
        >
          ♿ Достъпно
        </mat-chip-option>
      </mat-chip-listbox>
    </mat-card>

    <div class="pending">
      @if (view().pending) {
        <mat-progress-bar mode="indeterminate" aria-label="Зареждане" />
      }
    </div>

    <div class="zones" [attr.aria-busy]="view().pending">
      @for (zone of visibleZones(); track zone.zoneId) {
        <app-zone-section [zone]="zone" />
      }
    </div>
  `,
})
export class AvailabilityComponent {
  private readonly api = inject(AvailabilityApi);
  private readonly zonesApi = inject(ZonesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly min = todayInOffice();
  protected readonly max = maxDate(this.min);

  /** Today is recomputed on every emission (D-10). */
  protected readonly filters = toSignal(
    this.route.queryParamMap.pipe(map((p) => parseFilters(p, todayInOffice()))),
    { requireSync: true },
  );
  protected readonly dateValue = computed(() => parseDate(this.filters().date));
  protected readonly zones = toSignal(this.zonesApi.list().pipe(catchError(() => of([]))), { initialValue: [] });

  protected readonly view = toSignal(
    this.route.queryParamMap.pipe(
      map((p) => parseFilters(p, todayInOffice())),
      switchMap((f) =>
        this.api.get({ date: f.date, zoneId: f.zoneId, hasEvCharger: f.ev, isAccessible: f.accessible }).pipe(
          map((data): ViewState => ({ pending: false, data })),
          startWith({ pending: true, data: null } as ViewState),
        ),
      ),
    ),
    { initialValue: { pending: true, data: null } as ViewState },
  );

  protected readonly visibleZones = computed(() => {
    const zones = this.view().data?.zones ?? [];
    // D-15: hide empty zones only while a filter is active.
    return hasActiveFilters(this.filters()) ? zones.filter((z) => z.total > 0) : zones;
  });

  protected onDate(value: Date | null): void {
    if (value) {
      this.update({ date: formatDate(value) }, false);
    }
  }

  protected update(patch: Partial<AvailabilityFilters>, replaceUrl: boolean): void {
    const next = { ...this.filters(), ...patch };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeFilters(next, todayInOffice()),
      replaceUrl,
    });
  }
}
