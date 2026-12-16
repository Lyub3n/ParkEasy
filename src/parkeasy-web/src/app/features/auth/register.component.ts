import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { translateError } from '../../core/api/error-messages';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/return-url';

@Component({
  selector: 'app-register',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  styleUrl: './auth-form.scss',
  template: `
    <mat-card>
      <mat-card-content>
        <h1>Регистрация</h1>
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <mat-form-field appearance="outline">
            <mat-label>Име</mat-label>
            <input matInput formControlName="fullName" type="text" autocomplete="name" />
            @if (form.controls.fullName.hasError('required')) {
              <mat-error>Въведете име.</mat-error>
            } @else if (form.controls.fullName.hasError('maxlength')) {
              <mat-error>Името може да е най-много 100 символа.</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Имейл</mat-label>
            <input matInput formControlName="email" type="email" autocomplete="email" />
            @if (form.controls.email.hasError('email_taken')) {
              <mat-error>Този имейл вече е регистриран.</mat-error>
            } @else if (form.controls.email.hasError('required')) {
              <mat-error>Въведете имейл.</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>Въведете валиден имейл.</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Парола</mat-label>
            <input matInput formControlName="password" type="password" autocomplete="new-password" />
            @if (form.controls.password.hasError('required')) {
              <mat-error>Въведете парола.</mat-error>
            } @else if (form.controls.password.hasError('minlength')) {
              <mat-error>Паролата трябва да е поне 8 символа.</mat-error>
            }
          </mat-form-field>

          @if (error()) {
            <div class="form-error" role="alert">{{ error() }}</div>
          }

          <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
            @if (busy()) {
              <mat-spinner diameter="20"></mat-spinner>
            }
            Регистрация
          </button>
        </form>
        <p class="alt-link">Вече имате профил? <a routerLink="/login">Вход</a></p>
      </mat-card-content>
    </mat-card>
  `,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });

  protected submit(): void {
    if (this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { fullName, email, password } = this.form.getRawValue();
    this.auth.register({ fullName, email, password }).subscribe({
      next: () => {
        const target = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')) ?? '/availability';
        void this.router.navigateByUrl(target);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const translated = translateError(err);
        if (translated.code === 'email_taken') {
          this.form.controls.email.setErrors({ email_taken: true });
          this.form.controls.email.markAsTouched();
          this.host.nativeElement.querySelector<HTMLElement>('input[formControlName="email"]')?.focus();
        } else {
          this.error.set(translated.message);
        }
      },
    });
  }
}
