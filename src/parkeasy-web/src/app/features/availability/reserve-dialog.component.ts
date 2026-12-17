import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { translateError } from '../../core/api/error-messages';
import { ReservationsApi } from '../../core/api/reservations.api';

export interface ReserveDialogData {
  spotId: string;
  spotLabel: string;
  zoneName: string;
  /** yyyy-MM-dd */
  date: string;
  /** Called after a failed attempt so the screen reloads stale data (D-05). */
  onFailure: () => void;
}

/** dd.MM.yyyy from a yyyy-MM-dd string (no Date parsing, no timezone drift). */
export function displayDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** Backend codes for which repeating the same reservation can never succeed. */
const PERMANENT_ERRORS = new Set([
  'spot_taken',
  'user_already_reserved',
  'spot_inactive',
  'date_out_of_range',
  'no_matching_spots',
  'not_found',
]);

@Component({
  selector: 'app-reserve-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 0; }
    dt { color: #667085; }
    dd { margin: 0; font-weight: 600; }
    .error { color: #d32f2f; margin: 16px 0 0; }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>Резервиране на място</h2>
    <mat-dialog-content>
      <dl>
        <dt>Място</dt><dd>{{ data.spotLabel }}</dd>
        <dt>Зона</dt><dd>{{ data.zoneName }}</dd>
        <dt>Дата</dt><dd>{{ shownDate }}</dd>
      </dl>
      @if (error()) {
        <p class="error" role="alert">{{ error() }} <br />Данните са обновени.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close(false)">Назад</button>
      @if (canRetry()) {
        <button mat-flat-button type="button" [disabled]="pending()" (click)="reserve()">
          @if (pending()) {
            <mat-spinner diameter="18" />
          }
          Резервирай
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class ReserveDialogComponent {
  protected readonly data = inject<ReserveDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ReserveDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(ReservationsApi);

  protected readonly shownDate = displayDate(this.data.date);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  /** False after a failure that retrying cannot fix: only Назад stays visible. */
  protected readonly canRetry = signal(true);

  protected reserve(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    // No retry operator: the POST is never repeated automatically (D-05).
    this.api.create(this.data.spotId, this.data.date).subscribe({
      next: () => this.ref.close(true),
      error: (err: unknown) => {
        const { message, code } = translateError(err);
        this.pending.set(false);
        this.error.set(message);
        this.canRetry.set(!(code && PERMANENT_ERRORS.has(code)));
        this.data.onFailure();
      },
    });
  }
}
