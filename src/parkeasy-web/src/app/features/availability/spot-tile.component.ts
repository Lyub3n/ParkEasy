import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SpotAvailability, SpotState } from '../../core/api/availability.models';

const STATE_META: Record<SpotState, { text: string; icon: string }> = {
  free: { text: 'Свободно', icon: 'check_circle' },
  taken: { text: 'Заето', icon: 'block' },
  mine: { text: 'Моя', icon: 'person' },
  offered: { text: 'Предложено', icon: 'schedule' },
};

/** Stateless, view-only tile (D-12). Phase 5 projects its actions into the slot. */
@Component({
  selector: 'app-spot-tile',
  imports: [MatIconModule],
  host: { role: 'listitem', '[attr.aria-label]': 'ariaLabel()', '[class]': '"tile state-" + spot().state' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      background: var(--color-surface, #fff);
      border: 1px solid var(--color-border, #e0e3ec);
      border-radius: var(--radius-md, 8px);
      border-left-width: 4px;
    }
    :host(.state-taken) { background: #f1f2f6; color: #4a5160; }
    :host(.state-mine) { border-left-color: #009688; }
    :host(.state-offered) { background: #fff4d6; }
    .no { font-size: 1.25rem; font-weight: 600; line-height: 1.2; }
    .row { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 0.875rem; padding: 2px 8px; border-radius: 12px;
      background: #eceef4; color: #1d2433;
    }
    .chip mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .chip.free { background: #e3f4e4; color: #2e7d32; }
    .chip.mine { background: #009688; color: #fff; }
    .chip.offered { background: #fde7a8; color: #7a4b00; }
  `,
  template: `
    <span class="no">{{ spot().label }}</span>
    <div class="row">
      <span class="chip" [class]="'chip ' + spot().state">
        <mat-icon aria-hidden="true">{{ meta().icon }}</mat-icon>{{ meta().text }}
      </span>
      @if (spot().hasEvCharger) {
        <span class="chip" aria-label="Зарядна станция"><mat-icon aria-hidden="true">bolt</mat-icon></span>
      }
      @if (spot().isAccessible) {
        <span class="chip" aria-label="Достъпно място"><mat-icon aria-hidden="true">accessible</mat-icon></span>
      }
    </div>
    <ng-content />
  `,
})
export class SpotTileComponent {
  readonly spot = input.required<SpotAvailability>();
  protected readonly meta = computed(() => STATE_META[this.spot().state]);
  protected readonly ariaLabel = computed(() => {
    const s = this.spot();
    return `Място ${s.label}, ${this.meta().text.toLowerCase()}${s.hasEvCharger ? ', зарядна' : ''}${s.isAccessible ? ', достъпно' : ''}`;
  });
}
