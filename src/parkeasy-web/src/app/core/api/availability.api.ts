import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Availability, AvailabilityQuery } from './availability.models';

@Injectable({ providedIn: 'root' })
export class AvailabilityApi {
  private readonly http = inject(HttpClient);

  get(query: AvailabilityQuery): Observable<Availability> {
    let params = new HttpParams().set('date', query.date);
    if (query.zoneId) {
      params = params.set('zoneId', query.zoneId);
    }
    if (query.hasEvCharger) {
      params = params.set('hasEvCharger', 'true');
    }
    if (query.isAccessible) {
      params = params.set('isAccessible', 'true');
    }
    return this.http.get<Availability>('/api/availability', { params });
  }
}
