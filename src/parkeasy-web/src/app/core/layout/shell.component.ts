import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-shell',
  imports: [MatToolbarModule, MatButtonModule, MatIconModule, MatMenuModule, RouterLink],
  styles: `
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
      <span class="spacer"></span>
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

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
  }
}
