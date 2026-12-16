import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/return-url';

/** Minimal working login form; replaced in place by plan 03. */
@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <form (ngSubmit)="submit()">
      <h1>Вход</h1>
      <label>Имейл <input name="email" type="email" [(ngModel)]="email" required /></label>
      <label>Парола <input name="password" type="password" [(ngModel)]="password" required /></label>
      <button type="submit" [disabled]="busy()">Вход</button>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
    </form>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    this.busy.set(true);
    this.error.set(null);
    this.auth.login({ email: this.email, password: this.password }).subscribe({
      next: () => {
        const target = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')) ?? '/availability';
        void this.router.navigateByUrl(target);
      },
      error: () => {
        this.busy.set(false);
        this.error.set('Грешен имейл или парола.');
      },
    });
  }
}
