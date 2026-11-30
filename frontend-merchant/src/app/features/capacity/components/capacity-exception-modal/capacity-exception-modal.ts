import { Component, computed, DestroyRef, effect, inject, input, signal, output } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matCloseOutline,
  matCalendarTodayOutline,
  matErrorOutline,
  matCheckOutline,
} from '@ng-icons/material-symbols/outline';
import {
  CapacityException,
  CreateCapacityExceptionRequest,
  UpdateCapacityExceptionRequest,
} from '../../../../core/models/capacity.models';
import { TimeRangePicker } from '../../../../shared/components/time-range-picker/time-range-picker';
import { findOverlappingException, formatTimeRange } from '../../utils/capacity-overlap.utils';

@Component({
  imports: [ReactiveFormsModule, NgIcon, TimeRangePicker],
  providers: [
    provideIcons({
      matCloseOutline,
      matCalendarTodayOutline,
      matErrorOutline,
      matCheckOutline,
    }),
  ],
  selector: 'app-capacity-exception-modal',
  styleUrl: './capacity-exception-modal.css',
  templateUrl: './capacity-exception-modal.html',
})
export class CapacityExceptionModal {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly isOpen = input<boolean>(false);
  readonly isSubmitting = input<boolean>(false);
  readonly exceptionToEdit = input<CapacityException | null>(null);
  readonly existingExceptions = input<CapacityException[]>([]);
  readonly serverError = input<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly isClosing = signal<boolean>(false);

  readonly closeModal = output<void>();
  readonly clearServerError = output<void>();
  readonly saveException = output<{
    request: CreateCapacityExceptionRequest | UpdateCapacityExceptionRequest;
    id?: string;
  }>();

  readonly minDate: string = this.getTodayDateString();

  readonly form: FormGroup = this.fb.group({
    serviceDate: [this.minDate, [Validators.required]],
    isAllDay: [true],
    startTime: ['09:00'],
    endTime: ['14:00'],
    exceptionCapacity: [0, [Validators.required, Validators.min(0)]],
    reason: [''],
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.value,
  });

  readonly overlapError = computed<string | null>(() => {
    const val = this.formValue();
    const serviceDate = val?.serviceDate as string | null;
    if (!serviceDate) {
      return null;
    }
    const isAllDay = Boolean(val?.isAllDay);
    const startTime = isAllDay ? null : ((val?.startTime as string | null) ?? null);
    const endTime = isAllDay ? null : ((val?.endTime as string | null) ?? null);
    if (!isAllDay && (!startTime || !endTime || startTime >= endTime)) {
      return null;
    }
    const conflict = findOverlappingException(
      { serviceDate, startTime, endTime },
      this.existingExceptions(),
      this.exceptionToEdit()?.id,
    );
    if (!conflict) {
      return null;
    }
    if (!conflict.startTime && !conflict.endTime) {
      return conflict.exceptionCapacity === 0
        ? 'Ya existe un cierre de día completo activo para esta fecha.'
        : 'Ya existe una excepción de todo el día activa para esta fecha.';
    }
    return `Esta excepción se cruza con otra activa existente (${formatTimeRange(conflict.startTime, conflict.endTime)}).`;
  });

  readonly displayedError = computed<string | null>(
    () => this.errorMessage() || this.overlapError() || this.serverError(),
  );

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.errorMessage.set(null);
      if (this.serverError()) {
        this.clearServerError.emit();
      }
    });

    effect(() => {
      const exc = this.exceptionToEdit();
      if (exc) {
        const isAllDay = !exc.startTime && !exc.endTime;
        this.form.patchValue({
          serviceDate: exc.serviceDate,
          isAllDay,
          startTime: exc.startTime ? exc.startTime.substring(0, 5) : '09:00',
          endTime: exc.endTime ? exc.endTime.substring(0, 5) : '14:00',
          exceptionCapacity: exc.exceptionCapacity,
          reason: exc.reason || '',
        });
      } else {
        this.form.reset({
          serviceDate: this.minDate,
          isAllDay: true,
          startTime: '09:00',
          endTime: '14:00',
          exceptionCapacity: 0,
          reason: '',
        });
      }
      this.errorMessage.set(null);
    });
  }

  handleClose(): void {
    if (this.isClosing()) return;
    this.isClosing.set(true);
    setTimeout(() => {
      this.isClosing.set(false);
      this.closeModal.emit();
    }, 200);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { serviceDate, isAllDay, startTime, endTime, exceptionCapacity, reason } =
      this.form.value;

    if (!isAllDay && startTime >= endTime) {
      this.errorMessage.set('La hora de inicio debe ser menor que la hora de fin.');
      return;
    }

    if (this.overlapError()) {
      return;
    }

    this.errorMessage.set(null);

    const payload: CreateCapacityExceptionRequest = {
      serviceDate,
      startTime: isAllDay ? null : startTime.length === 5 ? `${startTime}:00` : startTime,
      endTime: isAllDay ? null : endTime.length === 5 ? `${endTime}:00` : endTime,
      exceptionCapacity: Number(exceptionCapacity),
      reason: reason ? reason.trim() : null,
    };

    this.saveException.emit({
      request: payload,
      id: this.exceptionToEdit()?.id,
    });
  }

  resetForm(): void {
    this.errorMessage.set(null);
    this.form.reset({
      serviceDate: this.minDate,
      isAllDay: true,
      startTime: '09:00',
      endTime: '14:00',
      exceptionCapacity: 0,
      reason: '',
    });
  }

  private getTodayDateString(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
