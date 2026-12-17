import { Injectable, inject, signal } from '@angular/core';
import { WaitlistApi } from '../api/waitlist.api';
import { WaitlistEntry } from '../api/waitlist.models';
import { translateError } from '../api/error-messages';

/** Shared "my data" (waitlist entries; offers are added in the next task). */
@Injectable({ providedIn: 'root' })
export class MyDataStore {
  private readonly waitlistApi = inject(WaitlistApi);

  readonly waitlist = signal<WaitlistEntry[]>([]);
  readonly error = signal<string | null>(null);

  /** Reloads the user's waitlist entries; a failure keeps the previous list and sets `error`. */
  refresh(): void {
    this.waitlistApi.mine().subscribe({
      next: (entries) => {
        this.waitlist.set(entries);
        this.error.set(null);
      },
      error: (err: unknown) => this.error.set(translateError(err).message),
    });
  }
}
