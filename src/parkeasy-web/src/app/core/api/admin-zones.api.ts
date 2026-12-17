import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ZoneDto } from './zones.api';

export type { ZoneDto };

export interface SpotDto {
  id: string;
  zoneId: string;
  label: string;
  hasEvCharger: boolean;
  isAccessible: boolean;
  isActive: boolean;
}

export interface ZoneInput {
  name: string;
  description: string | null;
}

export interface SpotInput {
  label: string;
  hasEvCharger: boolean;
  isAccessible: boolean;
}

/** Admin-only zone and spot management client (D-17..D-19). */
@Injectable({ providedIn: 'root' })
export class AdminZonesApi {
  private readonly http = inject(HttpClient);

  listZones(includeInactive: boolean): Observable<ZoneDto[]> {
    const params = new HttpParams().set('includeInactive', includeInactive);
    return this.http.get<ZoneDto[]>('/api/zones', { params });
  }

  listSpots(zoneId: string, includeInactive = true): Observable<SpotDto[]> {
    const params = new HttpParams().set('includeInactive', includeInactive);
    return this.http.get<SpotDto[]>(`/api/zones/${zoneId}/spots`, { params });
  }

  createZone(body: ZoneInput): Observable<ZoneDto> {
    return this.http.post<ZoneDto>('/api/zones', body);
  }

  updateZone(id: string, body: ZoneInput): Observable<ZoneDto> {
    return this.http.put<ZoneDto>(`/api/zones/${id}`, body);
  }

  setZoneActive(id: string, active: boolean): Observable<ZoneDto> {
    return this.http.post<ZoneDto>(`/api/zones/${id}/${active ? 'activate' : 'deactivate'}`, {});
  }

  createSpot(zoneId: string, body: SpotInput): Observable<SpotDto> {
    return this.http.post<SpotDto>(`/api/zones/${zoneId}/spots`, body);
  }

  updateSpot(id: string, body: SpotInput): Observable<SpotDto> {
    return this.http.put<SpotDto>(`/api/spots/${id}`, body);
  }

  setSpotActive(id: string, active: boolean): Observable<SpotDto> {
    return this.http.post<SpotDto>(`/api/spots/${id}/${active ? 'activate' : 'deactivate'}`, {});
  }
}
