import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CapacitySlotModal } from './capacity-slot-modal';

describe('CapacitySlotModal', () => {
  let component: CapacitySlotModal;
  let fixture: ComponentFixture<CapacitySlotModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CapacitySlotModal],
    }).compileComponents();

    fixture = TestBed.createComponent(CapacitySlotModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('debe inicializar el formulario con valores por defecto', () => {
    expect(component.form.get('startTime')?.value).toBe('09:00');
    expect(component.form.get('endTime')?.value).toBe('14:00');
    expect(component.form.get('maxCapacity')?.value).toBe(10);
  });

  it('debe emitir saveSlot al enviar formulario válido en modo creación', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('dayOfWeek', 2);
    fixture.componentRef.setInput('slotToEdit', null);
    fixture.detectChanges();

    component.form.patchValue({
      startTime: '10:00',
      endTime: '15:00',
      maxCapacity: 15,
    });

    let emitted: any = null;
    component.saveSlot.subscribe((val) => {
      emitted = val;
    });

    component.onSubmit();

    expect(emitted).toBeTruthy();
    expect(emitted.id).toBeUndefined();
    expect(emitted.request.dayOfWeek).toBe(2);
    expect(emitted.request.startTime).toBe('10:00:00');
    expect(emitted.request.endTime).toBe('15:00:00');
    expect(emitted.request.maxCapacity).toBe(15);
  });

  it('debe precargar datos y emitir id en modo edición', () => {
    const mockSlot: any = {
      id: 'cfg-123',
      dayOfWeek: 2,
      startTime: '11:00:00',
      endTime: '16:00:00',
      maxCapacity: 20,
      status: 'ACTIVE',
    };

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('dayOfWeek', 2);
    fixture.componentRef.setInput('slotToEdit', mockSlot);
    fixture.detectChanges();

    expect(component.form.get('startTime')?.value).toBe('11:00');
    expect(component.form.get('endTime')?.value).toBe('16:00');
    expect(component.form.get('maxCapacity')?.value).toBe(20);

    let emitted: any = null;
    component.saveSlot.subscribe((val) => {
      emitted = val;
    });

    component.onSubmit();

    expect(emitted).toBeTruthy();
    expect(emitted.id).toBe('cfg-123');
    expect(emitted.request.maxCapacity).toBe(20);
  });

  it('debe validar horario inicio < fin', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.form.patchValue({
      startTime: '16:00',
      endTime: '12:00',
      maxCapacity: 10,
    });

    component.onSubmit();
    expect(component.errorMessage()).toBe('La hora de inicio debe ser menor que la hora de fin.');
  });

  it('debe detectar solapamiento anticipado y permitir franjas contiguas', () => {
    const existing: any[] = [
      {
        id: 'slot-1',
        dayOfWeek: 1,
        startTime: '09:00:00',
        endTime: '12:00:00',
        maxCapacity: 10,
        status: 'ACTIVE',
      },
    ];

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('dayOfWeek', 1);
    fixture.componentRef.setInput('existingSlots', existing);
    fixture.detectChanges();

    // Solapamiento 11:00 - 13:00
    component.form.patchValue({ startTime: '11:00', endTime: '13:00', maxCapacity: 10 });
    fixture.detectChanges();
    expect(component.overlapError()).toContain('09:00 - 12:00');

    // Contigua 12:00 - 15:00 permitida
    component.form.patchValue({ startTime: '12:00', endTime: '15:00', maxCapacity: 10 });
    fixture.detectChanges();
    expect(component.overlapError()).toBeNull();
  });

  it('debe mostrar serverError cuando backend responde 409', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('serverError', 'Conflicto concurrente 409');
    fixture.detectChanges();

    expect(component.displayedError()).toBe('Conflicto concurrente 409');
  });
});
