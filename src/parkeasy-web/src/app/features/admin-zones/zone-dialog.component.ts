import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminZonesApi, ZoneDto } from '../../core/api/admin-zones.api';
import { translateError } from '../../core/api/error-messages';

export interface ZoneDialogData {
  /** Present in edit mode. */
  zone?: ZoneDto;
}

@Component({
  selector: 'app-zone-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  styles: `
    mat-form-field { width: 100%; }
    .error { color: var(--color-danger, #d32f2f); }
    mat-spinner { display: inline-block; margin-right: 8px; }
  `,
  template: `
    <h2 mat-dialog-title>{{ data.zone ? 'Редактиране на зона' : 'Нова зона' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>Име</mat-label>
          <input matInput formControlName="name" maxlength="100" />
          @if (form.controls.name.hasError('duplicate')) {
            <mat-error>Името вече се използва.</mat-error>
          } @else if (form.controls.name.hasError('required')) {
            <mat-error>Въведете име.</mat-error>
          } @else if (form.controls.name.hasError('maxlength')) {
            <mat-error>Най-много 100 символа.</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Описание</mat-label>
          <textarea matInput formControlName="description" rows="3" maxlength="500"></textarea>
          @if (form.controls.description.hasError('maxlength')) {
            <mat-error>Най-много 500 символа.</mat-error>
          }
        </mat-form-field>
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
          Запази зоната
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ZoneDialogComponent {
  protected readonly data = inject<ZoneDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ZoneDialogComponent, ZoneDto>>(MatDialogRef);
  private readonly api = inject(AdminZonesApi);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.data.zone?.name ?? '', [Validators.required, Validators.maxLength(100)]],
    description: [this.data.zone?.description ?? '', [Validators.maxLength(500)]],
  });
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // A stale duplicate error disappears as soon as the value changes.
    this.form.controls.name.valueChanges.subscribe(() => {
      const c = this.form.controls.name;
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
    const body = { name: raw.name.trim(), description: raw.description.trim() || null };
    this.pending.set(true);
    this.error.set(null);
    const call = this.data.zone ? this.api.updateZone(this.data.zone.id, body) : this.api.createZone(body);
    call.subscribe({
      next: (zone) => this.ref.close(zone),
      error: (err: unknown) => {
        this.pending.set(false);
        const t = translateError(err);
        if (t.code === 'duplicate_name') {
          this.form.controls.name.setErrors({ duplicate: true });
          this.form.controls.name.markAsTouched();
        } else {
          this.error.set(t.message);
        }
      },
    });
  }
}
