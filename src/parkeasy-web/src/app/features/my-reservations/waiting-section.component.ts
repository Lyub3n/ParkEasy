import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { map } from 'rxjs';
import { WaitlistApi } from '../../core/api/waitlist.api';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { utcMs } from '../../shared/countdown';
import { displayDate } from '../availability/reserve-dialog.component';
import {
  LeaveWaitlistDialogComponent,
  LeaveWaitlistDialogData,
} from '../availability/leave-waitlist-dialog.component';
import { INITIAL_SECTION, SectionState, sectionState } from './section-state';

/** Only Waiting entries; Offered ones are shown in Оферти. */
export function selectWaiting(entries: readonly WaitlistEntry[]): WaitlistEntry[] {
  return entries.filter((e) => e.status === 'Waiting').sort((a, b) => a.date.localeCompare(b.date));
}

const sofiaDate = new Intl.DateTimeFormat('bg-BG', {
  timeZone: 'Europe/Sofia',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

@Component({
  selector: 'app-waiting-section',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatProgressBarModule],
  styles: `
    :host { display: block; }
    .bar { height: 4px; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    mat-card { padding: 12px 16px; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
    .info { flex: 1 1 200px; min-width: 0; }
    .info strong, .info span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .state { text-align: center; padding: 16px; }
    .state.error { color: #d32f2f; }
  `,
  template: `
    <div class="bar">
      @if (state().pending) {
        <mat-progress-bar mode="indeterminate" aria-label="Зареждане на списъка на чакащите" />
      }
    </div>
    @if (state().error) {
      <div class="state error" role="alert">
        <p>{{ state().error }}</p>
        <button mat-flat-button type="button" (click)="retry()">Опитай пак</button>
      </div>
    } @else if (state().data; as entries) {
      @if (entries.length === 0) {
        <p class="state">Не чакате за място.</p>
      } @else {
        <div class="list">
          @for (e of entries; track e.id) {
            <mat-card>
              <div class="row">
                <mat-icon aria-hidden="true">hourglass_empty</mat-icon>
                <div class="info">
                  <strong [attr.title]="e.zoneName">{{ e.zoneName }} · {{ shown(e.date) }}</strong>
                  <span>Чакате от {{ since(e) }}</span>
                </div>
                <button mat-stroked-button type="button" (click)="leave(e)">Напусни списъка</button>
              </div>
            </mat-card>
          }
        </div>
      }
    }
  `,
})
export class WaitingSectionComponent {
  private readonly api = inject(WaitlistApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly refreshTrigger = input(0);
  /** Emitted after every leave attempt (success or failure) so the parent reloads all sections (D-05, D-11). */
  readonly changed = output<void>();

  private readonly retryTick = signal(0);
  protected readonly shown = displayDate;
  protected readonly since = (e: WaitlistEntry): string => sofiaDate.format(new Date(utcMs(e.createdAt)));

  private readonly trigger = computed(() => ({ r: this.refreshTrigger(), t: this.retryTick() }));

  protected readonly state = toSignal(
    sectionState<WaitlistEntry[]>(toObservable(this.trigger), () => this.api.mine().pipe(map(selectWaiting))),
    { initialValue: INITIAL_SECTION as SectionState<WaitlistEntry[]> },
  );

  protected retry(): void {
    this.retryTick.update((n) => n + 1);
  }

  protected leave(e: WaitlistEntry): void {
    this.dialog
      .open<LeaveWaitlistDialogComponent, LeaveWaitlistDialogData, boolean>(LeaveWaitlistDialogComponent, {
        data: { entryId: e.id, zoneName: e.zoneName, date: e.date, onFailure: () => this.changed.emit() },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Напуснахте списъка.', undefined, { duration: 5000 });
          this.changed.emit();
        }
      });
  }
}
