'use client';

import React, { useState, useEffect } from 'react';
import {
  useCancelEmailChange,
  useCustomerProfile,
  useRequestEmailChange,
  useResendEmailChange,
  useUpdateCustomerProfile,
} from '../hooks/useCustomerProfile';
import {
  validateFirstName,
  validateLastName,
  validateLocalPeruPhone,
  toLocalPeruPhone,
} from '@/features/auth/utils/validation';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { Skeleton } from '@/shared/components/ui/Skeleton';
import { PeruPhoneInput } from '@/shared/components/ui/PeruPhoneInput';
import { notify, notifyKeys } from '@/shared/utils/notify';
import { extractMarketplaceError } from '@/core/api/apiClient';
import { User, Mail, Calendar, ShieldCheck, CheckCircle2, KeyRound, RefreshCw, X } from 'lucide-react';

export function ProfileForm() {
  const { data: profile, isLoading, isError, refetch } = useCustomerProfile();
  const updateMutation = useUpdateCustomerProfile();
  const requestEmailChangeMutation = useRequestEmailChange();
  const resendEmailChangeMutation = useResendEmailChange();
  const cancelEmailChangeMutation = useCancelEmailChange();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ firstName?: string; lastName?: string; phone?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const [isEmailPanelOpen, setIsEmailPanelOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);
  const [emailChangeStatus, setEmailChangeStatus] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhone(toLocalPeruPhone(profile.phone || ''));
    }
  }, [profile]);

  if (isLoading) {
    return (
      <div className="skeleton-container space-y-6 w-full" role="status" aria-busy="true" aria-label="Cargando perfil">
        <div className="p-6 sm:p-8 rounded-xl bg-retail-card border border-retail-border space-y-6">
          <Skeleton tone="warm" className="h-6 w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Skeleton tone="warm" className="h-11 w-full" />
            <Skeleton tone="warm" className="h-11 w-full" />
          </div>
          <Skeleton tone="warm" className="h-11 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div
        role="alert"
        className="p-8 rounded-xl bg-white border border-rose-200 text-center max-w-xl mx-auto"
      >
        <p className="text-sm text-rose-700 font-semibold mb-3">
          No pudimos cargar la información de tu perfil.
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-[44px]">
          Reintentar
        </Button>
      </div>
    );
  }

  const validate = () => {
    const errs: { firstName?: string; lastName?: string; phone?: string } = {};

    const nameErr = validateFirstName(firstName);
    if (nameErr) errs.firstName = nameErr;

    const lastNameErr = validateLastName(lastName);
    if (lastNameErr) errs.lastName = lastNameErr;

    const phoneErr = validateLocalPeruPhone(phone);
    if (phoneErr) errs.phone = phoneErr;

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateField = (field: 'firstName' | 'lastName' | 'phone') => {
    setErrors((prev) => {
      const next = { ...prev };
      if (field === 'firstName') {
        const err = validateFirstName(firstName);
        if (err) next.firstName = err;
        else delete next.firstName;
      } else if (field === 'lastName') {
        const err = validateLastName(lastName);
        if (err) next.lastName = err;
        else delete next.lastName;
      } else if (field === 'phone') {
        const err = validateLocalPeruPhone(phone);
        if (err) next.phone = err;
        else delete next.phone;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSuccess(false);
    setServerError(null);

    if (!validate()) return;

    try {
      const localPhone = toLocalPeruPhone(phone);
      await updateMutation.mutateAsync({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: localPhone || null,
      });

      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 4000);
    } catch (err: unknown) {
      const { message, fieldErrors } = extractMarketplaceError(
        err,
        'No se pudo actualizar el perfil. Inténtalo de nuevo.'
      );
      if (Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => ({
          ...prev,
          ...(fieldErrors.firstName ? { firstName: fieldErrors.firstName } : {}),
          ...(fieldErrors.lastName ? { lastName: fieldErrors.lastName } : {}),
          ...(fieldErrors.phone ? { phone: fieldErrors.phone } : {}),
        }));
      }
      setServerError(message);
      notify.error(message, { id: notifyKeys.profileError() });
    }
  };

  const formattedDate = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'No registrada';

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-6 items-start">
        {/* Columna Izquierda: Formulario de Datos Personales */}
        <div className="p-5 sm:p-6 rounded-xl bg-white border border-[#e7e0d6] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7e0d6]/70 pb-4">
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-[#1c1917] flex items-center gap-2">
                <User className="w-4 h-4 text-[#005141]" />
                <span>Datos Personales</span>
              </h2>
              <p className="text-xs text-[#57534e] mt-0.5">
                Esta información se utiliza para coordinar tus compras y la entrega de pedidos.
              </p>
            </div>
            <Badge variant="jade" size="sm" className="font-bold">
              Cuenta de Cliente
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="firstName" className="block text-xs font-bold text-[#1c1917] mb-1.5">
                Nombres <span className="text-[#005141]">*</span>
              </label>
              <input
                id="firstName"
                type="text"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (errors.firstName) setErrors((prev) => ({ ...prev, firstName: undefined }));
                  if (serverError) setServerError(null);
                }}
                onBlur={() => validateField('firstName')}
                aria-invalid={Boolean(errors.firstName)}
                aria-describedby={errors.firstName ? 'firstName-error' : undefined}
                className="w-full min-h-[44px] bg-white border border-retail-border focus:border-retail-primary focus:ring-2 focus:ring-retail-primary/15 rounded-lg px-3.5 py-2 text-base sm:text-sm text-retail-ink placeholder-retail-ink-subtle transition-colors outline-none"
                placeholder="Tus nombres"
                maxLength={100}
                required
              />
              {errors.firstName && (
                <p id="firstName-error" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                  {errors.firstName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="lastName" className="block text-xs font-bold text-[#1c1917] mb-1.5">
                Apellidos <span className="text-[#005141]">*</span>
              </label>
              <input
                id="lastName"
                type="text"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (errors.lastName) setErrors((prev) => ({ ...prev, lastName: undefined }));
                  if (serverError) setServerError(null);
                }}
                onBlur={() => validateField('lastName')}
                aria-invalid={Boolean(errors.lastName)}
                aria-describedby={errors.lastName ? 'lastName-error' : undefined}
                className="w-full min-h-[44px] bg-white border border-retail-border focus:border-retail-primary focus:ring-2 focus:ring-retail-primary/15 rounded-lg px-3.5 py-2 text-base sm:text-sm text-retail-ink placeholder-retail-ink-subtle transition-colors outline-none"
                placeholder="Tus apellidos"
                maxLength={100}
                required
              />
              {errors.lastName && (
                <p id="lastName-error" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                  {errors.lastName}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="phone" className="block text-xs font-bold text-[#1c1917] mb-1.5">
              Teléfono celular para entregas y WhatsApp
            </label>
            <PeruPhoneInput
              id="phone"
              value={phone}
              onChange={(localPhone) => {
                setPhone(localPhone);
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                if (serverError) setServerError(null);
              }}
              onBlur={() => validateField('phone')}
              error={errors.phone}
              errorId="phone-error"
              hint="Opcional. Permite que el comercio te avise por WhatsApp cuando tu pedido esté listo para retiro o entrega."
              hintId="phone-hint"
            />
          </div>

          {serverError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium"
            >
              {serverError}
            </div>
          )}

          {isSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-[#f0fdfa] border border-[#ccfbf1] flex items-center gap-2.5 text-xs text-[#005141] font-semibold"
            >
              <CheckCircle2 className="w-4 h-4 text-[#005141] shrink-0" />
              <span>Tus cambios se han guardado exitosamente.</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={updateMutation.isPending}
              disabled={updateMutation.isPending}
              className="min-h-[44px] w-full sm:w-auto rounded-full px-8 font-bold"
            >
              Guardar cambios
            </Button>
          </div>
        </div>

        {/* Columna Derecha: Seguridad de la Cuenta (una sola superficie con divide-y) */}
        <aside className="p-5 sm:p-6 rounded-xl bg-white border border-[#e7e0d6] space-y-4">
          <h2 className="text-xs font-bold text-[#57534e] uppercase tracking-wider flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#005141]" />
            <span>Seguridad de la Cuenta</span>
          </h2>

          <dl className="divide-y divide-[#e7e0d6]/70">
            <div className="py-3.5 first:pt-1 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs text-[#57534e]">
                  <Mail className="w-3.5 h-3.5 text-[#78716c]" aria-hidden="true" />
                  <span className="font-semibold">Correo electrónico</span>
                </dt>
                {!profile.pendingEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEmailPanelOpen((prev) => !prev);
                      setEmailChangeError(null);
                      setEmailChangeStatus(null);
                    }}
                    className="text-xs font-bold text-[#005141] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005141] cursor-pointer"
                  >
                    {isEmailPanelOpen ? 'Cerrar' : 'Cambiar correo'}
                  </button>
                )}
              </div>
              <dd className="text-sm font-bold text-[#1c1917] break-all">{profile.email}</dd>
              <dd className="text-xs text-[#78716c]">
                Identificador único e intransferible.
              </dd>

              {profile.pendingEmail && (
                <div
                  role="status"
                  className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs text-amber-950"
                >
                  <p className="font-semibold">
                    Verificación pendiente para <span className="break-all font-bold">{profile.pendingEmail}</span>
                  </p>
                  <p className="text-amber-900">
                    Revisa tu bandeja de entrada para confirmar el cambio. Tu correo actual sigue activo hasta confirmarlo.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={resendEmailChangeMutation.isPending}
                      onClick={async () => {
                        setEmailChangeError(null);
                        setEmailChangeStatus(null);
                        try {
                          await resendEmailChangeMutation.mutateAsync();
                          setEmailChangeStatus('Enlace de confirmación reenviado.');
                        } catch (err) {
                          setEmailChangeError(extractMarketplaceError(err, 'No pudimos reenviar el enlace.').message);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Reenviar enlace</span>
                    </button>
                    <button
                      type="button"
                      disabled={cancelEmailChangeMutation.isPending}
                      onClick={async () => {
                        setEmailChangeError(null);
                        setEmailChangeStatus(null);
                        try {
                          await cancelEmailChangeMutation.mutateAsync();
                          setEmailChangeStatus('Solicitud de cambio cancelada.');
                        } catch (err) {
                          setEmailChangeError(extractMarketplaceError(err, 'No pudimos cancelar el cambio.').message);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-transparent px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      <span>Cancelar cambio</span>
                    </button>
                  </div>
                </div>
              )}

              {isEmailPanelOpen && !profile.pendingEmail && (
                <div
                  role="region"
                  aria-label="Solicitar cambio de correo electrónico"
                  className="mt-2 rounded-lg border border-[#e7e0d6] bg-[#faf7f2] p-3.5 space-y-3"
                >
                  <div>
                    <label htmlFor="newEmail" className="block text-xs font-bold text-[#1c1917] mb-1">
                      Nuevo correo electrónico
                    </label>
                    <input
                      id="newEmail"
                      type="email"
                      value={newEmail}
                      onChange={(e) => {
                        setNewEmail(e.target.value);
                        if (emailChangeError) setEmailChangeError(null);
                      }}
                      placeholder="nuevo@correo.com"
                      aria-invalid={!!emailChangeError}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-[#d6cfc4] rounded-lg focus:outline-none focus:border-[#005141]"
                    />
                  </div>

                  <div>
                    <label htmlFor="emailChangePassword" className="block text-xs font-bold text-[#1c1917] mb-1">
                      Contraseña actual
                    </label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#78716c] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="emailChangePassword"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value);
                          if (emailChangeError) setEmailChangeError(null);
                        }}
                        placeholder="Ingresa tu contraseña actual"
                        aria-invalid={!!emailChangeError}
                        className="w-full min-h-[40px] pl-8 pr-3 py-2 text-sm bg-white border border-[#d6cfc4] rounded-lg focus:outline-none focus:border-[#005141]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={requestEmailChangeMutation.isPending}
                      disabled={requestEmailChangeMutation.isPending}
                      onClick={async () => {
                        const trimmedEmail = newEmail.trim().toLowerCase();
                        if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                          setEmailChangeError('Ingresa un correo electrónico válido.');
                          return;
                        }
                        if (trimmedEmail === profile.email.toLowerCase()) {
                          setEmailChangeError('El nuevo correo debe ser diferente al actual.');
                          return;
                        }
                        if (!currentPassword) {
                          setEmailChangeError('Ingresa tu contraseña actual para confirmar.');
                          return;
                        }
                        setEmailChangeError(null);
                        setEmailChangeStatus(null);
                        try {
                          await requestEmailChangeMutation.mutateAsync({
                            newEmail: trimmedEmail,
                            currentPassword,
                          });
                          setNewEmail('');
                          setCurrentPassword('');
                          setIsEmailPanelOpen(false);
                          setEmailChangeStatus('Te enviamos un enlace de confirmación a tu nuevo correo.');
                        } catch (err) {
                          setEmailChangeError(
                            extractMarketplaceError(err, 'No pudimos iniciar el cambio de correo.').message
                          );
                        }
                      }}
                    >
                      Enviar confirmación
                    </Button>
                  </div>
                </div>
              )}

              {emailChangeError && (
                <p role="alert" className="text-xs font-medium text-rose-700">
                  {emailChangeError}
                </p>
              )}

              {emailChangeStatus && (
                <p role="status" className="text-xs font-semibold text-[#005141]">
                  {emailChangeStatus}
                </p>
              )}
            </div>

            <div className="py-3.5 last:pb-0">
              <dt className="flex items-center gap-2 text-xs text-[#57534e] mb-1">
                <Calendar className="w-3.5 h-3.5 text-[#78716c]" aria-hidden="true" />
                <span className="font-semibold">Miembro desde</span>
              </dt>
              <dd className="text-sm font-bold text-[#1c1917] tabular-nums">{formattedDate}</dd>
              <dd className="text-xs text-[#78716c] mt-0.5">
                Rol: Cliente JaldiShop
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </form>
  );
}
