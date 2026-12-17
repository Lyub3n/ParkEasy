import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface ZoneDto {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class ZonesApi {
  private readonly http = inject(HttpClient);

  /** Active zones only, for the filter select. */
  list(): Observable<ZoneDto[]> {
    return this.http.get<ZoneDto[]>('/api/zones').pipe(map((zones) => zones.filter((z) => z.isActive)));
  }
}
