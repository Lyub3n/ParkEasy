import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Reservation } from '../../core/api/reservations.models';
import { HistorySectionComponent } from './history-section.component';

const row = (id: string, status: Reservation['status'] = 'Cancelled'): Reservation => ({
  id,
  spotId: 's',
  spotLabel: '7',
  zoneId: 'z',
  zoneName: 'Зона А',
  date: '2026-12-10',
  status,
  source: 'Direct',
  offerExpiresAt: null,
});

describe('HistorySectionComponent', () => {
  let http: HttpTestingController;

  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HistorySectionComponent);
    fixture.detectChanges();
    return fixture;
  }

  const histReqs = () => http.match((r) => r.url === '/api/reservations/mine');

  it('requests view=history with pageSize=10 and the page index', async () => {
    const fixture = setup();
    await fixture.whenStable();
    const [first] = histReqs();
    expect(first.request.params.get('view')).toBe('history');
    expect(first.request.params.get('pageSize')).toBe('10');
    expect(first.request.params.get('page')).toBe('1');
    first.flush({ items: [row('a')], page: 1, pageSize: 10, total: 12 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Отказана');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Cancelled');

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.mat-mdc-paginator-navigation-next')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const [second] = histReqs();
    expect(second.request.params.get('page')).toBe('2');
    second.flush({ items: [row('b', 'Expired')], page: 2, pageSize: 10, total: 12 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Изтекла оферта');
  });

  it('shows the empty copy', async () => {
    const fixture = setup();
    await fixture.whenStable();
    histReqs()[0].flush({ items: [], page: 1, pageSize: 10, total: 0 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Все още няма история.');
  });

  it('shows an error and recovers on retry', async () => {
    const fixture = setup();
    await fixture.whenStable();
    histReqs()[0].flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Опитай пак');
    el.querySelector<HTMLElement>('button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    histReqs()[0].flush({ items: [row('a')], page: 1, pageSize: 10, total: 1 });
    fixture.detectChanges();
    expect(el.textContent).toContain('Отказана');
    expect(el.textContent).not.toContain('Опитай пак');
  });

  it('re-requests when the refresh trigger changes', async () => {
    const fixture = setup();
    await fixture.whenStable();
    histReqs()[0].flush({ items: [], page: 1, pageSize: 10, total: 0 });
    fixture.componentRef.setInput('refreshTrigger', 1);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(histReqs().length).toBe(1);
  });
});
