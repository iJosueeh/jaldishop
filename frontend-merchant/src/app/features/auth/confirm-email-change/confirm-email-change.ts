import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { matCheckCircleOutline, matErrorOutline } from '@ng-icons/material-symbols/outline';
import { ProfileService } from '../../../core/services/profile.service';
import { extractApiErrorMessage } from '../../../core/utils/error.utils';

const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

@Component({
  selector: 'app-confirm-email-change',
  imports: [RouterLink, NgIcon],
  providers: [provideIcons({ matCheckCircleOutline, matErrorOutline })],
  template: `
    <main class="min-h-screen bg-surface flex items-center justify-center px-4 py-12">
      <section class="max-w-md w-full rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-7 shadow-sm text-center space-y-5">
        @if (status() === 'loading') {
          <div class="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto"></div>
        } @else if (status() === 'success') {
          <ng-icon name="matCheckCircleOutline" class="text-[44px] text-emerald-700 mx-auto" />
        } @else {
          <ng-icon name="matErrorOutline" class="text-[44px] text-error mx-auto" />
        }

        <div class="space-y-2">
          <h1 class="text-xl font-bold text-on-surface">
            @if (status() === 'success') {
              Correo actualizado
            } @else if (status() === 'error') {
              No pudimos confirmar el cambio
            } @else {
              Verificando solicitud
            }
          </h1>
          <p class="text-sm text-on-surface-variant" [attr.role]="status() === 'error' ? 'alert' : 'status'">
            {{ message() }}
          </p>
        </div>

        <div class="pt-2 flex flex-col sm:flex-row justify-center gap-3">
          <a
            routerLink="/auth/login"
            class="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            Ir a iniciar sesión
          </a>
          <a
            routerLink="/perfil"
            class="px-5 py-2.5 rounded-xl border border-outline text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            Volver al perfil
          </a>
        </div>
      </section>
    </main>
  `,
})
export class ConfirmEmailChange implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly profileService = inject(ProfileService);

  readonly status = signal<'loading' | 'success' | 'error'>('loading');
  readonly message = signal<string>('Confirmando la actualización de tu correo...');

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    if (!token || !TOKEN_REGEX.test(token)) {
      this.status.set('error');
      this.message.set('El enlace de confirmación no es válido o está incompleto.');
      return;
    }

    this.profileService.confirmEmailChange(token).subscribe({
      next: () => {
        this.status.set('success');
        this.message.set('Tu correo fue actualizado. Inicia sesión nuevamente con tu nuevo correo.');
      },
      error: (err) => {
        this.status.set('error');
        this.message.set(
          extractApiErrorMessage(err, 'El enlace no es válido o ha vencido.').summary,
        );
      },
    });
  }
}
