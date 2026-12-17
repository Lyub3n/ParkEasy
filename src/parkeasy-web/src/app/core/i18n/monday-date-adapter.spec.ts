import { TestBed } from '@angular/core/testing';
import { DateAdapter, MAT_DATE_LOCALE, NativeDateAdapter } from '@angular/material/core';
import { MondayNativeDateAdapter } from './monday-date-adapter';

describe('MondayNativeDateAdapter', () => {
  function adapterFor(locale: string): MondayNativeDateAdapter {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DATE_LOCALE, useValue: locale },
        { provide: DateAdapter, useClass: MondayNativeDateAdapter },
      ],
    });
    return TestBed.inject(DateAdapter) as MondayNativeDateAdapter;
  }

  it('starts the week on Monday for bg and for en-US', () => {
    expect(adapterFor('bg').getFirstDayOfWeek()).toBe(1);
    TestBed.resetTestingModule();
    expect(adapterFor('en-US').getFirstDayOfWeek()).toBe(1);
  });

  it('is still a NativeDateAdapter with locale-aware names', () => {
    const adapter = adapterFor('bg');
    expect(adapter instanceof NativeDateAdapter).toBeTrue();
    expect(adapter.getDayOfWeekNames('long').length).toBe(7);
  });
});
