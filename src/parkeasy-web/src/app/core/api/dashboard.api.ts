import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DashboardSummary, OccupancyPoint, TopUser } from './dashboard.models';

/** Admin-only dashboard client (DASH-01..03); from/to are yyyy-MM-dd. */
@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);

  summary(from: string, to: string): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>('/api/admin/dashboard/summary', { params: this.range(from, to) });
  }

  occupancy(from: string, to: string): Observable<OccupancyPoint[]> {
    return this.http.get<OccupancyPoint[]>('/api/admin/dashboard/occupancy', { params: this.range(from, to) });
  }

  topUsers(from: string, to: string, take = 10): Observable<TopUser[]> {
    return this.http.get<TopUser[]>('/api/admin/dashboard/top-users', {
      params: this.range(from, to).set('take', take),
    });
  }

  private range(from: string, to: string): HttpParams {
    return new HttpParams().set('from', from).set('to', to);
  }
}
