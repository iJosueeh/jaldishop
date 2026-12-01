'use client';

import React, { useEffect, useState } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  Printer,
  FileCheck2,
  ClipboardCheck,
  X,
} from 'lucide-react';

interface LookupResult {
  claimCode: string;
  status: 'PENDIENTE' | 'EN_REVISION' | 'RESPONDIDO' | 'CERRADO';
  claimType: 'RECLAMO' | 'QUEJA';
  goodType: 'PRODUCTO' | 'SERVICIO';
  submittedAt: string;
  maxResponseDate: string;
  remainingBusinessDays: number;
  respondedAt: string | null;
  officialResponse: string | null;
}

interface ClaimsBookLookupProps {
  initialCode?: string;
}

const STATUS_LABELS: Record<LookupResult['status'], { label: string; badgeClass: string }> = {
  PENDIENTE: { label: 'Pendiente de revisión', badgeClass: 'bg-amber-100 text-amber-900 border-amber-200' },
  EN_REVISION: { label: 'En revisión', badgeClass: 'bg-sky-100 text-sky-900 border-sky-200' },
  RESPONDIDO: { label: 'Respondido oficialmente', badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  CERRADO: { label: 'Cerrado', badgeClass: 'bg-stone-200 text-stone-800 border-stone-300' },
};

function formatLimaDateTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Lima',
  });
}

function formatLimaDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00-05:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Lima',
  });
}

export function ClaimsBookLookup({ initialCode = '' }: ClaimsBookLookupProps) {
  const [claimCode, setClaimCode] = useState(initialCode);
  const [documentNumber, setDocumentNumber] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialCode) {
      setClaimCode(initialCode);
    }
  }, [initialCode]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    const cleanCode = claimCode.trim().toUpperCase();
    const cleanDoc = documentNumber.trim();

    if (cleanCode.length < 5 || cleanDoc.length < 6) {
      setError('Ingresa un código correlativo válido (ej. JALDI-REC-2026-000001) y tu número de documento.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/claims-book/${encodeURIComponent(cleanCode)}?documentNumber=${encodeURIComponent(cleanDoc)}`
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.message || 'No se encontró una hoja de reclamación con los datos ingresados.');
        return;
      }
      setResult(data as LookupResult);
    } catch {
      setError('No se pudo consultar el estado en este momento. Intenta nuevamente en unos segundos.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    setClaimCode('');
    setDocumentNumber('');
    setError(null);
    setResult(null);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in some non-secure contexts
    }
  };

  const stepIndex = !result
    ? 0
    : result.status === 'RESPONDIDO' || result.status === 'CERRADO'
    ? 3
    : result.status === 'EN_REVISION'
    ? 2
    : 1;

  return (
    <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-7 shadow-xs space-y-6">
      <div className="space-y-1">
        <h2 className="font-display font-bold text-lg sm:text-xl text-[#1c1917]">
          Consultar estado de una reclamación
        </h2>
        <p className="text-xs sm:text-sm text-stone-500">
          Por seguridad, verificamos tu código correlativo junto con el número de documento registrado.
        </p>
      </div>

      <search>
        <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end" noValidate>
          <div className="sm:col-span-5 space-y-1.5">
            <label htmlFor="lookup-claim-code" className="block text-xs font-bold text-stone-700">
              Código de Reclamo <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <input
              id="lookup-claim-code"
              name="claimCode"
              type="text"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
              placeholder="JALDI-REC-2026-000001"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="next"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-[#1c1917] placeholder:text-stone-400 text-xs sm:text-sm font-mono focus:outline-none focus:border-[#005141] focus:ring-1 focus:ring-[#005141]"
            />
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label htmlFor="lookup-doc-number" className="block text-xs font-bold text-stone-700">
              N° de Documento <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <input
              id="lookup-doc-number"
              name="documentNumber"
              type="text"
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              placeholder="DNI / CE / RUC / Pasaporte"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-[#1c1917] placeholder:text-stone-400 text-xs sm:text-sm font-mono focus:outline-none focus:border-[#005141] focus:ring-1 focus:ring-[#005141]"
            />
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#005141] text-white text-xs sm:text-sm font-bold hover:bg-[#00382d] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
              <span>{isLoading ? 'Buscando...' : 'Consultar'}</span>
            </button>

            {(claimCode || documentNumber || result || error) && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Limpiar búsqueda"
                className="p-2.5 rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-50 hover:text-stone-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </search>

      <div aria-live="polite" className="space-y-4">
        {isLoading && (
          <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-3 animate-pulse">
            <div className="h-4 bg-stone-200 rounded w-1/3" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-10 bg-stone-200 rounded-xl" />
              <div className="h-10 bg-stone-200 rounded-xl" />
              <div className="h-10 bg-stone-200 rounded-xl" />
            </div>
          </div>
        )}

        {error && !isLoading && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && !isLoading && (
          <div className="p-5 sm:p-6 rounded-2xl bg-[#faf7f2] border border-stone-200 space-y-5 text-xs">
            {/* Top summary header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-sm sm:text-base text-[#005141]">
                  {result.claimCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(result.claimCode)}
                  aria-label="Copiar código de reclamo"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-stone-200 text-[11px] font-semibold text-stone-600 hover:text-[#005141] cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>

              <span
                className={`px-3 py-1 rounded-full font-bold border ${STATUS_LABELS[result.status].badgeClass}`}
              >
                {STATUS_LABELS[result.status].label}
              </span>
            </div>

            {/* 3-Step Legal Progress Timeline */}
            <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Progreso de atención">
              <li
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  stepIndex >= 1 ? 'bg-white border-emerald-200' : 'bg-stone-100/70 border-stone-200 opacity-60'
                }`}
              >
                <FileCheck2 className="w-4 h-4 text-[#005141] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#1c1917] block">1. Registrado</span>
                  <span className="text-[11px] text-stone-500">{formatLimaDateTime(result.submittedAt)}</span>
                </div>
              </li>

              <li
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  stepIndex >= 2
                    ? 'bg-white border-sky-200'
                    : 'bg-stone-100/70 border-stone-200 text-stone-500'
                }`}
              >
                <ClipboardCheck
                  className={`w-4 h-4 shrink-0 mt-0.5 ${stepIndex >= 2 ? 'text-sky-700' : 'text-stone-400'}`}
                />
                <div>
                  <span className="font-bold text-[#1c1917] block">2. En Revisión</span>
                  <span className="text-[11px] text-stone-500">
                    {stepIndex >= 2 ? 'Evaluado por soporte legal' : 'Pendiente de asignación'}
                  </span>
                </div>
              </li>

              <li
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  stepIndex >= 3
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-stone-100/70 border-stone-200 text-stone-500'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${stepIndex >= 3 ? 'text-emerald-700' : 'text-stone-400'}`}
                />
                <div>
                  <span className="font-bold text-[#1c1917] block">3. Respuesta Oficial</span>
                  <span className="text-[11px] text-stone-500">
                    {result.respondedAt
                      ? formatLimaDateTime(result.respondedAt)
                      : `Máx. ${formatLimaDate(result.maxResponseDate)}`}
                  </span>
                </div>
              </li>
            </ol>

            {/* Metadata + SLA */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-stone-600 bg-white p-3.5 rounded-xl border border-stone-200">
              <div>
                <span className="text-stone-400 block">Tipo y Bien:</span>
                <strong className="text-[#1c1917]">
                  {result.claimType} ({result.goodType})
                </strong>
              </div>
              <div>
                <span className="text-stone-400 block">Fecha límite legal (15 días hábiles):</span>
                <strong className="text-[#1c1917]">{formatLimaDate(result.maxResponseDate)}</strong>
              </div>
              <div className="flex items-center gap-1.5 font-semibold">
                <Clock className="w-4 h-4 text-[#005141] shrink-0" />
                <span>
                  {result.status === 'RESPONDIDO' || result.status === 'CERRADO'
                    ? 'Atendido dentro del libro'
                    : result.remainingBusinessDays > 0
                    ? `Quedan ${result.remainingBusinessDays} días hábiles`
                    : result.remainingBusinessDays === 0
                    ? 'Vence hoy'
                    : `Plazo vencido (${Math.abs(result.remainingBusinessDays)}d)`}
                </span>
              </div>
            </div>

            {/* Official Response */}
            {result.officialResponse && (
              <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-950 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Respuesta Oficial de JaldiShop</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-[11px] font-bold text-[#005141] hover:bg-emerald-100/50 cursor-pointer print:hidden"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Imprimir</span>
                  </button>
                </div>
                <p className="text-stone-800 whitespace-pre-line leading-relaxed text-xs sm:text-sm">
                  {result.officialResponse}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
