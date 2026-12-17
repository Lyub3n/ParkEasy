import { TestBed } from '@angular/core/testing';
import { OccupancyChartComponent } from './occupancy-chart.component';

describe('OccupancyChartComponent', () => {
  function render(count: number): HTMLElement {
    const fixture = TestBed.createComponent(OccupancyChartComponent);
    const days = Array.from({ length: count }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      value: i % 2 ? 0.5 : null,
    }));
    fixture.componentRef.setInput('days', days);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('has a vertical axis with 100% on top and 0% at the bottom', () => {
    const el = render(7);
    const labels = Array.from(el.querySelectorAll('.y-axis span')).map((s) => s.textContent!.trim());
    expect(labels).toEqual(['100%', '0%']);
  });

  it('shows a dd.MM label under every column for 7 days', () => {
    const el = render(7);
    const labels = Array.from(el.querySelectorAll('.x-label')).map((s) => s.textContent!.trim());
    expect(labels.length).toBe(7);
    expect(labels[0]).toBe('01.12');
  });

  it('shows only some labels for 30 days but keeps the data table', () => {
    const el = render(30);
    const shown = Array.from(el.querySelectorAll('.x-label')).filter((s) => s.textContent!.trim() !== '');
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThanOrEqual(8);
    expect(el.querySelectorAll('table tbody tr').length).toBe(30);
  });
});
