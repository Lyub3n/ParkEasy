import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { JoinWaitlistRequest, WaitlistEntry } from './waitlist.models';

@Injectable({ providedIn: 'root' })
export class WaitlistApi {
  private readonly http = inject(HttpClient);

  join(request: JoinWaitlistRequest): Observable<WaitlistEntry> {
    return this.http.post<WaitlistEntry>('/api/waitlist', request);
  }

  mine(): Observable<WaitlistEntry[]> {
    return this.http.get<WaitlistEntry[]>('/api/waitlist/mine');
  }

  leave(id: string): Observable<void> {
    return this.http.delete<void>(`/api/waitlist/${id}`);
  }
}
