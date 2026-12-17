import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'availability' },
  {
    path: 'availability',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/availability/availability.component').then((m) => m.AvailabilityComponent),
  },
  {
    path: 'my-reservations',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/my-reservations/my-reservations.component').then((m) => m.MyReservationsComponent),
  },
  {
    path: 'admin/zones',
    canActivate: [authGuard, adminGuard],
    loadComponent: () =>
      import('./features/admin-zones/admin-zones.component').then((m) => m.AdminZonesComponent),
  },
  {
    path: 'admin/dashboard',
    canActivate: [authGuard, adminGuard],
    loadComponent: () =>
      import('./features/admin-dashboard/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register.component').then((m) => m.RegisterComponent),
  },
];
