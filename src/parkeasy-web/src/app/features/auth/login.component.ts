import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { translateError } from '../../core/api/error-messages';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/return-url';

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  styleUrl: './auth-form.scss',
  template: `
    <mat-card>
      <mat-card-content>
        <h1>Вход</h1>
        @if (expired) {
          <div class="info-banner" data-testid="expired-message">Сесията ви изтече. Влезте отново.</div>
        }
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <mat-form-field appearance="outline">
            <mat-label>Имейл</mat-label>
            <input matInput formControlName="email" type="email" autocomplete="username" />
            @if (form.controls.email.hasError('required')) {
              <mat-error>Въведете имейл.</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>Въведете валиден имейл.</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Парола</mat-label>
            <input
              matInput
              formControlName="password"
              [type]="hidePassword() ? 'password' : 'text'"
              autocomplete="current-password"
            />
            <button
              mat-icon-button
              matSuffix
              type="button"
              (click)="hidePassword.set(!hidePassword())"
              [attr.aria-label]="hidePassword() ? 'Покажи паролата' : 'Скрий паролата'"
              [attr.aria-pressed]="!hidePassword()"
            >
              <mat-icon>{{ hidePassword() ? 'visibility' : 'visibility_off' }}</mat-icon>
            </button>
            @if (form.controls.password.hasError('required')) {
              <mat-error>Въведете парола.</mat-error>
            }
          </mat-form-field>

          @if (error()) {
            <div class="form-error" role="alert">{{ error() }}</div>
          }

          <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
            @if (busy()) {
              <mat-spinner diameter="20"></mat-spinner>
            }
            Вход
          </button>
        </form>
        <p class="alt-link">Нямате профил? <a routerLink="/register">Регистрация</a></p>
      </mat-card-content>
    </mat-card>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Only the interceptor produces reason=expired; never inferred from returnUrl. */
  protected readonly expired = this.route.snapshot.queryParamMap.get('reason') === 'expired';
  protected readonly hidePassword = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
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
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        const target = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')) ?? '/availability';
        void this.router.navigateByUrl(target);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(translateError(err).message);
      },
    });
  }
}
