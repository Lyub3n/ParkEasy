import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SpotDialogComponent } from './spot-dialog.component';
import { ZoneDialogComponent } from './zone-dialog.component';

describe('zone and spot dialogs', () => {
  let http: HttpTestingController;
  let ref: { close: jasmine.Spy };

  function setup<T>(component: new () => T, data: unknown): ComponentFixture<T> {
    ref = { close: jasmine.createSpy('close') };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    return fixture;
  }

  const input = (el: HTMLElement, sel: string) => el.querySelector(sel) as HTMLInputElement;
  function type(fixture: ComponentFixture<unknown>, sel: string, value: string): void {
    const i = input(fixture.nativeElement, sel);
    i.value = value;
    i.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  const submit = (f: ComponentFixture<unknown>) =>
    (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type=submit]')!;

  describe('ZoneDialogComponent', () => {
    it('cannot submit an empty or over-long name, nor a 501-char description', () => {
      const f = setup(ZoneDialogComponent, {});
      expect(submit(f).disabled).toBeTrue();
      type(f, 'input[formControlName=name]', 'x'.repeat(101));
      expect(submit(f).disabled).toBeTrue();
      type(f, 'input[formControlName=name]', 'Зона Б');
      expect(submit(f).disabled).toBeFalse();
      const ta = f.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
      ta.value = 'd'.repeat(501);
      ta.dispatchEvent(new Event('input'));
      f.detectChanges();
      expect(submit(f).disabled).toBeTrue();
      http.verify();
    });

    it('creates with POST, sends one request on double click and closes with the zone', () => {
      const f = setup(ZoneDialogComponent, {});
      type(f, 'input[formControlName=name]', 'Зона Б');
      submit(f).click();
      submit(f).click();
      f.detectChanges();
      const req = http.expectOne('/api/zones');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ name: 'Зона Б', description: null });
      expect(submit(f).disabled).toBeTrue();
      const zone = { id: 'z2', name: 'Зона Б', description: null, isActive: true };
      req.flush(zone);
      expect(ref.close).toHaveBeenCalledOnceWith(zone);
    });

    it('edit mode pre-fills and uses PUT', () => {
      const f = setup(ZoneDialogComponent, { zone: { id: 'z1', name: 'Зона А', description: 'Опис', isActive: true } });
      expect(input(f.nativeElement, 'input[formControlName=name]').value).toBe('Зона А');
      submit(f).click();
      const req = http.expectOne('/api/zones/z1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ name: 'Зона А', description: 'Опис' });
      req.flush({ id: 'z1', name: 'Зона А', description: 'Опис', isActive: true });
    });

    it('shows duplicate_name as a field error, keeps the dialog open, and clears it on edit', async () => {
      const f = setup(ZoneDialogComponent, {});
      type(f, 'input[formControlName=name]', 'Зона А');
      submit(f).click();
      http.expectOne('/api/zones').flush({ code: 'duplicate_name' }, { status: 409, statusText: 'Conflict' });
      f.detectChanges();
      await f.whenStable();
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('mat-error')?.textContent).toContain('Името вече се използва.');
      expect(el.querySelector('[role=alert]')).toBeNull();
      expect(ref.close).not.toHaveBeenCalled();
      expect(submit(f).disabled).toBeTrue();
      type(f, 'input[formControlName=name]', 'Зона В');
      expect(submit(f).disabled).toBeFalse();
    });

    it('shows other errors in a role=alert inside the dialog', () => {
      const f = setup(ZoneDialogComponent, {});
      type(f, 'input[formControlName=name]', 'Зона А');
      submit(f).click();
      http.expectOne('/api/zones').flush({ code: 'validation_error' }, { status: 400, statusText: 'Bad' });
      f.detectChanges();
      expect(f.nativeElement.querySelector('[role=alert]').textContent).toContain('Проверете въведените данни');
      expect(ref.close).not.toHaveBeenCalled();
    });
  });

  describe('SpotDialogComponent', () => {
    it('requires a label of at most 20 chars; checkboxes default to false', () => {
      const f = setup(SpotDialogComponent, { zoneId: 'z1' });
      expect(submit(f).disabled).toBeTrue();
      type(f, 'input[formControlName=label]', 'x'.repeat(21));
      expect(submit(f).disabled).toBeTrue();
      type(f, 'input[formControlName=label]', 'A1');
      expect(submit(f).disabled).toBeFalse();
      submit(f).click();
      const req = http.expectOne('/api/zones/z1/spots');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ label: 'A1', hasEvCharger: false, isAccessible: false });
    });

    it('edit mode uses PUT /api/spots/{id}', () => {
      const spot = { id: 's1', zoneId: 'z1', label: 'A1', hasEvCharger: true, isAccessible: false, isActive: true };
      const f = setup(SpotDialogComponent, { zoneId: 'z1', spot });
      submit(f).click();
      const req = http.expectOne('/api/spots/s1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ label: 'A1', hasEvCharger: true, isAccessible: false });
      req.flush(spot);
      expect(ref.close).toHaveBeenCalledOnceWith(spot);
    });

    it('shows duplicate_name on the label field and stays open', async () => {
      const f = setup(SpotDialogComponent, { zoneId: 'z1' });
      type(f, 'input[formControlName=label]', 'A1');
      submit(f).click();
      submit(f).click();
      http.expectOne('/api/zones/z1/spots').flush({ code: 'duplicate_name' }, { status: 409, statusText: 'Conflict' });
      f.detectChanges();
      await f.whenStable();
      f.detectChanges();
      expect((f.nativeElement as HTMLElement).querySelector('mat-error')?.textContent).toContain('Името вече се използва.');
      expect(ref.close).not.toHaveBeenCalled();
    });
  });
});
