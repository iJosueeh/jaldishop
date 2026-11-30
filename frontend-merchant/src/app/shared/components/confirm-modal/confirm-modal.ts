import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, effect, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matCloseOutline,
  matDeleteOutline,
  matWarningOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [NgIcon],
  providers: [
    provideIcons({
      matCloseOutline,
      matDeleteOutline,
      matWarningOutline,
    }),
  ],
  templateUrl: './confirm-modal.html',
  styleUrl: './confirm-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmModal {
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly document = inject(DOCUMENT);
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('¿Eliminar elemento?');
  readonly message = input<string>('Esta acción no se puede deshacer. ¿Deseas continuar?');
  readonly confirmText = input<string>('Eliminar');
  readonly cancelText = input<string>('Cancelar');
  readonly isDanger = input<boolean>(true);
  readonly isLoading = input<boolean>(false);
  readonly closeOnConfirm = input<boolean>(true);

  readonly confirm = output<void>();
  readonly cancel = output<void>();
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
  readonly isOpenChange = output<boolean>();

  readonly isRendered = signal<boolean>(false);
  readonly isClosing = signal<boolean>(false);

  private closeTimeoutId?: ReturnType<typeof setTimeout>;
  private placeholderComment?: Comment;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.closeTimeoutId) {
        clearTimeout(this.closeTimeoutId);
      }
      this.restoreFromBody();
      const host = this.elementRef.nativeElement;
      if (host.parentNode === this.document?.body) {
        host.remove();
      }
    });
  }

  private readonly syncOpenEffect = effect(() => {
    const open = this.isOpen();
    if (open) {
      if (this.closeTimeoutId) {
        clearTimeout(this.closeTimeoutId);
        this.closeTimeoutId = undefined;
      }
      this.attachToBody();
      this.isRendered.set(true);
      this.isClosing.set(false);
    } else if (this.isRendered() && !this.isClosing()) {
      this.triggerExitAnimation();
    }
  });

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isRendered() && !this.isClosing() && !this.isLoading()) {
      this.onCancel();
    }
  }

  onConfirm(): void {
    if (this.isClosing() || this.isLoading()) return;
    if (!this.closeOnConfirm()) {
      this.confirm.emit();
      this.confirmed.emit();
      return;
    }
    this.triggerExitAnimation(() => {
      this.confirm.emit();
      this.confirmed.emit();
      this.isOpenChange.emit(false);
    });
  }

  onCancel(): void {
    if (this.isClosing() || this.isLoading()) return;
    this.triggerExitAnimation(() => {
      this.cancel.emit();
      this.cancelled.emit();
      this.isOpenChange.emit(false);
    });
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.isLoading()) {
      this.onCancel();
    }
  }

  private triggerExitAnimation(callback?: () => void): void {
    if (this.closeTimeoutId) {
      clearTimeout(this.closeTimeoutId);
    }
    this.isClosing.set(true);
    this.closeTimeoutId = setTimeout(() => {
      this.isRendered.set(false);
      this.isClosing.set(false);
      this.closeTimeoutId = undefined;
      this.restoreFromBody();
      callback?.();
    }, 180);
  }

  private attachToBody(): void {
    const body = this.document?.body;
    const host = this.elementRef.nativeElement;
    if (!body || host.parentNode === body) return;

    if (host.parentNode && !this.placeholderComment) {
      this.placeholderComment = this.document.createComment('confirm-modal-portal');
      host.parentNode.insertBefore(this.placeholderComment, host);
    }
    body.appendChild(host);
  }

  private restoreFromBody(): void {
    if (!this.placeholderComment) return;
    const parent = this.placeholderComment.parentNode;
    const host = this.elementRef.nativeElement;
    if (parent) {
      parent.insertBefore(host, this.placeholderComment);
    }
    this.placeholderComment.remove();
    this.placeholderComment = undefined;
  }
}
