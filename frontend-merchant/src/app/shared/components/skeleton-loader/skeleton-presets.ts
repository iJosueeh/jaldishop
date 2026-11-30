import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SkeletonBlockComponent } from './skeleton-block';

export type SkeletonCardVariant = 'order' | 'product' | 'merchant' | 'kpi' | 'slot' | 'exception';

@Component({
  selector: 'app-skeleton-table',
  imports: [SkeletonBlockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="skeleton-container w-full p-5 sm:p-6 space-y-4"
      role="status"
      aria-busy="true"
      [attr.aria-label]="label()"
    >
      <span class="sr-only">{{ label() }}</span>
      @for (row of rowItems(); track row) {
        <div class="flex items-center justify-between gap-4 py-1" aria-hidden="true">
          <div class="flex items-center gap-3 w-1/3 min-w-0">
            @if (showAvatar()) {
              <app-skeleton-block
                [variant]="avatarRounded() === 'full' ? 'circle' : 'rect'"
                widthClass="w-10 shrink-0"
                heightClass="h-10"
                [roundedClass]="avatarRounded() === 'full' ? 'rounded-full' : 'rounded-xl'"
              />
            }
            <div class="space-y-2 flex-1 min-w-0">
              <app-skeleton-block widthClass="w-3/4" heightClass="h-4" />
              <app-skeleton-block widthClass="w-1/2" heightClass="h-3" />
            </div>
          </div>
          <app-skeleton-block variant="pill" widthClass="w-20" heightClass="h-6" />
          <app-skeleton-block widthClass="w-24 hidden sm:block" heightClass="h-4" />
          <app-skeleton-block widthClass="w-20 hidden md:block" heightClass="h-4" />
          <app-skeleton-block variant="rect" widthClass="w-24" heightClass="h-8" roundedClass="rounded-xl" />
        </div>
      }
    </div>
  `,
})
export class SkeletonTableComponent {
  readonly rows = input<number>(5);
  readonly showAvatar = input<boolean>(true);
  readonly avatarRounded = input<'full' | 'xl'>('xl');
  readonly label = input<string>('Cargando registros...');

  readonly rowItems = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
}

@Component({
  selector: 'app-skeleton-card-grid',
  imports: [SkeletonBlockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="skeleton-container"
      [class]="gridClass()"
      role="status"
      aria-busy="true"
      [attr.aria-label]="label()"
    >
      <span class="sr-only">{{ label() }}</span>
      @for (item of cardItems(); track item) {
        @switch (variant()) {
          @case ('product') {
            <div
              class="flex flex-col bg-surface-container-lowest rounded-xl border border-outline-variant/30 overflow-hidden"
              aria-hidden="true"
            >
              <app-skeleton-block
                variant="rect"
                widthClass="w-full"
                heightClass="h-48 sm:h-52"
                roundedClass="rounded-none"
              />
              <div class="p-4 flex flex-col gap-3">
                <div class="flex items-center justify-between gap-2">
                  <app-skeleton-block widthClass="w-2/3" heightClass="h-5" />
                  <app-skeleton-block widthClass="w-16" heightClass="h-5" />
                </div>
                <app-skeleton-block widthClass="w-full" heightClass="h-3.5" />
                <app-skeleton-block variant="rect" widthClass="w-full" heightClass="h-8" roundedClass="rounded-lg" />
                <div class="flex items-center justify-between pt-2 border-t border-outline-variant/15">
                  <app-skeleton-block widthClass="w-24" heightClass="h-4" />
                  <div class="flex gap-1">
                    <app-skeleton-block variant="rect" widthClass="w-7" heightClass="h-7" roundedClass="rounded-lg" />
                    <app-skeleton-block variant="rect" widthClass="w-7" heightClass="h-7" roundedClass="rounded-lg" />
                  </div>
                </div>
              </div>
            </div>
          }
          @case ('order') {
            <div
              class="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 space-y-4 shadow-2xs"
              aria-hidden="true"
            >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-3">
                  <app-skeleton-block variant="rect" widthClass="w-10" heightClass="h-10" roundedClass="rounded-xl" />
                  <div class="space-y-1.5">
                    <app-skeleton-block widthClass="w-28" heightClass="h-4" />
                    <app-skeleton-block widthClass="w-20" heightClass="h-3" />
                  </div>
                </div>
                <app-skeleton-block variant="pill" widthClass="w-24" heightClass="h-6" />
              </div>
              <app-skeleton-block variant="rect" widthClass="w-full" heightClass="h-12" roundedClass="rounded-xl" />
              <div class="flex items-center justify-between pt-2 border-t border-outline-variant/20">
                <app-skeleton-block widthClass="w-20" heightClass="h-5" />
                <app-skeleton-block variant="rect" widthClass="w-32" heightClass="h-8" roundedClass="rounded-xl" />
              </div>
            </div>
          }
          @case ('merchant') {
            <div
              class="p-4 sm:p-5 rounded-3xl bg-surface-container-lowest border border-outline-variant/30 shadow-2xs flex flex-col justify-between gap-4"
              aria-hidden="true"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 flex-1 min-w-0">
                  <app-skeleton-block variant="rect" widthClass="w-10 shrink-0" heightClass="h-10" roundedClass="rounded-2xl" />
                  <div class="space-y-2 flex-1">
                    <app-skeleton-block widthClass="w-3/4" heightClass="h-4" />
                    <app-skeleton-block widthClass="w-1/2" heightClass="h-3" />
                  </div>
                </div>
                <app-skeleton-block variant="pill" widthClass="w-16" heightClass="h-5" />
              </div>
              <app-skeleton-block variant="rect" widthClass="w-full" heightClass="h-14" roundedClass="rounded-2xl" />
              <div class="flex items-center justify-between pt-2 border-t border-outline-variant/20">
                <app-skeleton-block widthClass="w-24" heightClass="h-3.5" />
                <app-skeleton-block variant="rect" widthClass="w-20" heightClass="h-7" roundedClass="rounded-xl" />
              </div>
            </div>
          }
          @case ('kpi') {
            <div
              class="p-4 sm:p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 shadow-2xs flex flex-col justify-between gap-3"
              aria-hidden="true"
            >
              <div class="flex items-center justify-between">
                <app-skeleton-block widthClass="w-28" heightClass="h-3" />
                <app-skeleton-block variant="rect" widthClass="w-8" heightClass="h-8" roundedClass="rounded-lg" />
              </div>
              <app-skeleton-block widthClass="w-24" heightClass="h-8" />
              <app-skeleton-block widthClass="w-40" heightClass="h-3" />
            </div>
          }
          @case ('slot') {
            <div
              class="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 flex flex-col gap-4"
              aria-hidden="true"
            >
              <app-skeleton-block widthClass="w-1/3" heightClass="h-4" />
              <app-skeleton-block widthClass="w-2/3" heightClass="h-8" />
              <app-skeleton-block widthClass="w-full" heightClass="h-8" />
            </div>
          }
          @case ('exception') {
            <div
              class="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/20 flex flex-col gap-3"
              aria-hidden="true"
            >
              <div class="flex items-center justify-between">
                <app-skeleton-block widthClass="w-28" heightClass="h-5" />
                <app-skeleton-block variant="pill" widthClass="w-16" heightClass="h-5" />
              </div>
              <app-skeleton-block widthClass="w-48" heightClass="h-4" />
              <app-skeleton-block widthClass="w-36" heightClass="h-3" />
            </div>
          }
        }
      }
    </div>
  `,
})
export class SkeletonCardGridComponent {
  readonly count = input<number>(4);
  readonly variant = input<SkeletonCardVariant>('order');
  readonly gridClass = input<string>('grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4');
  readonly label = input<string>('Cargando elementos...');

  readonly cardItems = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}

@Component({
  selector: 'app-skeleton-drawer',
  imports: [SkeletonBlockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="skeleton-container p-4 sm:p-5 space-y-4"
      role="status"
      aria-busy="true"
      [attr.aria-label]="label()"
    >
      <span class="sr-only">{{ label() }}</span>
      @for (section of sectionItems(); track section) {
        <div
          class="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/30 space-y-3"
          aria-hidden="true"
        >
          <div class="flex items-center justify-between">
            <app-skeleton-block widthClass="w-32" heightClass="h-3.5" />
            <app-skeleton-block variant="pill" widthClass="w-20" heightClass="h-5" />
          </div>
          <app-skeleton-block widthClass="w-full" heightClass="h-4" />
          <app-skeleton-block widthClass="w-2/3" heightClass="h-3.5" />
        </div>
      }
    </div>
  `,
})
export class SkeletonDrawerComponent {
  readonly sections = input<number>(3);
  readonly label = input<string>('Cargando detalle...');

  readonly sectionItems = computed(() => Array.from({ length: this.sections() }, (_, i) => i));
}
