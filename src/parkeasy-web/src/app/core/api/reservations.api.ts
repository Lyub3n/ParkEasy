import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { MineQuery, PagedResult, Reservation } from './reservations.models';

@Injectable({ providedIn: 'root' })
export class ReservationsApi {
  private readonly http = inject(HttpClient);

  create(spotId: string, date: string): Observable<Reservation> {
    return this.http.post<Reservation>('/api/reservations', { spotId, date });
  }

  cancel(id: string): Observable<void> {
    return this.http.delete<void>(`/api/reservations/${id}`);
  }

  accept(id: string): Observable<Reservation> {
    return this.http.post<Reservation>(`/api/reservations/${id}/accept`, {});
  }

  decline(id: string): Observable<void> {
    return this.http.post<void>(`/api/reservations/${id}/decline`, {});
  }

  mine(query: MineQuery = {}): Observable<PagedResult<Reservation>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<PagedResult<Reservation>>('/api/reservations/mine', { params });
  }
}
