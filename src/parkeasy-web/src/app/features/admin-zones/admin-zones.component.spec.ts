import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { SpotDto, ZoneDto } from '../../core/api/admin-zones.api';
import { AdminZonesComponent } from './admin-zones.component';

describe('AdminZonesComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AdminZonesComponent>;
  let el: HTMLElement;

  const zone = (id: string, name: string, isActive = true): ZoneDto => ({ id, name, description: null, isActive });
  const spot = (id: string, label: string, isActive = true, zoneId = 'z1'): SpotDto => ({
    id,
    zoneId,
    label,
    hasEvCharger: false,
    isAccessible: false,
    isActive,
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  const zonesReq = () => http.expectOne((r) => r.url === '/api/zones' && r.params.get('includeInactive') === 'true');
  const spotsReq = (zoneId: string) =>
    http.expectOne((r) => r.url === `/api/zones/${zoneId}/spots` && r.params.get('includeInactive') === 'true');

  async function boot(zones: ZoneDto[], spots: SpotDto[], selected = zones[0]?.id): Promise<void> {
    fixture = TestBed.createComponent(AdminZonesComponent);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    zonesReq().flush(zones);
    await settle();
    if (selected) {
      spotsReq(selected).flush(spots);
      await settle();
    }
  }

  const button = (root: ParentNode, text: string): HTMLButtonElement | undefined =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(text)) as
      | HTMLButtonElement
      | undefined;
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

  async function waitFor(cond: () => boolean): Promise<void> {
    for (let i = 0; i < 80 && !cond(); i++) {
      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();
    }
    expect(cond()).toBeTrue();
    await settle();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    http.match(() => true);
  });

  it('shows empty states', async () => {
    await boot([], [], undefined);
    expect(el.textContent).toContain('Няма създадени зони.');
  });

  it('shows the empty spots state', async () => {
    await boot([zone('z1', 'Зона А')], []);
    expect(el.textContent).toContain('В тази зона още няма места.');
  });

  it('shows an error state with a retry that reloads', async () => {
    fixture = TestBed.createComponent(AdminZonesComponent);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    zonesReq().flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
    button(el, 'Опитай пак')!.click();
    await settle();
    zonesReq().flush([]);
  });

  it('confirms zone deactivation, sends exactly one POST and reloads', async () => {
    await boot([zone('z1', 'Зона А')], [spot('s1', 'A1')]);
    button(el, 'Деактивирай зоната')!.click();
    await settle();
    expect(overlay().textContent).toContain(
      'Деактивиране на зона Зона А: чакащите за нея ще бъдат отписани и местата ѝ няма да са достъпни.',
    );
    const confirm = button(overlay(), 'Деактивирай')!;
    confirm.click();
    confirm.click();
    await settle();
    const req = http.expectOne('/api/zones/z1/deactivate');
    expect(req.request.method).toBe('POST');
    req.flush(zone('z1', 'Зона А', false));
    // the dialog closes after its exit animation, then both lists reload
    let zoneReload: TestRequest[] = [];
    for (let i = 0; i < 80 && zoneReload.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();
      zoneReload = http.match((r) => r.url === '/api/zones');
    }
    expect(zoneReload.length).toBe(1);
    expect(document.body.textContent).toContain('Зоната е деактивирана.');
  });

  it('409 has_future_reservations shows the red banner and changes nothing; the next action clears it', async () => {
    await boot([zone('z1', 'Зона А')], [spot('s1', 'A1')]);
    button(el, 'Деактивирай зоната')!.click();
    await settle();
    button(overlay(), 'Деактивирай')!.click();
    await settle();
    http
      .expectOne('/api/zones/z1/deactivate')
      .flush({ code: 'has_future_reservations' }, { status: 409, statusText: 'Conflict' });
    await waitFor(() => el.querySelector('.banner-error') !== null);
    const banner = el.querySelector('.banner-error')!;
    expect(banner.getAttribute('role')).toBe('alert');
    expect(banner.textContent).toContain('Не може да се деактивира: има активни бъдещи резервации.');
    expect(document.body.textContent).not.toContain('Зоната е деактивирана.');
    // nothing reloaded, row unchanged
    http.expectNone((r) => r.url.startsWith('/api/zones'));
    expect(el.textContent).toContain('Активно');
    // next action clears it
    button(el, 'Ново място')!.click();
    await settle();
    expect(el.querySelector('.banner-error')).toBeNull();
  });

  it('spot deactivation uses its own confirmation text', async () => {
    await boot([zone('z1', 'Зона А')], [spot('s1', 'A1')]);
    button(el, 'Деактивирай')!; // present
    (el.querySelector('button[aria-label="Деактивирай място A1"]') as HTMLButtonElement).click();
    await settle();
    expect(overlay().textContent).toContain('Деактивиране на място A1: няма да може да се резервира.');
    button(overlay(), 'Назад')!.click();
    await settle();
    http.expectNone((r) => r.method === 'POST');
  });

  it('activating a spot needs no confirmation', async () => {
    await boot([zone('z1', 'Зона А')], [spot('s1', 'A1', false)]);
    expect(el.textContent).toContain('Неактивно');
    (el.querySelector('button[aria-label="Активирай място A1"]') as HTMLButtonElement).click();
    await settle();
    expect(http.expectOne('/api/spots/s1/activate').request.method).toBe('POST');
  });

  it('inactive zone: info banner and per-spot "Недостъпно (зоната е неактивна)"', async () => {
    fixture = TestBed.createComponent(AdminZonesComponent);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    zonesReq().flush([zone('z1', 'Зона А'), zone('z2', 'Зона Б', false)]);
    await settle();
    spotsReq('z1').flush([]);
    await settle();
    // inactive zones are hidden until the toggle is switched on
    expect(el.textContent).not.toContain('Зона Б');
    (el.querySelector('mat-slide-toggle button') as HTMLButtonElement).click();
    await settle();
    expect(el.textContent).toContain('Зона Б');
    const options = Array.from(el.querySelectorAll('mat-list-option'));
    (options.find((o) => o.textContent!.includes('Зона Б')) as HTMLElement).click();
    await settle();
    spotsReq('z2').flush([spot('s9', 'B1', true, 'z2')]);
    await settle();
    expect(el.textContent).toContain('Зоната е неактивна — местата ѝ не са достъпни за резервация.');
    expect(el.textContent).toContain('Недостъпно (зоната е неактивна)');
    expect(button(el, 'Активирай зоната')).toBeDefined();
  });

  it('shows the spinner, not the previous zone spots, when the selected zone changes', async () => {
    await boot([zone('z1', 'Зона А'), zone('z2', 'Зона Б')], [spot('s1', 'СТАРО')]);
    expect(el.textContent).toContain('СТАРО');
    (fixture.componentInstance as unknown as { select(id: string): void }).select('z2');
    await settle();
    expect(el.textContent).toContain('Зона Б');
    expect(el.textContent).not.toContain('СТАРО');
    expect(el.querySelector('mat-spinner')).not.toBeNull();
    spotsReq('z2').flush([spot('s2', 'НОВО', true, 'z2')]);
    await settle();
    expect(el.textContent).toContain('НОВО');
  });

  it('keeps the rows visible while reloading the same zone', async () => {
    await boot([zone('z1', 'Зона А')], [spot('s1', 'СТАРО')]);
    (fixture.componentInstance as unknown as { reloadSpots(): void }).reloadSpots();
    await settle();
    expect(el.textContent).toContain('СТАРО');
    spotsReq('z1').flush([spot('s1', 'СТАРО')]);
  });
});