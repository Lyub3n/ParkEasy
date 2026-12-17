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
import { filter, map } from 'rxjs';
import { AdminZonesApi, SpotDto, ZoneDto } from '../../core/api/admin-zones.api';
import { INITIAL_SECTION, SectionState, sectionState } from '../my-reservations/section-state';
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
              <button mat-flat-button type="button" (click)="openSpot(zone)">Ново място</button>
            </span>
          </div>
          @if (spotsState().pending && !spotsState().data) {
            <div class="state"><mat-spinner diameter="28" /></div>
          } @else if (spotsState().error) {
            <div class="state">
              <p role="alert">{{ spotsState().error }}</p>
              <button mat-button type="button" (click)="reloadSpots()">Опитай пак</button>
            </div>
          } @else if ((spotsState().data ?? []).length === 0) {
            <p class="state">В тази зона още няма места.</p>
          } @else {
            <table mat-table [dataSource]="spotsState().data ?? []">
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
                <td mat-cell *matCellDef="let s">{{ s.isActive ? 'Активно' : 'Неактивно' }}</td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Действия</th>
                <td mat-cell *matCellDef="let s">
                  <button mat-button type="button" [attr.aria-label]="'Редактирай място ' + s.label" (click)="openSpot(zone, s)">
                    Редактирай
                  </button>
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
    sectionState<SpotDto[]>(
      toObservable(this.spotsKey).pipe(filter((k) => k.id !== null)),
      () => this.api.listSpots(this.spotsKey().id as string),
    ),
    { initialValue: INITIAL_SECTION as SectionState<SpotDto[]> },
  );

  protected select(id: string | undefined): void {
    if (id) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { zone: id }, queryParamsHandling: 'merge' });
    }
  }

  protected openZone(zone?: ZoneDto): void {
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

  protected reloadZones(): void {
    this.zonesTick.update((n) => n + 1);
  }

  protected reloadSpots(): void {
    this.spotsTick.update((n) => n + 1);
  }
}
