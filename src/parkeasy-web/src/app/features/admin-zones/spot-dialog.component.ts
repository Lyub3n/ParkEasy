import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminZonesApi, SpotDto } from '../../core/api/admin-zones.api';
import { translateError } from '../../core/api/error-messages';

export interface SpotDialogData {
  zoneId: string;
  /** Present in edit mode. */
  spot?: SpotDto;
}

@Component({
  selector: 'app-spot-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  styles: `
    mat-form-field { width: 100%; }
    .checks { display: flex; flex-direction: column; }
    .error { color: var(--color-danger, #d32f2f); }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>{{ data.spot ? 'Редактиране на място' : 'Ново място' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>Етикет</mat-label>
          <input matInput formControlName="label" maxlength="20" />
          @if (form.controls.label.hasError('duplicate')) {
            <mat-error>Името вече се използва.</mat-error>
          } @else if (form.controls.label.hasError('required')) {
            <mat-error>Въведете етикет.</mat-error>
          } @else if (form.controls.label.hasError('maxlength')) {
            <mat-error>Най-много 20 символа.</mat-error>
          }
        </mat-form-field>
        <div class="checks">
          <mat-checkbox formControlName="hasEvCharger">Зарядна</mat-checkbox>
          <mat-checkbox formControlName="isAccessible">Достъпно</mat-checkbox>
        </div>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [disabled]="pending()" (click)="ref.close()">Назад</button>
        <button mat-flat-button type="submit" [disabled]="pending() || form.invalid">
          @if (pending()) {
            <mat-spinner diameter="18" />
          }
          Запази мястото
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class SpotDialogComponent {
  protected readonly data = inject<SpotDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<SpotDialogComponent, SpotDto>>(MatDialogRef);
  private readonly api = inject(AdminZonesApi);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    label: [this.data.spot?.label ?? '', [Validators.required, Validators.maxLength(20)]],
    hasEvCharger: [this.data.spot?.hasEvCharger ?? false],
    isAccessible: [this.data.spot?.isAccessible ?? false],
  });
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.form.controls.label.valueChanges.subscribe(() => {
      const c = this.form.controls.label;
      if (c.hasError('duplicate')) {
        const { duplicate: _d, ...rest } = c.errors ?? {};
        c.setErrors(Object.keys(rest).length ? rest : null);
      }
    });
  }

  protected save(): void {
    if (this.pending() || this.form.invalid) {
      return;
    }
    const raw = this.form.getRawValue();
    const body = { label: raw.label.trim(), hasEvCharger: raw.hasEvCharger, isAccessible: raw.isAccessible };
    this.pending.set(true);
    this.error.set(null);
    const call = this.data.spot
      ? this.api.updateSpot(this.data.spot.id, body)
      : this.api.createSpot(this.data.zoneId, body);
    call.subscribe({
      next: (spot) => this.ref.close(spot),
      error: (err: unknown) => {
        this.pending.set(false);
        const t = translateError(err);
        if (t.code === 'duplicate_name') {
          this.form.controls.label.setErrors({ duplicate: true });
          this.form.controls.label.markAsTouched();
        } else {
          this.error.set(t.message);
        }
      },
    });
  }
}
