import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type SkeletonVariant = 'line' | 'circle' | 'rect' | 'pill';

@Component({
  selector: 'app-skeleton-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      aria-hidden="true"
      class="bg-surface-container-high skeleton-shimmer"
      [class]="computedClasses()"
    ></div>
  `,
})
export class SkeletonBlockComponent {
  readonly variant = input<SkeletonVariant>('line');
  readonly widthClass = input<string>('w-full');
  readonly heightClass = input<string>('');
  readonly roundedClass = input<string>('');
  readonly extraClass = input<string>('');

  readonly computedClasses = computed(() => {
    const v = this.variant();
    const defaultHeight =
      v === 'circle' ? 'h-10' : v === 'pill' ? 'h-6' : v === 'rect' ? 'h-24' : 'h-4';
    const defaultRounded =
      v === 'circle' || v === 'pill'
        ? 'rounded-full'
        : v === 'rect'
          ? 'rounded-2xl'
          : 'rounded-md';

    return [
      this.widthClass(),
      this.heightClass() || defaultHeight,
      this.roundedClass() || defaultRounded,
      this.extraClass(),
    ]
      .filter(Boolean)
      .join(' ');
  });
}
