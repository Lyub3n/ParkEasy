/** Share of cancelled reservations, or null (rendered "-") when there are none (D-14). */
export function cancellationRate(cancellations: number, total: number): number | null {
  return total > 0 ? cancellations / total : null;
}
