import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { MyDataStore } from '../state/my-data.store';

export interface NavLink {
  path: string;
  label: string;
  /** Shows the pending-offers badge. */
  badge?: boolean;
  requiresAdmin?: boolean;
}

/** Data-driven link list; admin plans append entries with requiresAdmin. */
export const NAV_LINKS: readonly NavLink[] = [
  { path: '/availability', label: 'Наличност' },
  { path: '/my-reservations', label: 'Моите резервации', badge: true },
  { path: '/admin/zones', label: 'Зони', requiresAdmin: true },
  { path: '/admin/dashboard', label: 'Дашборд', requiresAdmin: true },
];

@Component({
  selector: 'app-shell',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatBadgeModule,
    RouterLink,
    RouterLinkActive,
  ],
  styles: `
    .nav-link {
      color: inherit;
    }
    .nav-link.active {
      background: rgba(255, 255, 255, 0.18);
    }
    .nav-badge {
      --mat-badge-background-color: #009688;
      --mat-badge-text-color: #fff;
    }
    mat-toolbar {
      height: 56px;
      background: var(--color-primary);
      color: #fff;
    }
    .brand {
      color: inherit;
      text-decoration: none;
      font-weight: 500;
      font-size: var(--text-xl);
    }
    .spacer {
      flex: 1;
    }
    .user-name {
      max-width: 20ch;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .content {
      display: block;
      max-width: 1100px;
      margin: 0 auto;
      padding: var(--space-4) var(--space-8);
    }
    @media (max-width: 600px) {
      .content {
        padding: var(--space-4);
      }
    }
  `,
  template: `
    <mat-toolbar>
      <a class="brand" routerLink="/availability">🅿 ParkEasy</a>
      @if (!narrow()) {
        <nav aria-label="Основна навигация">
          @for (l of links(); track l.path) {
            <a
              mat-button
              class="nav-link"
              [routerLink]="l.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              [attr.aria-label]="l.badge && offerCount() > 0 ? l.label + ', ' + offerLabel() : null"
            >
              @if (l.badge) {
                <span
                  class="nav-badge"
                  matBadge="{{ offerCount() }}"
                  matBadgeOverlap="false"
                  matBadgeSize="small"
                  [matBadgeHidden]="offerCount() === 0"
                  [matBadgeDescription]="offerLabel()"
                  >{{ l.label }}</span
                >
              } @else {
                {{ l.label }}
              }
            </a>
          }
        </nav>
      }
      <span class="spacer"></span>
      @if (narrow()) {
        <button mat-button type="button" [matMenuTriggerFor]="navMenu" aria-label="Меню">
          <mat-icon>menu</mat-icon>
          Меню
        </button>
        <mat-menu #navMenu="matMenu">
          @for (l of links(); track l.path) {
            <a
              mat-menu-item
              [routerLink]="l.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
            >
              {{ l.label }}
              @if (l.badge && offerCount() > 0) {
                <span class="menu-count">({{ offerCount() }})</span>
              }
            </a>
          }
        </mat-menu>
      }
      @if (auth.user(); as user) {
        <button mat-button type="button" [matMenuTriggerFor]="menu" aria-label="Потребителско меню">
          <span class="user-name" [attr.title]="user.fullName">{{ user.fullName }}</span>
          <mat-icon iconPositionEnd>arrow_drop_down</mat-icon>
        </button>
        <mat-menu #menu="matMenu">
          <button mat-menu-item type="button" (click)="logout()">Изход</button>
        </mat-menu>
      }
    </mat-toolbar>
    <main class="content">
      <ng-content />
    </main>
  `,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly store = inject(MyDataStore);

  protected readonly narrow = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 600px)')
      .pipe(map((s) => s.matches)),
    { initialValue: false },
  );
  protected readonly links = computed(() => NAV_LINKS.filter((l) => !l.requiresAdmin || this.auth.isAdmin()));
  protected readonly offerCount = computed(() => this.store.offers().length);
  protected readonly offerLabel = computed(() => `${this.offerCount()} чакащи оферти`);

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
  }
}
