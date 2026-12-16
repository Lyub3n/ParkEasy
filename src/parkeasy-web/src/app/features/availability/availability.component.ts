import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

/** Minimal placeholder showing the session user; replaced in place by plan 04. */
@Component({
  selector: 'app-availability',
  template: `<p>Здравейте, {{ auth.user()?.fullName }}</p>`,
})
export class AvailabilityComponent {
  protected readonly auth = inject(AuthService);
}
