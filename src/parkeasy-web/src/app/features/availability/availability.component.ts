import { Component, computed, inject, signal } from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, combineLatest, map, merge, of, switchMap } from 'rxjs';
import { catchError, scan, startWith } from 'rxjs/operators';
import { translateError } from '../../core/api/error-messages';
import { MatButtonModule } from '@angular/material/button';
import { AvailabilityApi } from '../../core/api/availability.api';
import { Availability, SpotAvailability, ZoneAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';
import { ReservationsApi } from '../../core/api/reservations.api';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ReserveDialogComponent, ReserveDialogData } from './reserve-dialog.component';
import { CancelDialogComponent, CancelDialogData } from './cancel-dialog.component';
import { reservationForSpot } from './spot-actions';
import { MyDataStore } from '../../core/state/my-data.store';
import { OfferBannerComponent } from './offer-banner.component';
import { DeclineOfferDialogComponent, DeclineOfferDialogData } from './decline-offer-dialog.component';
import { WaitlistEntry } from '../../core/api/waitlist.models';
import { WaitlistDialogComponent, WaitlistDialogData } from './waitlist-dialog.component';
import { LeaveWaitlistDialogComponent, LeaveWaitlistDialogData } from './leave-waitlist-dialog.component';
import { ZonesApi } from '../../core/api/zones.api';
import { formatDate, maxDate, parseDate, todayInOffice } from '../../shared/office-date';
import { AvailabilityFilters, hasActiveFilters, parseFilters, serializeFilters } from './availability-filters';
import { ZoneSectionComponent } from './zone-section.component';

interface ViewState {
  pending: boolean;
  data: Availability | null;
  /** Filters the displayed `data` was fetched with. */
  fetchedWith: AvailabilityFilters | null;
  error: string | null;
}

type ViewEvent =
  | { kind: 'start' }
  | { kind: 'ok'; data: Availability; fetchedWith: AvailabilityFilters }
  | { kind: 'err'; message: string };

const INITIAL_VIEW: ViewState = { pending: true, data: null, fetchedWith: null, error: null };

@Component({
  selector: 'app-availability',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    OfferBannerComponent,
    ZoneSectionComponent,
  ],
  styles: `
    :host { display: block; }
    .filters { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 16px; margin-bottom: 8px; }
    .filters mat-form-field { min-width: 200px; }
    .pending { height: 4px; margin-bottom: 16px; }
    .zones { display: flex; flex-direction: column; gap: 24px; }
    .state { text-align: center; padding: 48px 16px; }
    .state h2 { font-size: 1.75rem; font-weight: 600; margin: 0 0 8px; }
    .state.error { border: 1px solid #d32f2f; border-radius: 8px; color: #d32f2f; }
    .state .detail { color: #667085; font-size: 0.875rem; }
    mat-chip-option.mdc-evolution-chip--selected, mat-chip-option[aria-selected='true'] {
      --mat-chip-elevated-selected-container-color: #009688;
      --mat-chip-selected-label-text-color: #fff;
    }
    @media (max-width: 600px) {
      .filters { flex-direction: column; align-items: stretch; }
      .filters mat-form-field { width: 100%; }
      mat-chip-option { min-height: 44px; }
    }
  `,
  template: `
    <app-offer-banner
      [offers]="offers()"
      [busy]="busyOffer()"
      [error]="offerError()"
      (accept)="acceptOffer($event)"
      (decline)="declineOffer($event)"
    />
    <mat-card class="filters">
      <mat-form-field>
        <mat-label>Дата</mat-label>
        <input
          matInput
          readonly
          [matDatepicker]="picker"
          [min]="min"
          [max]="max"
          [value]="dateValue()"
          (dateChange)="onDate($event.value)"
          (click)="picker.open()"
          (keydown.enter)="picker.open(); $event.preventDefault()"
          (keydown.space)="picker.open(); $event.preventDefault()"
          (keydown.arrowDown)="picker.open(); $event.preventDefault()"
        />
        <mat-datepicker-toggle matIconSuffix [for]="picker" />
        <mat-datepicker #picker />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Зона</mat-label>
        <mat-select [value]="filters().zoneId" (selectionChange)="update({ zoneId: $event.value }, false)">
          <mat-option [value]="null">Всички зони</mat-option>
          @for (z of zones(); track z.id) {
            <mat-option [value]="z.id">{{ z.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-chip-listbox multiple aria-label="Филтри за местата">
        <mat-chip-option [selected]="filters().ev" (selectionChange)="update({ ev: $event.selected }, true)">
          ⚡ Зарядна станция
        </mat-chip-option>
        <mat-chip-option
          [selected]="filters().accessible"
          (selectionChange)="update({ accessible: $event.selected }, true)"
        >
          ♿ Достъпно
        </mat-chip-option>
      </mat-chip-listbox>
    </mat-card>

    <div class="pending">
      @if (view().pending) {
        <mat-progress-bar mode="indeterminate" aria-label="Зареждане" />
      }
    </div>

    <div class="zones" [attr.aria-busy]="view().pending">
      @if (firstLoad()) {
        <p class="state">Зареждане на местата…</p>
      } @else if (view().error) {
        <div class="state error" role="alert">
          <p>Не успяхме да заредим местата. Проверете връзката си и опитайте пак.</p>
          <p class="detail">{{ view().error }}</p>
          <button mat-flat-button type="button" (click)="retry()">Опитай пак</button>
        </div>
      } @else if (view().data && !view().pending && visibleZones().length === 0) {
        @if (active()) {
          <div class="state">
            <h2>Няма места, отговарящи на филтрите</h2>
            <p>Променете филтрите или ги изчистете.</p>
            <button mat-stroked-button type="button" (click)="clearFilters()">Изчисти филтрите</button>
          </div>
        } @else {
          <div class="state">
            <h2>Няма налични места</h2>
            <p>Няма активни места за избраната дата. Опитайте с друга дата.</p>
          </div>
        }
      }
      @for (zone of visibleZones(); track zone.zoneId) {
        <app-zone-section
          [zone]="zone"
          [mine]="mine()"
          [waitlist]="waitlistForDate()"
          [offers]="offers()"
          [busy]="busyOffer()"
          (acceptOffer)="acceptTile($event)"
          (declineOffer)="declineTile($event)"
          (reserve)="openReserve($event)"
          (cancel)="openCancel($event)"
          (join)="openJoin($event)"
          (leave)="openLeave($event)"
        />
      }
    </div>
  `,
})
export class AvailabilityComponent {
  private readonly api = inject(AvailabilityApi);
  private readonly reservationsApi = inject(ReservationsApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly zonesApi = inject(ZonesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly min = todayInOffice();
  protected readonly max = maxDate(this.min);

  /** Today is recomputed on every emission (D-10). */
  protected readonly filters = toSignal(
    this.route.queryParamMap.pipe(map((p) => parseFilters(p, todayInOffice()))),
    { requireSync: true },
  );
  protected readonly dateValue = computed(() => parseDate(this.filters().date));
  protected readonly zones = toSignal(this.zonesApi.list().pipe(catchError(() => of([]))), { initialValue: [] });

  private readonly retry$ = new Subject<void>();
  /** Reloads spots and the date's reservation only (no waitlist/offers reload) — used when offers change (D-07). */
  private readonly reload$ = new Subject<void>();
  private readonly refetch$ = merge(this.retry$, this.reload$);

  private readonly store = inject(MyDataStore);
  protected readonly offers = this.store.offers;
  protected readonly busyOffer = signal<string | null>(null);
  protected readonly offerError = signal<string | null>(null);
  /** Waiting/Offered entries for the selected date (D-06). */
  protected readonly waitlistForDate = computed(() =>
    this.store.waitlist().filter((e) => e.date === this.filters().date),
  );

  constructor() {
    // The waitlist/offers reload together with availability and mine (D-05).
    this.retry$
      .pipe(startWith(undefined), takeUntilDestroyed())
      .subscribe(() => this.store.refresh());
    // D-07 / D-10: banner and tiles must agree; a new person means new data.
    merge(this.store.offersChanged, this.store.userChanged)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reload$.next());
  }

  protected acceptOffer(r: Reservation): void {
    if (this.busyOffer() !== null) {
      return;
    }
    this.busyOffer.set(r.id);
    this.offerError.set(null);
    // No retry operator: the POST is never repeated automatically (D-05).
    this.reservationsApi.accept(r.id).subscribe({
      next: () => {
        this.busyOffer.set(null);
        this.snackBar.open('Мястото е прието.', undefined, { duration: 5000 });
        this.retry();
      },
      error: (err: unknown) => {
        this.busyOffer.set(null);
        this.offerError.set(translateError(err).message);
        this.retry();
      },
    });
  }

  protected declineOffer(r: Reservation): void {
    if (this.busyOffer() !== null) {
      return;
    }
    this.offerError.set(null);
    this.dialog
      .open<DeclineOfferDialogComponent, DeclineOfferDialogData, boolean>(DeclineOfferDialogComponent, {
        data: { reservationId: r.id, onFailure: () => this.retry() },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Офертата е отказана.', undefined, { duration: 5000 });
          this.retry();
        }
      });
  }

  protected offerForSpot(e: { spot: SpotAvailability }): Reservation | null {
    return reservationForSpot(e.spot, this.mine());
  }

  protected acceptTile(e: { spot: SpotAvailability }): void {
    const r = this.offerForSpot(e);
    if (r) {
      this.acceptOffer(r);
    }
  }

  protected declineTile(e: { spot: SpotAvailability }): void {
    const r = this.offerForSpot(e);
    if (r) {
      this.declineOffer(r);
    }
  }

  protected openJoin(zone: ZoneAvailability): void {
    const f = this.filters();
    this.dialog
      .open<WaitlistDialogComponent, WaitlistDialogData, boolean>(WaitlistDialogComponent, {
        data: {
          zoneId: zone.zoneId,
          zoneName: zone.zoneName,
          date: f.date,
          requireEvCharger: f.ev,
          requireAccessible: f.accessible,
          onFailure: () => this.retry(),
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Записахте се в списъка на чакащите.', undefined, { duration: 5000 });
          this.retry();
        }
      });
  }

  protected openLeave(entry: WaitlistEntry): void {
    this.dialog
      .open<LeaveWaitlistDialogComponent, LeaveWaitlistDialogData, boolean>(LeaveWaitlistDialogComponent, {
        data: { entryId: entry.id, zoneName: entry.zoneName, date: entry.date, onFailure: () => this.retry() },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Напуснахте списъка.', undefined, { duration: 5000 });
          this.retry();
        }
      });
  }

  /**
   * Errors are caught INSIDE the inner pipe so the outer stream never terminates:
   * both retry and a filter change fetch again after a failure.
   * While a new request is pending the previous data (and the filters it was
   * fetched with) stay in state; an error drops the data.
   */
  protected readonly view = toSignal(
    combineLatest([
      this.route.queryParamMap.pipe(map((p) => parseFilters(p, todayInOffice()))),
      this.refetch$.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([f]) =>
        this.api.get({ date: f.date, zoneId: f.zoneId, hasEvCharger: f.ev, isAccessible: f.accessible }).pipe(
          map((data): ViewEvent => ({ kind: 'ok', data, fetchedWith: f })),
          catchError((err: unknown) => of<ViewEvent>({ kind: 'err', message: translateError(err).message })),
          startWith<ViewEvent>({ kind: 'start' }),
        ),
      ),
      scan((s: ViewState, e: ViewEvent): ViewState => {
        switch (e.kind) {
          case 'start':
            return { ...s, pending: true, error: null };
          case 'ok':
            return { pending: false, data: e.data, fetchedWith: e.fetchedWith, error: null };
          case 'err':
            return { pending: false, data: null, fetchedWith: null, error: e.message };
        }
      }, INITIAL_VIEW),
    ),
    { initialValue: INITIAL_VIEW },
  );

  protected readonly firstLoad = computed(() => this.view().pending && !this.view().data);
  protected readonly active = computed(() => hasActiveFilters(this.filters()));
  protected readonly retry = (): void => this.retry$.next();

  /**
   * The user's reservations for the selected date (D-03). Errors are caught inside
   * the inner pipe so the stream survives; a failed lookup just yields no reservations.
   */
  protected readonly mine = toSignal(
    combineLatest([
      this.route.queryParamMap.pipe(map((p) => parseFilters(p, todayInOffice()).date)),
      this.refetch$.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([date]) =>
        this.reservationsApi.mine({ from: date, to: date }).pipe(
          map((r) => r.items),
          catchError(() => of<Reservation[]>([])),
        ),
      ),
    ),
    { initialValue: [] as Reservation[] },
  );

  protected openCancel(e: { spot: SpotAvailability; zone: ZoneAvailability }): void {
    const reservation = reservationForSpot(e.spot, this.mine());
    if (!reservation) {
      return;
    }
    this.dialog
      .open<CancelDialogComponent, CancelDialogData, boolean>(CancelDialogComponent, {
        data: {
          reservationId: reservation.id,
          spotLabel: e.spot.label,
          date: this.filters().date,
          onFailure: () => this.retry(),
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Резервацията е отказана.', undefined, { duration: 5000 });
          this.retry();
        }
      });
  }

  protected openReserve(e: { spot: SpotAvailability; zone: ZoneAvailability }): void {
    const date = this.filters().date;
    this.dialog
      .open<ReserveDialogComponent, ReserveDialogData, boolean>(ReserveDialogComponent, {
        data: {
          spotId: e.spot.id,
          spotLabel: e.spot.label,
          zoneName: e.zone.zoneName,
          date,
          onFailure: () => this.retry(),
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.snackBar.open('Мястото е резервирано.', undefined, { duration: 5000 });
          this.retry();
        }
      });
  }

  protected clearFilters(): void {
    this.update({ zoneId: null, ev: false, accessible: false }, false);
  }

  protected readonly visibleZones = computed(() => {
    const { data, fetchedWith } = this.view();
    const zones = data?.zones ?? [];
    // D-15: hide empty zones only while a filter is active — the filters the
    // displayed data was fetched with, not the pending ones.
    return fetchedWith && hasActiveFilters(fetchedWith) ? zones.filter((z) => z.total > 0) : zones;
  });

  protected onDate(value: Date | null): void {
    if (value) {
      this.update({ date: formatDate(value) }, false);
    }
  }

  protected update(patch: Partial<AvailabilityFilters>, replaceUrl: boolean): void {
    const next = { ...this.filters(), ...patch };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeFilters(next, todayInOffice()),
      replaceUrl,
    });
  }
}
