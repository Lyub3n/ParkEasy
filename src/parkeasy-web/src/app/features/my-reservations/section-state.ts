import { Observable, catchError, map, of, scan, startWith, switchMap } from 'rxjs';
import { translateError } from '../../core/api/error-messages';

export interface SectionState<T> {
  pending: boolean;
  data: T | null;
  error: string | null;
}

export const INITIAL_SECTION: SectionState<never> = { pending: true, data: null, error: null };

/**
 * Per-section loading state (D-12). Errors are caught inside the inner pipe so the outer
 * stream survives and a later trigger (retry/refresh) fetches again. The previous data
 * stays visible while a reload is in flight.
 */
export function sectionState<T>(trigger$: Observable<unknown>, fetch: () => Observable<T>): Observable<SectionState<T>> {
  return trigger$.pipe(
    switchMap(() =>
      fetch().pipe(
        map((data): Partial<SectionState<T>> => ({ pending: false, data, error: null })),
        catchError((err: unknown) =>
          of<Partial<SectionState<T>>>({ pending: false, data: null, error: translateError(err).message }),
        ),
        startWith<Partial<SectionState<T>>>({ pending: true, error: null }),
      ),
    ),
    scan((acc: SectionState<T>, patch: Partial<SectionState<T>>): SectionState<T> => ({ ...acc, ...patch }), {
      ...INITIAL_SECTION,
    } as SectionState<T>),
  );
}
