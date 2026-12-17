import { Component } from '@angular/core';
import { signal } from '@angular/core';
import { HistorySectionComponent } from './history-section.component';

@Component({
  selector: 'app-my-reservations',
  imports: [HistorySectionComponent],
  styles: `
    :host { display: block; }
    h1 { font-size: 1.75rem; font-weight: 600; margin: 0 0 16px; }
    h2 { font-size: 1.25rem; font-weight: 600; margin: 24px 0 8px; }
  `,
  template: `
    <h1>Моите резервации</h1>
    <h2>История</h2>
    <app-history-section [refreshTrigger]="historyTick()" />
  `,
})
export class MyReservationsComponent {
  protected readonly historyTick = signal(0);
}
