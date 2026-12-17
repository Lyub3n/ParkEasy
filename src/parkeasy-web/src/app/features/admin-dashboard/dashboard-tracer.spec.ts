import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../../core/auth/auth.service';
import { ShellComponent } from '../../core/layout/shell.component';
import { MyDataStore } from '../../core/state/my-data.store';
import { formatDate, todayInOffice } from '../../shared/office-date';
import { AdminDashboardComponent } from './admin-dashboard.component';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

const testRoutes = routes.map((r) => (r.path === 'availability' ? { ...r, loadComponent: () => StubComponent } : r));

describe('/admin/dashboard tracer', () => {
  const isAdmin = signal(false);
  let http: HttpTestingController;

  beforeEach(() => {
    isAdmin.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(testRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            isAdmin,
            user: signal({ id: 'u', fullName: 'Иван', email: 'a@b.c', role: 'Employee' }),
          },
        },
        { provide: MyDataStore, useValue: { offers: signal([]) } },
        { provide: BreakpointObserver, useValue: { observe: () => new BehaviorSubject({ matches: false }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.match(() => true));

  it('redirects a non-admin away from /admin/dashboard', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/dashboard');
    expect(TestBed.inject(Router).url).toBe('/availability');
    http.expectNone((r) => r.url.startsWith('/api/admin/dashboard'));
  });

  it('shows summary KPIs for the default period', async () => {
    isAdmin.set(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/dashboard', AdminDashboardComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    const today = todayInOffice();
    const to = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 13);
    const req = http.expectOne(
      (r) =>
        r.url === '/api/admin/dashboard/summary' &&
        r.params.get('from') === formatDate(today) &&
        r.params.get('to') === formatDate(to),
    );
    req.flush({
      from: formatDate(today), to: formatDate(to),
      totalReservations: 8, averageOccupancy: 0.5, cancellations: 2, waitingNow: 3,
    });
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('[data-kpi="reservations"]')!.textContent).toContain('8');
    expect(el.querySelector('[data-kpi="waiting"]')!.textContent).toContain('3');
    expect(el.querySelector('[data-kpi="cancellations"]')!.textContent).toContain('25%');
  });

  it('shows the Дашборд nav link only for Admin', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const nav = () => (fixture.nativeElement as HTMLElement).querySelector('nav')!.textContent!;
    expect(nav()).not.toContain('Дашборд');
    isAdmin.set(true);
    fixture.detectChanges();
    expect(nav()).toContain('Дашборд');
  });
});
