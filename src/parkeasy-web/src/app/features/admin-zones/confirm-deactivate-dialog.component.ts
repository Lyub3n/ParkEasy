import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';
import { translateError } from '../../core/api/error-messages';

export interface ConfirmDeactivateData {
  title: string;
  message: string;
  /** Performs the deactivate request; the dialog sends it at most once at a time. */
  action: () => Observable<unknown>;
}

export type ConfirmDeactivateResult = 'done' | 'conflict';

@Component({
  selector: 'app-confirm-deactivate-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    .danger { --mat-button-filled-container-color: var(--color-danger, #d32f2f); }
    .error { color: var(--color-danger, #d32f2f); }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p>{{ data.message }}</p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close()">Назад</button>
      <button mat-flat-button type="button" class="danger" [disabled]="pending()" (click)="confirm()">
        @if (pending()) {
          <mat-spinner diameter="18" />
        }
        Деактивирай
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDeactivateDialogComponent {
  protected readonly data = inject<ConfirmDeactivateData>(MAT_DIALOG_DATA);
  protected readonly ref =
    inject<MatDialogRef<ConfirmDeactivateDialogComponent, ConfirmDeactivateResult>>(MatDialogRef);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected confirm(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    this.data.action().subscribe({
      next: () => this.ref.close('done'),
      error: (err: unknown) => {
        const t = translateError(err);
        if (t.code === 'has_future_reservations') {
          this.ref.close('conflict');
          return;
        }
        this.pending.set(false);
        this.error.set(t.message);
      },
    });
  }
}
