'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { CustomerAddress, LocationSource } from '../types/customer.types';
import {
  getDepartments,
  getProvinces,
  getDistricts,
} from '@/shared/utils/ubigeo';
import { matchUbigeoFromGeocoding, UbigeoMatch } from '@/shared/utils/ubigeoMatch';
import { geocodingService } from '@/shared/services/geocodingService';
import type { SelectedMapLocation } from '@/shared/components/map/AddressMapPicker';
import { Button } from '@/shared/components/ui/Button';
import { PeruPhoneInput } from '@/shared/components/ui/PeruPhoneInput';
import {
  toLocalPeruPhone,
  validateLocalPeruPhone,
} from '@/features/auth/utils/validation';
import { X, MapPin } from 'lucide-react';
import { notify, notifyKeys } from '@/shared/utils/notify';
import { extractMarketplaceError } from '@/core/api/apiClient';

const AddressMapPicker = dynamic(
  () => import('@/shared/components/map/AddressMapPicker').then((m) => m.AddressMapPicker),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-busy="true"
        aria-label="Cargando mapa interactivo"
        className="skeleton-shimmer h-[220px] w-full rounded-xl border border-retail-border"
      />
    ),
  }
);

interface AddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  addressToEdit?: CustomerAddress | null;
  onSubmit: (data: {
    alias: string;
    recipientName: string;
    recipientPhone: string;
    department: string;
    province: string;
    district: string;
    ubigeoCode: string;
    streetAddress: string;
    addressLine?: string;
    reference?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    locationAccuracyMeters?: number | null;
    locationSource?: LocationSource | null;
    isDefault?: boolean;
  }) => Promise<void>;
  isSaving: boolean;
  isFirstAddress?: boolean;
}

export function AddressModal({
  isOpen,
  onClose,
  addressToEdit,
  onSubmit,
  isSaving,
  isFirstAddress = false,
}: AddressModalProps) {
  const isEditing = Boolean(addressToEdit);

  const [alias, setAlias] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [ubigeoCode, setUbigeoCode] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [reference, setReference] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationAccuracyMeters, setLocationAccuracyMeters] = useState<number | null>(null);
  const [locationSource, setLocationSource] = useState<LocationSource | null>(null);
  const [suggestedUbigeo, setSuggestedUbigeo] = useState<UbigeoMatch | null>(null);
  const [isDefault, setIsDefault] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const streetAutoFilledRef = useRef(false);

  // Cascading options
  const departments = useMemo(() => getDepartments(), []);
  const provinces = useMemo(() => getProvinces(department), [department]);
  const districts = useMemo(
    () => getDistricts(department, province),
    [department, province]
  );

  // Initialize form state
  useEffect(() => {
    if (isOpen) {
      if (addressToEdit) {
        setAlias(addressToEdit.alias || '');
        setRecipientName(addressToEdit.recipientName || '');
        setRecipientPhone(toLocalPeruPhone(addressToEdit.recipientPhone || ''));
        setDepartment(addressToEdit.department || '');
        setProvince(addressToEdit.province || '');
        setDistrict(addressToEdit.district || '');
        setUbigeoCode(addressToEdit.ubigeoCode || '');
        setAddressLine(addressToEdit.streetAddress || addressToEdit.addressLine || '');
        setReference(addressToEdit.reference || '');
        setLatitude(addressToEdit.latitude ?? null);
        setLongitude(addressToEdit.longitude ?? null);
        setLocationAccuracyMeters(addressToEdit.locationAccuracyMeters ?? null);
        setLocationSource(addressToEdit.locationSource ?? null);
        setIsDefault(addressToEdit.isDefault);
      } else {
        setAlias('');
        setRecipientName('');
        setRecipientPhone('');
        setDepartment('');
        setProvince('');
        setDistrict('');
        setUbigeoCode('');
        setAddressLine('');
        setReference('');
        setLatitude(null);
        setLongitude(null);
        setLocationAccuracyMeters(null);
        setLocationSource(null);
        setIsDefault(isFirstAddress);
      }
      setSuggestedUbigeo(null);
      streetAutoFilledRef.current = false;
      setErrors({});
      setServerError(null);
    }
  }, [isOpen, addressToEdit, isFirstAddress]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleDepartmentChange = (dep: string) => {
    setDepartment(dep);
    setProvince('');
    setDistrict('');
    setUbigeoCode('');
  };

  const handleProvinceChange = (prov: string) => {
    setProvince(prov);
    setDistrict('');
    setUbigeoCode('');
  };

  const handleDistrictChange = (distName: string) => {
    setDistrict(distName);
    const found = districts.find((d) => d.name === distName);
    if (found) {
      setUbigeoCode(found.code);
    } else {
      setUbigeoCode('');
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};

    if (!alias.trim()) {
      errs.alias = 'Ingresa un alias para identificar tu dirección (ej. Casa, Oficina).';
    } else if (alias.trim().length > 50) {
      errs.alias = 'El alias no debe exceder 50 caracteres.';
    }

    if (!recipientName.trim()) {
      errs.recipientName = 'Ingresa el nombre de la persona que recibirá el pedido.';
    } else if (recipientName.trim().length < 3) {
      errs.recipientName = 'El nombre debe tener al menos 3 caracteres.';
    } else if (recipientName.trim().length > 200) {
      errs.recipientName = 'El nombre no debe exceder 200 caracteres.';
    }

    const phoneErr = validateLocalPeruPhone(recipientPhone, true);
    if (phoneErr) {
      errs.recipientPhone = phoneErr;
    }

    if (!department) {
      errs.department = 'Selecciona un departamento.';
    }
    if (!province) {
      errs.province = 'Selecciona una provincia.';
    }
    if (!district || !ubigeoCode) {
      errs.district = 'Selecciona un distrito.';
    }

    if (!addressLine.trim()) {
      errs.addressLine = 'Ingresa la calle, avenida, número y departamento o interior.';
    } else if (addressLine.trim().length < 5) {
      errs.addressLine = 'La dirección debe tener al menos 5 caracteres.';
    } else if (addressLine.trim().length > 255) {
      errs.addressLine = 'La dirección no debe exceder 255 caracteres.';
    }

    if (reference.trim().length > 300) {
      errs.reference = 'La referencia no debe exceder 300 caracteres.';
    }

    if ((latitude == null) !== (longitude == null)) {
      errs.coordinates = 'Latitud y longitud deben enviarse juntas.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateSingleField = (field: 'alias' | 'recipientName' | 'recipientPhone' | 'addressLine' | 'reference') => {
    setErrors((prev) => {
      const next = { ...prev };
      if (field === 'alias') {
        if (!alias.trim()) next.alias = 'Ingresa un alias para identificar tu dirección (ej. Casa, Oficina).';
        else if (alias.trim().length > 50) next.alias = 'El alias no debe exceder 50 caracteres.';
        else delete next.alias;
      } else if (field === 'recipientName') {
        if (!recipientName.trim()) next.recipientName = 'Ingresa el nombre de la persona que recibirá el pedido.';
        else if (recipientName.trim().length < 3) next.recipientName = 'El nombre debe tener al menos 3 caracteres.';
        else if (recipientName.trim().length > 200) next.recipientName = 'El nombre no debe exceder 200 caracteres.';
        else delete next.recipientName;
      } else if (field === 'recipientPhone') {
        const phoneErr = validateLocalPeruPhone(recipientPhone, true);
        if (phoneErr) next.recipientPhone = phoneErr;
        else delete next.recipientPhone;
      } else if (field === 'addressLine') {
        if (!addressLine.trim()) next.addressLine = 'Ingresa la calle, avenida, número y departamento o interior.';
        else if (addressLine.trim().length < 5) next.addressLine = 'La dirección debe tener al menos 5 caracteres.';
        else if (addressLine.trim().length > 255) next.addressLine = 'La dirección no debe exceder 255 caracteres.';
        else delete next.addressLine;
      } else if (field === 'reference') {
        if (reference.trim().length > 300) next.reference = 'La referencia no debe exceder 300 caracteres.';
        else delete next.reference;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isSubmitting) return;
    if (!validate()) {
      notify.error('Revisa los campos obligatorios antes de guardar.', {
        id: notifyKeys.address('save'),
      });
      requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>(
          '[role="dialog"] [aria-invalid="true"]'
        );
        firstInvalid?.focus();
      });
      return;
    }

    setIsSubmitting(true);
    let finalLat = latitude;
    let finalLng = longitude;
    let finalAccuracy = locationAccuracyMeters;
    let finalSource = locationSource;

    try {
      // Fallback transparente: si el usuario solo llenó texto + UBIGEO sin tocar el mapa,
      // intentamos geocodificar una vez sin pedirle coordenadas ni bloquear el guardado.
      if (finalLat == null || finalLng == null) {
        try {
          const query = [addressLine.trim(), district, province, department, 'Perú']
            .filter(Boolean)
            .join(', ');
          const found = await geocodingService.search(
            query,
            -12.046374,
            -77.042793,
            AbortSignal.timeout(2500)
          );
          if (found.length > 0) {
            finalLat = Number(found[0].latitude.toFixed(6));
            finalLng = Number(found[0].longitude.toFixed(6));
            finalAccuracy = null;
            finalSource = 'GEOCODING_SEARCH';
          }
        } catch {
          // Guardar sin coordenadas si el proveedor no responde
        }
      }

      setServerError(null);
      await onSubmit({
        alias: alias.trim(),
        recipientName: recipientName.trim(),
        recipientPhone: toLocalPeruPhone(recipientPhone),
        department,
        province,
        district,
        ubigeoCode,
        streetAddress: addressLine.trim(),
        addressLine: addressLine.trim(),
        reference: reference.trim() || null,
        latitude: finalLat,
        longitude: finalLng,
        locationAccuracyMeters: finalAccuracy,
        locationSource: finalSource,
        isDefault: isFirstAddress ? true : isDefault,
      });
      onClose();
    } catch (err: unknown) {
      const { message, fieldErrors } = extractMarketplaceError(
        err,
        'No se pudo guardar la dirección. Revisa los datos e inténtalo de nuevo.'
      );
      if (Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
      setServerError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMapLocationChange = (loc: SelectedMapLocation) => {
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setLocationAccuracyMeters(loc.accuracyMeters);
    setLocationSource(loc.source);

    const geo = loc.geocodingResult;
    if (!geo) return;

    const isCoarseGps =
      loc.source === 'GPS' && loc.accuracyMeters != null && loc.accuracyMeters > 150;

    if (!isCoarseGps) {
      const detectedStreet = geo.road
        ? `${geo.road}${geo.houseNumber ? ` ${geo.houseNumber}` : ''}`.trim()
        : geo.displayName.split(',')[0]?.trim();

      if (detectedStreet && (!addressLine.trim() || streetAutoFilledRef.current)) {
        streetAutoFilledRef.current = true;
        setAddressLine(detectedStreet);
      }
    }

    const match = matchUbigeoFromGeocoding(geo);
    if (match) {
      if (!ubigeoCode) {
        setDepartment(match.department);
        setProvince(match.province);
        setDistrict(match.district);
        setUbigeoCode(match.ubigeoCode);
        setSuggestedUbigeo(null);
      } else if (match.ubigeoCode !== ubigeoCode) {
        setSuggestedUbigeo(match);
      } else {
        setSuggestedUbigeo(null);
      }
    }
  };

  const applySuggestedUbigeo = () => {
    if (!suggestedUbigeo) return;
    setDepartment(suggestedUbigeo.department);
    setProvince(suggestedUbigeo.province);
    setDistrict(suggestedUbigeo.district);
    setUbigeoCode(suggestedUbigeo.ubigeoCode);
    setSuggestedUbigeo(null);
  };

  const mapSearchHint = [addressLine.trim(), district, province, department]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="address-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs overflow-y-auto overscroll-contain"
    >
      <div className="bg-white rounded-2xl border border-stone-200/90 shadow-2xl max-w-xl w-full my-8 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-stone-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#005141]/10 flex items-center justify-center text-[#005141]">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 id="address-modal-title" className="text-base font-bold text-stone-900">
                {isEditing ? 'Editar dirección de entrega' : 'Nueva dirección de entrega'}
              </h2>
              <p className="text-xs text-stone-500">
                Cobertura oficial en todo el Perú (INEI UBIGEO)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {serverError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium"
            >
              {serverError}
            </div>
          )}

          {/* Alias y Teléfono */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="address-alias" className="block text-xs font-bold text-stone-700 mb-1">
                Alias de la dirección <span className="text-rose-500">*</span>
              </label>
              <input
                id="address-alias"
                type="text"
                value={alias}
                onChange={(e) => {
                  setAlias(e.target.value);
                  if (errors.alias) setErrors((prev) => ({ ...prev, alias: '' }));
                  if (serverError) setServerError(null);
                }}
                onBlur={() => validateSingleField('alias')}
                aria-invalid={Boolean(errors.alias)}
                aria-describedby={errors.alias ? 'address-alias-error' : undefined}
                placeholder="Ej. Casa, Trabajo, Mamá"
                className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-3.5 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none transition-all"
                maxLength={50}
              />
              {errors.alias && (
                <p id="address-alias-error" role="alert" className="text-xs text-rose-600 mt-1 font-medium">{errors.alias}</p>
              )}
            </div>

            <div>
              <label htmlFor="address-phone" className="block text-xs font-bold text-stone-700 mb-1">
                Teléfono de contacto <span className="text-rose-500">*</span>
              </label>
              <PeruPhoneInput
                id="address-phone"
                value={recipientPhone}
                onChange={(localPhone) => {
                  setRecipientPhone(localPhone);
                  if (errors.recipientPhone) {
                    setErrors((prev) => {
                      const rest = { ...prev };
                      delete rest.recipientPhone;
                      return rest;
                    });
                  }
                  if (serverError) setServerError(null);
                }}
                onBlur={() => validateSingleField('recipientPhone')}
                error={errors.recipientPhone}
                required
              />
            </div>
          </div>

          {/* Destinatario */}
          <div>
            <label htmlFor="address-recipient" className="block text-xs font-bold text-stone-700 mb-1">
              Nombre de quien recibe el pedido <span className="text-rose-500">*</span>
            </label>
            <input
              id="address-recipient"
              type="text"
              autoComplete="name"
              value={recipientName}
              onChange={(e) => {
                setRecipientName(e.target.value);
                if (errors.recipientName) setErrors((prev) => ({ ...prev, recipientName: '' }));
                if (serverError) setServerError(null);
              }}
              onBlur={() => validateSingleField('recipientName')}
              aria-invalid={Boolean(errors.recipientName)}
              aria-describedby={errors.recipientName ? 'address-recipient-error' : undefined}
              placeholder="Nombre y apellido completo"
              className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-3.5 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none transition-all"
              maxLength={200}
            />
            {errors.recipientName && (
              <p id="address-recipient-error" role="alert" className="text-xs text-rose-600 mt-1 font-medium">{errors.recipientName}</p>
            )}
          </div>

          {/* Selector interactivo de mapa + GPS + geocoding Perú */}
          <div className="p-4 rounded-xl bg-stone-50/80 border border-stone-200/80 space-y-3">
            <AddressMapPicker
              latitude={latitude}
              longitude={longitude}
              accuracyMeters={locationAccuracyMeters}
              initialSearchHint={mapSearchHint}
              onLocationChange={handleMapLocationChange}
            />

            {suggestedUbigeo && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <span>
                  Distrito detectado en el mapa: <strong>{suggestedUbigeo.district}</strong> ({suggestedUbigeo.province})
                </span>
                <button
                  type="button"
                  onClick={applySuggestedUbigeo}
                  className="px-2.5 py-1 rounded-full bg-[#005141] text-white text-[11px] font-bold hover:bg-[#003d31] transition-colors cursor-pointer shrink-0"
                >
                  Aplicar
                </button>
              </div>
            )}
          </div>

          {/* UBIGEO Cascading Selectors: Departamento -> Provincia -> Distrito */}
          <div className="p-4 rounded-xl bg-[#faf7f2] border border-stone-200/80 space-y-3">
            <span className="text-xs font-bold text-stone-700 uppercase tracking-wider block">
              Ubicación Geográfica (Perú)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Departamento */}
              <div>
                <label htmlFor="select-department" className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Departamento <span className="text-rose-500">*</span>
                </label>
                <select
                  id="select-department"
                  value={department}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  aria-invalid={Boolean(errors.department)}
                  className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-2.5 py-2 text-base sm:text-xs text-stone-900 outline-none transition-all"
                >
                  <option value="">Selecciona...</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                {errors.department && (
                  <p role="alert" className="text-[11px] text-rose-600 mt-1 font-medium">{errors.department}</p>
                )}
              </div>

              {/* Provincia */}
              <div>
                <label htmlFor="select-province" className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Provincia <span className="text-rose-500">*</span>
                </label>
                <select
                  id="select-province"
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  disabled={!department}
                  aria-invalid={Boolean(errors.province)}
                  className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-2.5 py-2 text-base sm:text-xs text-stone-900 outline-none transition-all disabled:opacity-50 disabled:bg-stone-100"
                >
                  <option value="">Selecciona...</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {errors.province && (
                  <p role="alert" className="text-[11px] text-rose-600 mt-1 font-medium">{errors.province}</p>
                )}
              </div>

              {/* Distrito */}
              <div>
                <label htmlFor="select-district" className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Distrito <span className="text-rose-500">*</span>
                </label>
                <select
                  id="select-district"
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  disabled={!province}
                  aria-invalid={Boolean(errors.district)}
                  className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-2.5 py-2 text-base sm:text-xs text-stone-900 outline-none transition-all disabled:opacity-50 disabled:bg-stone-100"
                >
                  <option value="">Selecciona...</option>
                  {districts.map((di) => (
                    <option key={di.code} value={di.name}>
                      {di.name}
                    </option>
                  ))}
                </select>
                {errors.district && (
                  <p role="alert" className="text-[11px] text-rose-600 mt-1 font-medium">{errors.district}</p>
                )}
              </div>
            </div>

            {ubigeoCode && (
              <p className="text-[11px] text-stone-500">
                Código UBIGEO: <span className="font-mono font-semibold text-stone-700">{ubigeoCode}</span>
              </p>
            )}
          </div>

          {/* Dirección exacta */}
          <div>
            <label htmlFor="address-line" className="block text-xs font-bold text-stone-700 mb-1">
              Dirección exacta <span className="text-rose-500">*</span>
            </label>
            <input
              id="address-line"
              type="text"
              autoComplete="street-address"
              value={addressLine}
              onChange={(e) => {
                streetAutoFilledRef.current = false;
                setAddressLine(e.target.value);
                if (errors.addressLine) setErrors((prev) => ({ ...prev, addressLine: '' }));
                if (serverError) setServerError(null);
              }}
              onBlur={() => validateSingleField('addressLine')}
              aria-invalid={Boolean(errors.addressLine)}
              aria-describedby={errors.addressLine ? 'address-line-error' : undefined}
              placeholder="Ej. Av. Larco 1234, Dpto. 402, Urb. San Antonio"
              className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-3.5 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none transition-all"
              maxLength={255}
            />
            {errors.addressLine && (
              <p id="address-line-error" role="alert" className="text-xs text-rose-600 mt-1 font-medium">{errors.addressLine}</p>
            )}
          </div>

          {/* Referencia opcional */}
          <div>
            <label htmlFor="address-reference" className="block text-xs font-bold text-stone-700 mb-1">
              Referencia de entrega (opcional)
            </label>
            <input
              id="address-reference"
              type="text"
              value={reference}
              onChange={(e) => {
                setReference(e.target.value);
                if (errors.reference) setErrors((prev) => ({ ...prev, reference: '' }));
                if (serverError) setServerError(null);
              }}
              onBlur={() => validateSingleField('reference')}
              aria-invalid={Boolean(errors.reference)}
              aria-describedby={errors.reference ? 'address-reference-error' : undefined}
              placeholder="Ej. Portón verde, frente al parque, timbre 4B"
              className="w-full min-h-[44px] bg-white border border-stone-200 focus:border-[#005141] focus:ring-2 focus:ring-[#005141]/10 rounded-xl px-3.5 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none transition-all"
              maxLength={300}
            />
            {errors.reference && (
              <p id="address-reference-error" role="alert" className="text-xs text-rose-600 mt-1 font-medium">{errors.reference}</p>
            )}
          </div>

          {/* Checkbox: Dirección Predeterminada */}
          <div className="pt-2">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isFirstAddress || isDefault}
                disabled={isFirstAddress || (isEditing && addressToEdit?.isDefault)}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-stone-300 text-[#005141] focus:ring-[#005141] accent-[#005141]"
              />
              <span className="text-xs text-stone-700">
                <span className="font-semibold block">Establecer como dirección predeterminada</span>
                <span className="text-stone-500 text-[11px]">
                  {isFirstAddress
                    ? 'Esta será tu primera dirección, por lo que se marcará como predeterminada automáticamente.'
                    : isEditing && addressToEdit?.isDefault
                    ? 'Esta es tu dirección predeterminada activa.'
                    : 'Será sugerida automáticamente durante tus próximas compras con entrega a domicilio.'}
                </span>
              </span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-stone-100 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={onClose}
              disabled={isSaving || isSubmitting}
              className="rounded-full px-5 text-xs font-semibold"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSaving || isSubmitting}
              disabled={isSaving || isSubmitting}
              className="rounded-full px-6 font-bold shadow-md shadow-[#005141]/10 text-xs"
            >
              {isEditing ? 'Guardar cambios' : 'Registrar dirección'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
