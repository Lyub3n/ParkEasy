import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/** D-14: weeks start on Monday regardless of the browser locale. */
@Injectable()
export class MondayNativeDateAdapter extends NativeDateAdapter {
  override getFirstDayOfWeek(): number {
    return 1;
  }
}
