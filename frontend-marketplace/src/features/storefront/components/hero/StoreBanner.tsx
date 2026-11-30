'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Share2 } from 'lucide-react';
import { notify, notifyKeys } from '@/shared/utils/notify';

interface StoreBannerProps {
  bannerUrl?: string;
  storeName: string;
}

export function StoreBanner({ bannerUrl, storeName }: StoreBannerProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      notify.success('¡Enlace de la tienda copiado!', {
        id: notifyKeys.shareStore(storeName),
        description: `Compartiendo la tienda de ${storeName}.`,
      });
    }
  };

  const validBannerUrl = bannerUrl && failedUrl !== bannerUrl ? bannerUrl : null;

  return (
    <div className="relative w-full h-64 sm:h-76 lg:h-88 bg-[#003d31] overflow-hidden">
      {/* Portada Fotográfica Luminosa y Nítida */}
      {validBannerUrl ? (
        <div className="absolute inset-0">
          <Image
            key={validBannerUrl}
            src={validBannerUrl}
            alt={`Portada de ${storeName}`}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center transition-transform duration-700 hover:scale-105"
            onError={() => setFailedUrl(validBannerUrl)}
          />
          {/* Scrim sutil: protege la legibilidad de navegación manteniendo el brillo natural del pan y la tienda */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/40" />
        </div>
      ) : (
        /* Fondo Artesanal con Iluminación Cálida de Horno */
        <div className="absolute inset-0 bg-gradient-to-br from-[#005141] via-[#003d31] to-[#1c1917]">
          <div className="absolute top-0 right-1/4 w-[400px] h-[300px] bg-[#feae2c]/25 blur-[100px] pointer-events-none" />
          <div className="absolute bottom-0 left-10 w-[350px] h-[300px] bg-[#ea580c]/20 blur-[100px] pointer-events-none" />
          <div
            className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px]"
            aria-hidden="true"
          />
        </div>
      )}

      {/* Barra de Navegación Superior Flotante en Píldoras (rounded-full) */}
      <div className="absolute top-0 inset-x-0 z-20 pt-20 sm:pt-24">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 flex items-center justify-between">
          <Link
            href="/tiendas"
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-xs font-semibold text-white border border-white/20 transition-all hover:-translate-x-0.5 shadow-md"
          >
            <ArrowLeft className="w-4 h-4 text-[#feae2c]" />
            <span>Explorar tiendas</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-xs font-semibold text-white border border-white/20 transition-all cursor-pointer shadow-md hover:scale-105 active:scale-95"
              title="Compartir tienda"
              aria-label="Compartir tienda"
            >
              <Share2 className="w-3.5 h-3.5 text-[#feae2c]" />
              <span className="hidden sm:inline">Compartir</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
