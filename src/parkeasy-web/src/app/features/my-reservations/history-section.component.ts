import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { catchError, map, of, scan, startWith, switchMap } from 'rxjs';
import { translateError } from '../../core/api/error-messages';
import { ReservationsApi } from '../../core/api/reservations.api';
import { PagedResult, Reservation } from '../../core/api/reservations.models';
import { reservationStatusLabel } from '../../shared/status-labels';
import { displayDate } from '../availability/reserve-dialog.component';

export const HISTORY_PAGE_SIZE = 10;

interface HistoryState {
  pending: boolean;
  data: PagedResult<Reservation> | null;
  error: string | null;
}

@Component({
  selector: 'app-history-section',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatPaginatorModule, MatProgressBarModule, MatTableModule],
  styles: `
    :host { display: block; }
    mat-card { opacity: 0.75; padding: 8px 0; }
    .bar { height: 4px; }
    table { width: 100%; background: transparent; }
    .cell-ellipsis { max-width: 24ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .status { display: inline-flex; align-items: center; gap: 4px; }
    .status mat-icon { font-size: 18px; height: 18px; width: 18px; }
    .state { text-align: center; padding: 24px 16px; }
    .state.error { color: #d32f2f; }
    .wrap { overflow-x: auto; }
  `,
  template: `
    <mat-card>
      <div class="bar">
        @if (state().pending) {
          <mat-progress-bar mode="indeterminate" aria-label="Зареждане на историята" />
        }
      </div>
      @if (state().error) {
        <div class="state error" role="alert">
          <p>{{ state().error }}</p>
          <button mat-flat-button type="button" (click)="retry()">Опитай пак</button>
        </div>
      } @else if (state().data; as data) {
        @if (data.total === 0) {
          <p class="state">Все още няма история.</p>
        } @else {
          <div class="wrap">
            <table mat-table [dataSource]="data.items" aria-label="История на резервациите">
              <ng-container matColumnDef="date">
                <th mat-header-cell *matHeaderCellDef>Дата</th>
                <td mat-cell *matCellDef="let r">{{ shown(r.date) }}</td>
              </ng-container>
              <ng-container matColumnDef="spot">
                <th mat-header-cell *matHeaderCellDef>Място</th>
                <td mat-cell *matCellDef="let r">{{ r.spotLabel }}</td>
              </ng-container>
              <ng-container matColumnDef="zone">
                <th mat-header-cell *matHeaderCellDef>Зона</th>
                <td mat-cell *matCellDef="let r">
                  <div class="cell-ellipsis" [attr.title]="r.zoneName">{{ r.zoneName }}</div>
                </td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Статус</th>
                <td mat-cell *matCellDef="let r">
                  <span class="status">
                    <mat-icon aria-hidden="true">{{ label(r.status).icon }}</mat-icon>
                    {{ label(r.status).text }}
                  </span>
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let row; columns: columns"></tr>
            </table>
          </div>
          <mat-paginator
            [length]="data.total"
            [pageSize]="pageSize"
            [pageIndex]="pageIndex()"
            [hidePageSize]="true"
            (page)="onPage($event)"
            aria-label="Страници на историята"
          />
        }
      }
    </mat-card>
  `,
})
export class HistorySectionComponent {
  private readonly api = inject(ReservationsApi);

  /** The parent bumps this number to re-request the current page (D-11). */
  readonly refreshTrigger = input(0);

  protected readonly columns = ['date', 'spot', 'zone', 'status'];
  protected readonly pageSize = HISTORY_PAGE_SIZE;
  protected readonly pageIndex = signal(0);
  private readonly retryTick = signal(0);

  protected readonly shown = displayDate;
  protected readonly label = reservationStatusLabel;

  private readonly request = computed(() => ({
    page: this.pageIndex(),
    retry: this.retryTick(),
    refresh: this.refreshTrigger(),
  }));

  /**
   * Errors are caught inside the inner pipe so retry and paging keep working (D-12).
   * The previous rows stay visible while a refresh is in flight.
   */
  protected readonly state = toSignal(
    toObservable(this.request).pipe(
      switchMap(({ page }) =>
        this.api.mine({ view: 'history', page: page + 1, pageSize: HISTORY_PAGE_SIZE }).pipe(
          map((data): Partial<HistoryState> => ({ pending: false, data, error: null })),
          catchError((err: unknown) =>
            of<Partial<HistoryState>>({ pending: false, data: null, error: translateError(err).message }),
          ),
          startWith<Partial<HistoryState>>({ pending: true, error: null }),
        ),
      ),
      scan((acc: HistoryState, patch: Partial<HistoryState>): HistoryState => ({ ...acc, ...patch }), {
        pending: true,
        data: null,
        error: null,
      }),
    ),
    { initialValue: { pending: true, data: null, error: null } as HistoryState },
  );

  protected onPage(e: PageEvent): void {
    this.pageIndex.set(e.pageIndex);
  }

  protected retry(): void {
    this.retryTick.update((n) => n + 1);
  }
}
