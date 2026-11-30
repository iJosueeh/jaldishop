import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAlarmOutline,
  matShoppingBagOutline,
  matPauseCircleOutline,
  matPlayCircleOutline,
  matCalendarTodayOutline,
  matAddOutline,
  matEditOutline,
  matDeleteOutline,
} from '@ng-icons/material-symbols/outline';
import { CapacityConfiguration } from '../../../../core/models/capacity.models';
import { SkeletonCardGridComponent } from '../../../../shared/components/skeleton-loader';

@Component({
  imports: [NgIcon, SkeletonCardGridComponent],
  providers: [
    provideIcons({
      matAlarmOutline,
      matShoppingBagOutline,
      matPauseCircleOutline,
      matPlayCircleOutline,
      matCalendarTodayOutline,
      matAddOutline,
      matEditOutline,
      matDeleteOutline,
    }),
  ],
  selector: 'app-capacity-slots-list',
  styleUrl: './capacity-slots-list.css',
  templateUrl: './capacity-slots-list.html',
})
export class CapacitySlotsList {
  readonly slots = input.required<CapacityConfiguration[]>();
  readonly dayLabel = input.required<string>();
  readonly isLoading = input.required<boolean>();

  readonly toggleStatus = output<CapacityConfiguration>();
  readonly editSlot = output<CapacityConfiguration>();
  readonly deleteSlot = output<CapacityConfiguration>();
  readonly createSlot = output<void>();
}
