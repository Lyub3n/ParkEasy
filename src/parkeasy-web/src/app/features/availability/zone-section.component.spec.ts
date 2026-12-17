import { TestBed } from '@angular/core/testing';
import { ZoneAvailability } from '../../core/api/availability.models';
import { ZoneSectionComponent } from './zone-section.component';

function render(zone: ZoneAvailability): HTMLElement {
  const fixture = TestBed.createComponent(ZoneSectionComponent);
  fixture.componentRef.setInput('zone', zone);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const zone = (over: Partial<ZoneAvailability>): ZoneAvailability => ({
  zoneId: 'z1',
  zoneName: 'Зона А',
  free: 1,
  total: 2,
  canWaitlist: false,
  spots: [],
  ...over,
});

describe('ZoneSectionComponent', () => {
  it('total=0 shows "Няма места" with no bar, NaN/Infinity or "Пълна"', () => {
    const el = render(zone({ free: 0, total: 0 }));
    expect(el.textContent).toContain('Няма места');
    expect(el.querySelector('mat-progress-bar')).toBeNull();
    expect(el.textContent).not.toContain('Пълна');
    expect(el.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('free=0 with total>0 shows "Пълна" and 0/N counter', () => {
    const el = render(zone({ free: 0, total: 3 }));
    expect(el.textContent).toContain('Пълна');
    expect(el.textContent).toContain('0/3 свободни');
    expect(el.querySelector('mat-progress-bar')).not.toBeNull();
  });

  it('partially free zone has no "Пълна" chip and renders tiles', () => {
    const el = render(
      zone({
        spots: [{ id: 's1', label: '12', hasEvCharger: true, isAccessible: false, state: 'free' }],
      }),
    );
    expect(el.textContent).not.toContain('Пълна');
    expect(el.querySelector('[role="listitem"]')?.getAttribute('aria-label')).toBe('Място 12, свободно, зарядна');
    expect(el.querySelector('button')?.textContent).toContain('Резервирай'); // Phase 5: free tiles carry the reserve action
  });
});
