import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { VerifyEmail } from './verify-email';
import { AuthService } from '../../../core/services/auth-service';

describe('VerifyEmail', () => {
  let authService: AuthService;

  const validToken = 'A'.repeat(43);

  function createComponent(token: string | null) {
    TestBed.configureTestingModule({
      imports: [VerifyEmail],
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(token ? { token } : {}),
            },
          },
        },
      ],
    });
    authService = TestBed.inject(AuthService);
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('muestra error inmediato si falta el token o tiene formato inválido', () => {
    createComponent('corto');
    const spy = vi.spyOn(authService, 'verifyEmail');

    const fixture: ComponentFixture<VerifyEmail> = TestBed.createComponent(VerifyEmail);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(spy).not.toHaveBeenCalled();
  });

  it('verifica el token válido y muestra estado de éxito', () => {
    createComponent(validToken);
    const spy = vi.spyOn(authService, 'verifyEmail').mockReturnValue(of(void 0));

    const fixture: ComponentFixture<VerifyEmail> = TestBed.createComponent(VerifyEmail);
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith(validToken);
    expect(fixture.componentInstance.status()).toBe('success');
  });

  it('muestra error cuando el backend rechaza el token y permite reenviar correo', () => {
    createComponent(validToken);
    vi.spyOn(authService, 'verifyEmail').mockReturnValue(
      throwError(() => ({
        status: 400,
        code: 'INVALID_EMAIL_VERIFICATION_TOKEN',
        message: 'El enlace de verificación no es válido o ha vencido.',
      })),
    );
    const resendSpy = vi
      .spyOn(authService, 'resendVerification')
      .mockReturnValue(of({ message: 'Nuevo enlace enviado.' }));

    const fixture: ComponentFixture<VerifyEmail> = TestBed.createComponent(VerifyEmail);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('error');

    fixture.componentInstance.resendForm.patchValue({ email: 'merchant@jaldishop.com' });
    fixture.componentInstance.onResendSubmit();

    expect(resendSpy).toHaveBeenCalledWith('merchant@jaldishop.com');
    expect(fixture.componentInstance.resendSuccessMessage()).toBe('Nuevo enlace enviado.');
  });
});
