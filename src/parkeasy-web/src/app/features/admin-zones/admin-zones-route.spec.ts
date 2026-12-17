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
import { AdminZonesComponent } from './admin-zones.component';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

/** Real route table, but the redirect target is a stub so the availability screen is not booted. */
const testRoutes = routes.map((r) => (r.path === 'availability' ? { ...r, loadComponent: () => StubComponent } : r));

describe('/admin/zones route', () => {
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

  it('redirects a non-admin away from /admin/zones', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/zones');
    expect(TestBed.inject(Router).url).toBe('/availability');
    expect(harness.routeNativeElement?.textContent).not.toContain('Зони и места');
  });

  it('lets an admin in and lists zones with includeInactive=true', async () => {
    isAdmin.set(true);
    const harness = await RouterTestingHarness.create();
    const cmp = await harness.navigateByUrl('/admin/zones', AdminZonesComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    const req = http.expectOne((r) => r.url === '/api/zones' && r.params.get('includeInactive') === 'true');
    req.flush([{ id: 'z1', name: 'Зона А', description: null, isActive: true }]);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    http
      .expectOne((r) => r.url === '/api/zones/z1/spots')
      .flush([{ id: 's1', zoneId: 'z1', label: 'A1', hasEvCharger: false, isAccessible: false, isActive: true }]);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const text = (harness.routeNativeElement as HTMLElement).textContent!;
    expect(cmp).toBeTruthy();
    expect(text).toContain('Зона А');
    expect(text).toContain('A1');
  });

  it('shows the Зони nav link only for Admin', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const nav = () => (fixture.nativeElement as HTMLElement).querySelector('nav')!.textContent!;
    expect(nav()).not.toContain('Зони');
    isAdmin.set(true);
    fixture.detectChanges();
    expect(nav()).toContain('Зони');
  });
});
