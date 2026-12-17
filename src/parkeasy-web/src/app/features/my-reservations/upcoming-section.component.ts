import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ReservationsApi } from '../../core/api/reservations.api';
import { Reservation } from '../../core/api/reservations.models';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { CancelDialogComponent, CancelDialogData, } from '../availability/cancel-dialog.component';
import { displayDate } from '../availability/reserve-dialog.component';
import { INITIAL_SECTION, SectionState, sectionState } from './section-state';

/** Confirmed reservations from `today` (yyyy-MM-dd) onward, nearest first. */
export function selectUpcoming(items: readonly Reservation[], today: string): Reservation[] {
  return items
    .filter((r) => r.status === 'Confirmed' && r.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.spotLabel.localeCompare(b.spotLabel));
}

@Component({
  selector: 'app-upcoming-section',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatProgressBarModule, RouterLink],
  styles: `
    :host { display: block; }
    .bar { height: 4px; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    mat-card { padding: 12px 16px; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
    .info { flex: 1 1 200px; min-width: 0; }
    .info strong, .info span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .state { text-align: center; padding: 16px; }
    .state.error { color: #d32f2f; }
  `,
  template: `
    <div class="bar">
      @if (state().pending) {
        <mat-progress-bar mode="indeterminate" aria-label="Зареждане на предстоящите резервации" />
      }
    </div>
    @if (state().error) {
      <div class="state error" role="alert">
        <p>{{ state().error }}</p>
        <button mat-flat-button type="button" (click)="retry()">Опитай пак</button>
      </div>
    } @else if (state().data; as items) {
      @if (items.length === 0) {
        <div class="state">
          <p><strong>Нямате предстоящи резервации</strong></p>
          <p>Изберете свободно място от Наличност.</p>
          <a mat-stroked-button routerLink="/availability">Към наличността</a>
        </div>
      } @else {
        <div class="list">
          @for (r of items; track r.id) {
            <mat-card>
              <div class="row">
                <mat-icon aria-hidden="true">event_available</mat-icon>
                <div class="info">
                  <strong>{{ shown(r.date) }}</strong>
                  <span [attr.title]="r.zoneName">Място {{ r.spotLabel }} · {{ r.zoneName }}</span>
                </div>
                <button mat-stroked-button type="button" [disabled]="busy()" (click)="cancel(r)">
                  Откажи резервацията
                </button>
              </div>
            </mat-card>
          }
        </div>
      }
    }
  `,
})
export class UpcomingSectionComponent {
  private readonly api = inject(ReservationsApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly refreshTrigger = input(0);
  /** Emitted after every cancel attempt (success or failure) so the parent reloads all sections (D-05, D-11). */
  readonly changed = output<void>();

  private readonly retryTick = signal(0);
  protected readonly busy = signal(false);
  protected readonly shown = displayDate;

  private readonly trigger = computed(() => ({ r: this.refreshTrigger(), t: this.retryTick() }));

  protected readonly state = toSignal(
    sectionState<Reservation[]>(toObservable(this.trigger), () => {
      const today = formatDate(todayInOffice());
      // mine is ordered newest-first; fetch the whole set and sort ascending here.
      return this.api
        .mine({ status: 'Confirmed', from: today, pageSize: 100 })
        .pipe(map((page) => selectUpcoming(page.items, today)));
    }),
    { initialValue: INITIAL_SECTION as SectionState<Reservation[]> },
  );

  protected retry(): void {
    this.retryTick.update((n) => n + 1);
  }

  protected cancel(r: Reservation): void {
    this.dialog
      .open<CancelDialogComponent, CancelDialogData, boolean>(CancelDialogComponent, {
        data: { reservationId: r.id, spotLabel: r.spotLabel, date: r.date, onFailure: () => this.changed.emit() },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Резервацията е отказана.', undefined, { duration: 5000 });
          this.changed.emit();
        }
      });
  }
}
