import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { translateError } from '../../core/api/error-messages';
import { WaitlistApi } from '../../core/api/waitlist.api';
import { displayDate } from './reserve-dialog.component';

export interface LeaveWaitlistDialogData {
  entryId: string;
  zoneName: string;
  /** yyyy-MM-dd */
  date: string;
  onFailure: () => void;
}

@Component({
  selector: 'app-leave-waitlist-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    .error { color: #d32f2f; margin: 16px 0 0; }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>Напускане на списъка</h2>
    <mat-dialog-content>
      <p>Ще излезете от списъка на чакащите за {{ data.zoneName }}, {{ shownDate }}.</p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }} <br />Данните са обновени.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close(false)">Назад</button>
      <button mat-flat-button type="button" [disabled]="pending()" (click)="leave()">
        @if (pending()) {
          <mat-spinner diameter="18" />
        }
        Напусни
      </button>
    </mat-dialog-actions>
  `,
})
export class LeaveWaitlistDialogComponent {
  protected readonly data = inject<LeaveWaitlistDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<LeaveWaitlistDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(WaitlistApi);

  protected readonly shownDate = displayDate(this.data.date);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected leave(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    this.api.leave(this.data.entryId).subscribe({
      next: () => this.ref.close(true),
      error: (err: unknown) => {
        this.pending.set(false);
        this.error.set(translateError(err).message);
        this.data.onFailure();
      },
    });
  }
}
