import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { translateError } from '../../core/api/error-messages';
import { ReservationsApi } from '../../core/api/reservations.api';
import { displayDate } from './reserve-dialog.component';

export interface CancelDialogData {
  reservationId: string;
  spotLabel: string;
  /** yyyy-MM-dd */
  date: string;
  /** Called after a failed attempt so the screen reloads stale data (D-05). */
  onFailure: () => void;
}

@Component({
  selector: 'app-cancel-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    .error { color: #d32f2f; margin: 16px 0 0; }
    .destructive { --mat-button-filled-container-color: #d32f2f; --mat-button-filled-label-text-color: #fff; }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>Отказване на резервация</h2>
    <mat-dialog-content>
      <p>Да откажем ли резервацията за {{ shownDate }}, място {{ data.spotLabel }}?</p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }} <br />Данните са обновени.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close(false)">Назад</button>
      <button mat-flat-button class="destructive" type="button" [disabled]="pending()" (click)="cancel()">
        @if (pending()) {
          <mat-spinner diameter="18" />
        }
        Откажи резервацията
      </button>
    </mat-dialog-actions>
  `,
})
export class CancelDialogComponent {
  protected readonly data = inject<CancelDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<CancelDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(ReservationsApi);

  protected readonly shownDate = displayDate(this.data.date);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected cancel(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    this.api.cancel(this.data.reservationId).subscribe({
      next: () => this.ref.close(true),
      error: (err: unknown) => {
        this.pending.set(false);
        this.error.set(translateError(err).message);
        this.data.onFailure();
      },
    });
  }
}
