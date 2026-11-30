import { Component, computed, effect, input, signal } from '@angular/core';
import { isValidImageUrl } from '../../../core/utils/image.utils';

export type AvatarSize = 'sm' | 'md' | 'lg';

@Component({
  imports: [],
  selector: 'app-business-avatar',
  styleUrl: './business-avatar.css',
  templateUrl: './business-avatar.html',
})
export class BusinessAvatar {
  readonly name = input<string>('');
  readonly logoUrl = input<string | null | undefined>(null);
  readonly size = input<AvatarSize>('md');

  readonly imageError = signal<boolean>(false);

  constructor() {
    effect(() => {
      this.logoUrl();
      this.imageError.set(false);
    });
  }

  readonly hasValidLogo = computed(() => isValidImageUrl(this.logoUrl()) && !this.imageError());

  readonly initial = computed(() => {
    return this.name()?.trim().charAt(0).toUpperCase() || 'J';
  });

  onImageError(): void {
    this.imageError.set(true);
  }

  readonly sizeClasses = computed(() => {
    switch (this.size()) {
      case 'sm':
        return 'w-10 h-10 rounded-xl text-base';
      case 'lg':
        return 'w-14 h-14 rounded-2xl text-2xl border-2';
      case 'md':
      default:
        return 'w-12 h-12 rounded-xl text-lg border';
    }
  });
}
