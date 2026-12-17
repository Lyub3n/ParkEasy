import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatListModule } from '@angular/material/list';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import { filter, map, Observable } from 'rxjs';
import { AdminZonesApi, SpotDto, ZoneDto } from '../../core/api/admin-zones.api';
import { translateError } from '../../core/api/error-messages';
import { INITIAL_SECTION, SectionState, sectionState } from '../my-reservations/section-state';
import {
  ConfirmDeactivateData,
  ConfirmDeactivateDialogComponent,
  ConfirmDeactivateResult,
} from './confirm-deactivate-dialog.component';
import { SpotDialogComponent } from './spot-dialog.component';
import { ZoneDialogComponent } from './zone-dialog.component';

@Component({
  selector: 'app-admin-zones',
  imports: [MatButtonModule, MatListModule, MatProgressSpinnerModule, MatSlideToggleModule, MatTableModule],
  styles: `
    .layout { display: grid; grid-template-columns: 280px 1fr; gap: 16px; align-items: start; }
    @media (max-width: 700px) { .layout { grid-template-columns: 1fr; } }
    .inactive { opacity: 0.55; }
    .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 22ch; display: inline-block; vertical-align: bottom; }
    .state { padding: 16px 0; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
    .header h2 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    table { width: 100%; }
    .selected-zone { background: var(--color-primary-soft); }
    .banner { padding: 8px 12px; border-radius: 4px; margin: 0 0 8px; }
    .banner-error { background: #fdecea; color: var(--color-danger, #d32f2f); }
    .banner-info { background: var(--color-primary-soft); }
  `,
  template: `
    <h1>Зони и места</h1>
    <div class="layout">
      <section aria-label="Зони">
        <button mat-stroked-button type="button" class="new-zone" (click)="openZone()">Нова зона</button>
        <mat-slide-toggle [checked]="showInactive()" (change)="showInactive.set($event.checked)">
          Показвай неактивни
        </mat-slide-toggle>
        @if (zonesState().pending && !zonesState().data) {
          <div class="state"><mat-spinner diameter="28" /></div>
        } @else if (zonesState().error) {
          <div class="state">
            <p role="alert">{{ zonesState().error }}</p>
            <button mat-button type="button" (click)="reloadZones()">Опитай пак</button>
          </div>
        } @else if (visibleZones().length === 0) {
          <p class="state">Няма създадени зони.</p>
        } @else {
          <mat-selection-list
            [multiple]="false"
            [hideSingleSelectionIndicator]="true"
            aria-label="Списък със зони"
            (selectionChange)="select($event.options[0]?.value)"
          >
            @for (z of visibleZones(); track z.id) {
              <mat-list-option
                [value]="z.id"
                [selected]="z.id === selectedZone()?.id"
                [class.selected-zone]="z.id === selectedZone()?.id"
                [class.inactive]="!z.isActive"
              >
                <span class="ellipsis" [attr.title]="z.name">{{ z.name }}</span>
                @if (!z.isActive) {
                  <span> · Неактивна</span>
                }
              </mat-list-option>
            }
          </mat-selection-list>
        }
      </section>

      <section aria-label="Места">
        @if (selectedZone(); as zone) {
          <div class="header">
            <h2 [attr.title]="zone.name">{{ zone.name }}</h2>
            <span>
              <button mat-button type="button" (click)="openZone(zone)">Редактирай зоната</button>
              @if (zone.isActive) {
                <button mat-button type="button" (click)="deactivateZone(zone)">Деактивирай зоната</button>
              } @else {
                <button mat-button type="button" (click)="activateZone(zone)">Активирай зоната</button>
              }
              <button mat-flat-button type="button" (click)="openSpot(zone)">Ново място</button>
            </span>
          </div>
          @if (conflict()) {
            <p class="banner banner-error" role="alert">
              Не може да се деактивира: има активни бъдещи резервации.
            </p>
          }
          @if (!zone.isActive) {
            <p class="banner banner-info">Зоната е неактивна — местата ѝ не са достъпни за резервация.</p>
          }
          @if (spotsState().pending && !spotRows()) {
            <div class="state"><mat-spinner diameter="28" /></div>
          } @else if (spotsState().error) {
            <div class="state">
              <p role="alert">{{ spotsState().error }}</p>
              <button mat-button type="button" (click)="reloadSpots()">Опитай пак</button>
            </div>
          } @else if ((spotRows() ?? []).length === 0) {
            <p class="state">В тази зона още няма места.</p>
          } @else {
            <table mat-table [dataSource]="spotRows() ?? []">
              <ng-container matColumnDef="label">
                <th mat-header-cell *matHeaderCellDef>Място</th>
                <td mat-cell *matCellDef="let s">
                  <span class="ellipsis" [attr.title]="s.label">{{ s.label }}</span>
                </td>
              </ng-container>
              <ng-container matColumnDef="ev">
                <th mat-header-cell *matHeaderCellDef>Зарядна</th>
                <td mat-cell *matCellDef="let s">{{ s.hasEvCharger ? 'Да' : 'Не' }}</td>
              </ng-container>
              <ng-container matColumnDef="acc">
                <th mat-header-cell *matHeaderCellDef>Достъпно</th>
                <td mat-cell *matCellDef="let s">{{ s.isAccessible ? 'Да' : 'Не' }}</td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Статус</th>
                <td mat-cell *matCellDef="let s">
                  @if (!s.isActive) {
                    Неактивно
                  } @else if (!zone.isActive) {
                    Недостъпно (зоната е неактивна)
                  } @else {
                    Активно
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Действия</th>
                <td mat-cell *matCellDef="let s">
                  <button mat-button type="button" [attr.aria-label]="'Редактирай място ' + s.label" (click)="openSpot(zone, s)">
                    Редактирай
                  </button>
                  @if (s.isActive) {
                    <button mat-button type="button" [attr.aria-label]="'Деактивирай място ' + s.label" (click)="deactivateSpot(s)">
                      Деактивирай
                    </button>
                  } @else {
                    <button mat-button type="button" [attr.aria-label]="'Активирай място ' + s.label" (click)="activateSpot(s)">
                      Активирай
                    </button>
                  }
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let row; columns: columns" [class.inactive]="!row.isActive"></tr>
            </table>
          }
        } @else if (!zonesState().pending && !zonesState().error) {
          <p class="state">Изберете зона.</p>
        }
      </section>
    </div>
  `,
})
export class AdminZonesComponent {
  private readonly api = inject(AdminZonesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly columns = ['label', 'ev', 'acc', 'status', 'actions'];
  protected readonly showInactive = signal(false);
  /** Red banner for 409 has_future_reservations; cleared by the next action. */
  protected readonly conflict = signal(false);
  private readonly zonesTick = signal(0);
  private readonly spotsTick = signal(0);

  protected readonly zonesState = toSignal(
    sectionState<ZoneDto[]>(toObservable(this.zonesTick), () => this.api.listZones(true)),
    { initialValue: INITIAL_SECTION as SectionState<ZoneDto[]> },
  );
  private readonly paramZone = toSignal(
    this.route.queryParamMap.pipe(map((p) => p.get('zone'))),
    { initialValue: null as string | null },
  );

  protected readonly visibleZones = computed(() =>
    (this.zonesState().data ?? []).filter((z) => this.showInactive() || z.isActive),
  );
  /** URL param wins; an unknown or hidden id falls back to the first visible zone. */
  protected readonly selectedZone = computed<ZoneDto | null>(() => {
    const zones = this.visibleZones();
    return zones.find((z) => z.id === this.paramZone()) ?? zones[0] ?? null;
  });

  private readonly spotsKey = computed(() => ({ id: this.selectedZone()?.id ?? null, tick: this.spotsTick() }));
  protected readonly spotsState = toSignal(
    sectionState<{ zoneId: string; spots: SpotDto[] }>(
      toObservable(this.spotsKey).pipe(filter((k) => k.id !== null)),
      () => {
        const zoneId = this.spotsKey().id as string;
        return this.api.listSpots(zoneId).pipe(map((spots) => ({ zoneId, spots })));
      },
    ),
    { initialValue: INITIAL_SECTION as SectionState<{ zoneId: string; spots: SpotDto[] }> },
  );
  /** Rows of the selected zone only; a previous zone's rows are hidden, a reload of the same zone keeps them. */
  protected readonly spotRows = computed(() => {
    const data = this.spotsState().data;
    return data && data.zoneId === this.selectedZone()?.id ? data.spots : null;
  });

  protected select(id: string | undefined): void {
    if (id) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { zone: id }, queryParamsHandling: 'merge' });
    }
  }

  protected openZone(zone?: ZoneDto): void {
    this.conflict.set(false);
    this.dialog
      .open<ZoneDialogComponent, { zone?: ZoneDto }, ZoneDto>(ZoneDialogComponent, { data: { zone } })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) {
          return;
        }
        this.snack.open('Зоната е запазена.', undefined, { duration: 4000 });
        this.reloadZones();
        if (!zone) {
          this.select(saved.id);
        } else {
          this.reloadSpots();
        }
      });
  }

  protected openSpot(zone: ZoneDto, spot?: SpotDto): void {
    this.conflict.set(false);
    this.dialog
      .open<SpotDialogComponent, { zoneId: string; spot?: SpotDto }, SpotDto>(SpotDialogComponent, {
        data: { zoneId: zone.id, spot },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snack.open('Мястото е запазено.', undefined, { duration: 4000 });
          this.reloadSpots();
        }
      });
  }

  protected deactivateZone(zone: ZoneDto): void {
    this.confirmDeactivate(
      `Деактивиране на зона ${zone.name}`,
      `Деактивиране на зона ${zone.name}: чакащите за нея ще бъдат отписани и местата ѝ няма да са достъпни.`,
      () => this.api.setZoneActive(zone.id, false),
      'Зоната е деактивирана.',
    );
  }

  protected deactivateSpot(spot: SpotDto): void {
    this.confirmDeactivate(
      `Деактивиране на място ${spot.label}`,
      `Деактивиране на място ${spot.label}: няма да може да се резервира.`,
      () => this.api.setSpotActive(spot.id, false),
      'Мястото е деактивирано.',
    );
  }

  protected activateZone(zone: ZoneDto): void {
    this.activate(this.api.setZoneActive(zone.id, true), 'Зоната е активирана.');
  }

  protected activateSpot(spot: SpotDto): void {
    this.activate(this.api.setSpotActive(spot.id, true), 'Мястото е активирано.');
  }

  private confirmDeactivate(title: string, message: string, action: () => Observable<unknown>, done: string): void {
    this.conflict.set(false);
    this.dialog
      .open<ConfirmDeactivateDialogComponent, ConfirmDeactivateData, ConfirmDeactivateResult>(
        ConfirmDeactivateDialogComponent,
        { data: { title, message, action } },
      )
      .afterClosed()
      .subscribe((result) => {
        if (result === 'conflict') {
          this.conflict.set(true);
        } else if (result === 'done') {
          this.snack.open(done, undefined, { duration: 4000 });
          this.reloadAll();
        }
      });
  }

  private activate(call: Observable<unknown>, done: string): void {
    this.conflict.set(false);
    call.subscribe({
      next: () => {
        this.snack.open(done, undefined, { duration: 4000 });
        this.reloadAll();
      },
      error: (err: unknown) => {
        this.snack.open(translateError(err).message, undefined, { duration: 6000 });
        this.reloadAll();
      },
    });
  }

  private reloadAll(): void {
    this.reloadZones();
    this.reloadSpots();
  }

  protected reloadZones(): void {
    this.zonesTick.update((n) => n + 1);
  }

  protected reloadSpots(): void {
    this.spotsTick.update((n) => n + 1);
  }
}
