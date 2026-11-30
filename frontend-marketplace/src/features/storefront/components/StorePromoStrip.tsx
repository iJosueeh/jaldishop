'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Copy, Tag } from 'lucide-react';
import { PublicStorePromo } from '../types/storefront.types';

interface StorePromoStripProps {
  storeId: string;
  storeSlug: string;
  promos: PublicStorePromo[];
}

function formatDiscountLabel(promo: PublicStorePromo): string {
  if (promo.discountType === 'PERCENTAGE') {
    const val = Number(promo.discountValue);
    return `${Number.isInteger(val) ? val : val.toFixed(2)}% DCTO`;
  }
  return `S/ ${Number(promo.discountValue).toFixed(2)} DCTO`;
}

function formatEndDate(endsAt: string | null): string | null {
  if (!endsAt) return null;
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  });
}

export function StorePromoStrip({ storeId, storeSlug, promos }: StorePromoStripProps) {
  const router = useRouter();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  if (!promos || promos.length === 0) {
    return null;
  }

  const handleCopy = async (code: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      setAnnouncement(`Código ${code} copiado al portapapeles.`);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2400);
    } catch {
      setAnnouncement(`No se pudo copiar automáticamente. Usa el código ${code}.`);
    }
  };

  const handleUseInCheckout = (code: string) => {
    try {
      sessionStorage.setItem(`jaldishop_pending_promo_${storeId}`, code);
    } catch {
      // Storage is optional
    }
    router.push(`/checkout?store=${encodeURIComponent(storeSlug)}&promo=${encodeURIComponent(code)}`);
  };

  return (
    <section
      aria-label="Cupones disponibles de la tienda"
      className="border-b border-[#e7e0d6] bg-[#f8f5ef]"
    >
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10 xl:px-12 py-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-[#005141] shrink-0">
            <Tag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Cupones activos en esta tienda</span>
          </div>

          <ul className="flex flex-wrap items-center gap-2.5">
            {promos.map((promo) => {
              const isCopied = copiedCode === promo.code;
              const formattedEnd = formatEndDate(promo.endsAt);

              return (
                <li
                  key={promo.code}
                  className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2 shadow-2xs"
                >
                  <span className="font-mono text-xs font-extrabold tracking-wider text-[#1c1917] bg-[#f5f2eb] px-2 py-1 rounded-md border border-[#e7e0d6]">
                    {promo.code}
                  </span>

                  <span className="text-xs font-bold text-[#005141] tabular-nums">
                    {formatDiscountLabel(promo)}
                  </span>

                  {promo.minOrderAmount !== null && Number(promo.minOrderAmount) > 0 && (
                    <span className="text-xs text-[#57534e] tabular-nums">
                      Mín. S/ {Number(promo.minOrderAmount).toFixed(2)}
                    </span>
                  )}

                  {formattedEnd && (
                    <span className="text-xs text-[#78716c]">
                      Hasta {formattedEnd}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => handleCopy(promo.code)}
                      aria-label={`Copiar código ${promo.code}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1c1917] hover:bg-[#f5f2eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005141] transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#005141]" aria-hidden="true" />
                          <span className="text-[#005141]">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#57534e]" aria-hidden="true" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUseInCheckout(promo.code)}
                      aria-label={`Usar ${promo.code} en checkout`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#005141] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003d31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005141] transition-colors cursor-pointer"
                    >
                      <span>Usar</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div role="status" aria-live="polite" className="sr-only">
          {announcement}
        </div>
      </div>
    </section>
  );
}
