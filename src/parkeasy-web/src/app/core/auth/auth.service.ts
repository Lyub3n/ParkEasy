import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, switchMap, tap, throwError, timer } from 'rxjs';
import { AuthResponse, LoginRequest, RegisterRequest, UserDto } from './auth.models';

const REFRESH_CONFLICT_DELAY_MS = 300;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  // D-01: token and user live only in memory (signals); nothing touches web storage.
  private readonly tokenSignal = signal<string | null>(null);
  private readonly userSignal = signal<UserDto | null>(null);

  readonly accessToken = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.tokenSignal() !== null && this.userSignal() !== null);
  readonly isAdmin = computed(() => this.userSignal()?.role === 'Admin');

  /** Incremented on login/register/logout/clearSession; invalidates in-flight refreshes. */
  private epoch = 0;
  private inflightRefresh: Observable<string | null> | null = null;

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/login', request).pipe(tap((res) => this.establish(res)));
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/register', request).pipe(tap((res) => this.establish(res)));
  }

  logout(): Observable<void> {
    this.epoch++;
    return this.http.post('/api/auth/logout', null).pipe(
      catchError(() => of(null)),
      map(() => undefined),
      finalize(() => this.clearSession()),
    );
  }

  clearSession(): void {
    this.epoch++;
    this.tokenSignal.set(null);
    this.userSignal.set(null);
  }

  /**
   * Single-flight refresh. Emits the access token that is current once the refresh
   * settles (null if the session was cleared meanwhile). A result that arrives after
   * logout/login (epoch changed) is discarded.
   */
  refresh(): Observable<string | null> {
    if (this.inflightRefresh) {
      return this.inflightRefresh;
    }
    const startEpoch = this.epoch;
    const shared: Observable<string | null> = this.callRefresh().pipe(
      tap((res) => {
        if (startEpoch === this.epoch) {
          this.establish(res);
        }
      }),
      map(() => this.tokenSignal()),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 401 && startEpoch === this.epoch) {
          this.clearSession();
        }
        return throwError(() => err);
      }),
      finalize(() => {
        if (this.inflightRefresh === shared) {
          this.inflightRefresh = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.inflightRefresh = shared;
    return shared;
  }

  /** D-02: 200 → authenticated; 401 or network error → guest, never rejects. */
  async restoreSession(): Promise<void> {
    try {
      await firstValueFrom(this.refresh());
    } catch {
      // guest
    }
  }

  private callRefresh(): Observable<AuthResponse> {
    const call = () => this.http.post<AuthResponse>('/api/auth/refresh', null);
    return call().pipe(
      catchError((err: unknown) => {
        // D-04: refresh token was just rotated by a parallel request; retry once.
        if (err instanceof HttpErrorResponse && err.status === 401 && err.error?.code === 'refresh_conflict') {
          return timer(REFRESH_CONFLICT_DELAY_MS).pipe(switchMap(() => call()));
        }
        return throwError(() => err);
      }),
    );
  }

  private establish(res: AuthResponse): void {
    this.epoch++;
    this.tokenSignal.set(res.accessToken);
    this.userSignal.set(res.user);
  }
}
