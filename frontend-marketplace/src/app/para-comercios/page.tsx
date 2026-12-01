import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { Container } from '@/shared/components/ui/Container';
import { Footer } from '@/shared/components/layout/Footer';
import { env } from '@/core/config/env';
import {
  MERCHANT_CAPABILITIES,
  MERCHANT_COMPARISON_ROWS,
  MERCHANT_SECTORS,
} from '@/features/company/data/paraComerciosData';

export const metadata: Metadata = {
  title: 'Para Comercios MYPE | JaldiShop',
  description:
    'Abre tu tienda en JaldiShop sin costo de apertura: ordena tus pedidos por franjas reales, cobra con Mercado Pago, Yape o Plin y evita la sobreventa.',
};

export default function ParaComerciosPage() {
  const registerHref = new URL('/register', env.merchantUrl).href;

  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#1c1917] flex flex-col">
      {/* Compact dark editorial header */}
      <header className="pt-28 sm:pt-32 pb-12 bg-gradient-to-b from-[#072720] to-[#02090a] text-white border-b border-[#1e2c31]">
        <Container size="lg">
          <div className="max-w-3xl space-y-5">
            <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.02em] text-white leading-tight">
              Organiza tus pedidos sin saturar tu cocina ni tu WhatsApp
            </h1>
            <p className="text-base sm:text-lg text-[#99b3ad] leading-relaxed">
              Abre tu catálogo con enlace propio, fija tus cupos por franja horaria y recibe pagos verificados con Mercado Pago, Yape o Plin.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href={registerHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#36f4a4] text-[#02090a] text-sm sm:text-base font-semibold hover:bg-[#2be094] transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36f4a4]"
              >
                <span>Crear mi Tienda Gratis</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <Link
                href="/tiendas"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#1e2c31] bg-[#061a1c] text-white text-sm sm:text-base font-medium hover:border-[#36f4a4]/60 transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36f4a4]"
              >
                <span>Ver tiendas activas</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </header>

      <main className="flex-1 py-12 sm:py-16 space-y-16">
        {/* 1. Rubros ideales */}
        <section aria-labelledby="rubros-heading">
          <Container size="lg">
            <div className="max-w-2xl space-y-2 mb-8">
              <h2
                id="rubros-heading"
                className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#1c1917]"
              >
                Pensado para negocios que trabajan bajo pedido
              </h2>
              <p className="text-base text-[#57534e] leading-relaxed">
                Cada rubro tiene cuellos de botella distintos. JaldiShop ordena la demanda según tu capacidad real de producción.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {MERCHANT_SECTORS.map((sector) => (
                <article
                  key={sector.id}
                  className="rounded-2xl border border-[#e7e0d6] bg-white p-6 space-y-3 shadow-xs"
                >
                  <h3 className="font-display text-lg font-semibold text-[#1c1917]">
                    {sector.name}
                  </h3>
                  <p className="text-sm text-[#57534e] leading-relaxed">
                    <span className="font-semibold text-[#1c1917]">Reto: </span>
                    {sector.challenge}
                  </p>
                  <p className="text-sm text-[#005141] leading-relaxed bg-[#f0fdfa] border border-[#ccfbf1] rounded-xl px-3.5 py-2.5">
                    <span className="font-semibold">Con JaldiShop: </span>
                    {sector.solution}
                  </p>
                </article>
              ))}
            </div>
          </Container>
        </section>

        {/* 2. Qué incluye tu tienda */}
        <section aria-labelledby="incluye-heading">
          <Container size="lg">
            <div className="max-w-2xl space-y-2 mb-8">
              <h2
                id="incluye-heading"
                className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#1c1917]"
              >
                Qué incluye tu tienda en JaldiShop
              </h2>
              <p className="text-base text-[#57534e] leading-relaxed">
                Herramientas listas para operar desde el primer día sin programar ni contratar desarrollos propios.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MERCHANT_CAPABILITIES.map((cap) => (
                <li
                  key={cap.id}
                  className="rounded-2xl border border-[#e7e0d6] bg-white p-5 space-y-2 shadow-xs"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="w-5 h-5 text-[#005141] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-base font-semibold text-[#1c1917]">
                      {cap.title}
                    </h3>
                  </div>
                  <p className="text-sm text-[#57534e] leading-relaxed pl-7">
                    {cap.description}
                  </p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        {/* 3. Comparativa operativa */}
        <section aria-labelledby="comparativa-heading">
          <Container size="lg">
            <div className="max-w-2xl space-y-2 mb-6">
              <h2
                id="comparativa-heading"
                className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#1c1917]"
              >
                Venta por chat tradicional vs. Tienda en JaldiShop
              </h2>
              <p className="text-base text-[#57534e] leading-relaxed">
                Reduce mensajes repetitivos y errores de coordinación manteniendo el trato directo con tus clientes.
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#e7e0d6] bg-white shadow-xs">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e7e0d6] bg-[#f7f3ec] text-xs uppercase tracking-wider text-[#57534e]">
                    <th scope="col" className="py-3.5 px-5 font-semibold">
                      Aspecto operativo
                    </th>
                    <th scope="col" className="py-3.5 px-5 font-semibold">
                      Chat tradicional
                    </th>
                    <th scope="col" className="py-3.5 px-5 font-semibold text-[#005141]">
                      Tienda en JaldiShop
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e7e0d6]">
                  {MERCHANT_COMPARISON_ROWS.map((row) => (
                    <tr key={row.criterion}>
                      <td className="py-4 px-5 font-semibold text-[#1c1917]">
                        {row.criterion}
                      </td>
                      <td className="py-4 px-5 text-[#57534e]">
                        {row.traditionalChat}
                      </td>
                      <td className="py-4 px-5 text-[#005141] font-medium">
                        {row.jaldishopStore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Container>
        </section>

        {/* 4. Transparencia comercial + puente a /como-funciona */}
        <section aria-label="Apertura y guía operativa">
          <Container size="lg">
            <div className="rounded-2xl border border-[#e7e0d6] bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 shadow-xs">
              <div className="max-w-2xl space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#005141]">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Sin costo de apertura</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#1c1917]">
                  Empieza con S/ 0 de apertura y revisa la guía operativa completa
                </h2>
                <p className="text-sm sm:text-base text-[#57534e] leading-relaxed">
                  Crear tu tienda es gratuito y sin mensualidad fija inicial. Si deseas conocer paso a paso cómo configurar franjas, catálogo y liquidaciones antes de registrarte, revisa nuestra documentación.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <a
                  href={registerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#005141] text-white text-sm font-semibold hover:bg-[#003d31] transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141]"
                >
                  <span>Crear mi Tienda Gratis</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <Link
                  href="/como-funciona"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#e7e0d6] bg-[#f7f3ec] text-[#1c1917] text-sm font-semibold hover:bg-[#f0eae0] transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141]"
                >
                  <BookOpen className="w-4 h-4 text-[#005141]" aria-hidden="true" />
                  <span>Ver guía para comercios</span>
                </Link>
              </div>
            </div>
          </Container>
        </section>
      </main>

      <Footer />
    </div>
  );
}
