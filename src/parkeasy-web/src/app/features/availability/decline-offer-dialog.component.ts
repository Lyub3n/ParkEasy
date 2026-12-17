import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { translateError } from '../../core/api/error-messages';
import { ReservationsApi } from '../../core/api/reservations.api';

export interface DeclineOfferDialogData {
  reservationId: string;
  /** Called after a failed attempt so the screen reloads stale data (D-05). */
  onFailure: () => void;
}

@Component({
  selector: 'app-decline-offer-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    .error { color: #d32f2f; margin: 16px 0 0; }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>Отказване на оферта</h2>
    <mat-dialog-content>
      <p>Ако откажете, излизате от опашката за това място. Сигурни ли сте?</p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }} <br />Данните са обновени.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close(false)">Назад</button>
      <button mat-flat-button type="button" [disabled]="pending()" (click)="decline()">
        @if (pending()) {
          <mat-spinner diameter="18" />
        }
        Откажи офертата
      </button>
    </mat-dialog-actions>
  `,
})
export class DeclineOfferDialogComponent {
  protected readonly data = inject<DeclineOfferDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<DeclineOfferDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(ReservationsApi);

  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected decline(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    this.api.decline(this.data.reservationId).subscribe({
      next: () => this.ref.close(true),
      error: (err: unknown) => {
        this.pending.set(false);
        this.error.set(translateError(err).message);
        this.data.onFailure();
      },
    });
  }
}
