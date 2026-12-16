import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatToolbarModule } from '@angular/material/toolbar';

@Component({
  imports: [MatToolbarModule, MatCardModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly http = inject(HttpClient);

  protected readonly health = signal<'loading' | 'OK' | 'unavailable'>('loading');

  constructor() {
    this.http.get('/health').subscribe({
      next: () => this.health.set('OK'),
      error: () => this.health.set('unavailable'),
    });
  }
}
