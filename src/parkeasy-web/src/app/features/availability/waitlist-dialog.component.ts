import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { translateError } from '../../core/api/error-messages';
import { WaitlistApi } from '../../core/api/waitlist.api';
import { displayDate } from './reserve-dialog.component';

export interface WaitlistDialogData {
  zoneId: string;
  zoneName: string;
  /** yyyy-MM-dd */
  date: string;
  requireEvCharger: boolean;
  requireAccessible: boolean;
  /** Called after a failed attempt so the screen reloads stale data (D-05). */
  onFailure: () => void;
}

@Component({
  selector: 'app-waitlist-dialog',
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
  styles: `
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 0 0 12px; }
    dt { color: #667085; }
    dd { margin: 0; font-weight: 600; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip { font-size: 0.875rem; padding: 2px 8px; border-radius: 12px; background: #eceef4; color: #1d2433; }
    .error { color: #d32f2f; margin: 16px 0 0; }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>Запиши ме в чакащ списък</h2>
    <mat-dialog-content>
      <dl>
        <dt>Зона</dt><dd>{{ data.zoneName }}</dd>
        <dt>Дата</dt><dd>{{ shownDate }}</dd>
      </dl>
      <div class="chips">
        @if (data.requireEvCharger) {
          <span class="chip">Зарядна станция</span>
        }
        @if (data.requireAccessible) {
          <span class="chip">Достъпно място</span>
        }
        @if (!data.requireEvCharger && !data.requireAccessible) {
          <span class="chip">Без специални изисквания</span>
        }
      </div>
      @if (error()) {
        <p class="error" role="alert">{{ error() }} <br />Данните са обновени.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="pending()" (click)="ref.close(false)">Назад</button>
      <button mat-flat-button type="button" [disabled]="pending()" (click)="join()">
        @if (pending()) {
          <mat-spinner diameter="18" />
        }
        Запиши ме
      </button>
    </mat-dialog-actions>
  `,
})
export class WaitlistDialogComponent {
  protected readonly data = inject<WaitlistDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<WaitlistDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(WaitlistApi);

  protected readonly shownDate = displayDate(this.data.date);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected join(): void {
    if (this.pending()) {
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    this.api
      .join({
        zoneId: this.data.zoneId,
        date: this.data.date,
        requireEvCharger: this.data.requireEvCharger,
        requireAccessible: this.data.requireAccessible,
      })
      .subscribe({
        next: () => this.ref.close(true),
        error: (err: unknown) => {
          this.pending.set(false);
          this.error.set(translateError(err).message);
          this.data.onFailure();
        },
      });
  }
}
