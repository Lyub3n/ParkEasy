import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { DashboardApi } from '../../core/api/dashboard.api';
import { DashboardSummary } from '../../core/api/dashboard.models';
import { todayInOffice } from '../../shared/office-date';
import { INITIAL_SECTION, SectionState, sectionState } from '../my-reservations/section-state';
import { cancellationRate } from './dashboard-calc';
import { PERIODS, PeriodKey, resolvePeriod } from './dashboard-period';

@Component({
  selector: 'app-admin-dashboard',
  imports: [MatButtonModule, MatChipsModule, MatProgressSpinnerModule],
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin: 16px 0; }
    .kpi { border: 1px solid #e0e0e0; border-radius: 8px; padding: 16px; background: #fff; }
    .kpi-label { font-size: 14px; color: #555; }
    .kpi-value { font-size: 24px; font-weight: 600; }
    .state { padding: 16px 0; }
  `,
  template: `
    <h1>Дашборд</h1>
    <mat-chip-listbox aria-label="Период" [value]="range().key" (change)="selectPeriod($event.value)">
      @for (p of periods; track p.key) {
        <mat-chip-option [value]="p.key" color="primary">{{ p.label }}</mat-chip-option>
      }
    </mat-chip-listbox>

    <section aria-label="Показатели">
      @if (summaryState().error) {
        <div class="state">
          <p role="alert">{{ summaryState().error }}</p>
          <button mat-button type="button" (click)="reloadSummary()">Опитай пак</button>
        </div>
      } @else if (summaryState().pending && !summaryState().data) {
        <div class="state"><mat-spinner diameter="28" /></div>
      } @else {
        <div class="kpis">
          <div class="kpi">
            <div class="kpi-label">Заетост днес</div>
            <div class="kpi-value" data-kpi="occupancy">{{ occupancyToday() }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Резервации</div>
            <div class="kpi-value" data-kpi="reservations">{{ summaryState().data?.totalReservations }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Чакащи сега</div>
            <div class="kpi-value" data-kpi="waiting">{{ summaryState().data?.waitingNow }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Откази</div>
            <div class="kpi-value" data-kpi="cancellations">{{ cancellationText() }}</div>
          </div>
        </div>
      }
    </section>
  `,
})
export class AdminDashboardComponent {
  private readonly api = inject(DashboardApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly periods = PERIODS;
  private readonly summaryTick = signal(0);

  private readonly paramPeriod = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('period'))), {
    initialValue: null as string | null,
  });
  protected readonly range = computed(() => resolvePeriod(this.paramPeriod(), todayInOffice()));

  private readonly summaryKey = computed(() => ({ r: this.range(), tick: this.summaryTick() }));
  protected readonly summaryState = toSignal(
    sectionState<DashboardSummary>(toObservable(this.summaryKey), () =>
      this.api.summary(this.summaryKey().r.from, this.summaryKey().r.to),
    ),
    { initialValue: INITIAL_SECTION as SectionState<DashboardSummary> },
  );

  /** Filled from occupancy rows in the next task; "-" until then (D-14). */
  protected readonly occupancyToday = computed(() => '-');

  protected readonly cancellationText = computed(() => {
    const s = this.summaryState().data;
    const rate = s ? cancellationRate(s.cancellations, s.totalReservations) : null;
    return rate === null ? '-' : `${Math.round(rate * 100)}%`;
  });

  protected selectPeriod(value: PeriodKey | null): void {
    if (value) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { period: value }, queryParamsHandling: 'merge' });
    }
  }

  protected reloadSummary(): void {
    this.summaryTick.update((n) => n + 1);
  }
}
