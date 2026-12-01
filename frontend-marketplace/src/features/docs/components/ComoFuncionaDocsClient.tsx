'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Info,
  Lightbulb,
  Link2,
  Search,
  X,
} from 'lucide-react';
import { Container } from '@/shared/components/ui/Container';
import { cn } from '@/shared/utils/cn';
import {
  AUDIENCE_TABS,
  AudienceTab,
  CalloutVariant,
  FAQ_ITEMS,
  FaqItem,
  GUIDE_SECTIONS,
  GuideSection,
} from '@/features/docs/data/comoFuncionaData';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchesQuery(
  query: string,
  fields: Array<string | undefined>
): boolean {
  if (!query) return true;
  const normalizedQuery = normalizeText(query);
  return fields.some((field) =>
    field ? normalizeText(field).includes(normalizedQuery) : false
  );
}

const CALLOUT_STYLES: Record<
  CalloutVariant,
  { label: string; border: string; bg: string; text: string; Icon: typeof Info }
> = {
  nota: {
    label: 'Nota',
    border: 'border-[#e7e0d6]',
    bg: 'bg-[#f7f3ec]',
    text: 'text-[#57534e]',
    Icon: Info,
  },
  tip: {
    label: 'Tip',
    border: 'border-[#ccfbf1]',
    bg: 'bg-[#f0fdfa]',
    text: 'text-[#005141]',
    Icon: Lightbulb,
  },
  importante: {
    label: 'Importante',
    border: 'border-amber-300',
    bg: 'bg-[#fffbeb]',
    text: 'text-[#b45309]',
    Icon: AlertCircle,
  },
};

export function ComoFuncionaDocsClient() {
  const [activeTab, setActiveTab] = useState<AudienceTab>('compradores');
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [activeSectionId, setActiveSectionId] = useState<string>('franjas');
  const [copiedFaqId, setCopiedFaqId] = useState<string | null>(null);

  const tabRefs = useRef<Record<AudienceTab, HTMLButtonElement | null>>({
    compradores: null,
    comercios: null,
  });

  const normalizedQuery = searchQuery.trim();

  const filteredSections = useMemo(() => {
    return GUIDE_SECTIONS.filter((section) => {
      if (section.audience !== activeTab) return false;
      if (!normalizedQuery) return true;
      const stepTexts = section.steps?.flatMap((s) => [s.title, s.detail]) ?? [];
      const calloutTexts =
        section.callouts?.flatMap((c) => [c.title, c.body]) ?? [];
      return matchesQuery(normalizedQuery, [
        section.title,
        section.summary,
        ...section.paragraphs,
        ...stepTexts,
        ...calloutTexts,
        ...section.keywords,
      ]);
    });
  }, [activeTab, normalizedQuery]);

  const filteredFaqs = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      if (item.audience !== activeTab) return false;
      if (!normalizedQuery) return true;
      return matchesQuery(normalizedQuery, [
        item.question,
        item.answer,
        item.categoryLabel,
        ...item.keywords,
      ]);
    });
  }, [activeTab, normalizedQuery]);

  const faqGroups = useMemo(() => {
    const groups = new Map<string, { label: string; items: FaqItem[] }>();
    for (const item of filteredFaqs) {
      const existing = groups.get(item.category);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(item.category, { label: item.categoryLabel, items: [item] });
      }
    }
    return Array.from(groups.entries()).map(([category, data]) => ({
      category,
      ...data,
    }));
  }, [filteredFaqs]);

  const otherAudience: AudienceTab =
    activeTab === 'compradores' ? 'comercios' : 'compradores';

  const otherAudienceMatchCount = useMemo(() => {
    if (!normalizedQuery) return 0;
    const secCount = GUIDE_SECTIONS.filter(
      (s) =>
        s.audience === otherAudience &&
        matchesQuery(normalizedQuery, [
          s.title,
          s.summary,
          ...s.paragraphs,
          ...s.keywords,
        ])
    ).length;
    const faqCount = FAQ_ITEMS.filter(
      (f) =>
        f.audience === otherAudience &&
        matchesQuery(normalizedQuery, [f.question, f.answer, ...f.keywords])
    ).length;
    return secCount + faqCount;
  }, [normalizedQuery, otherAudience]);

  const tocItems = useMemo(() => {
    const items = filteredSections.map((s) => ({
      id: s.id,
      label: s.navLabel,
    }));
    if (filteredFaqs.length > 0) {
      items.push({ id: 'faq', label: 'Preguntas frecuentes' });
    }
    return items;
  }, [filteredSections, filteredFaqs.length]);

  useEffect(() => {
    if (tocItems.length > 0 && !tocItems.some((i) => i.id === activeSectionId)) {
      setActiveSectionId(tocItems[0].id);
    }
  }, [tocItems, activeSectionId]);

  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const targetFaq = FAQ_ITEMS.find((item) => item.id === hash);
    if (targetFaq) {
      setActiveTab(targetFaq.audience);
      setOpenFaqIds((prev) => ({ ...prev, [targetFaq.id]: true }));
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      return;
    }

    const ids = tocItems.map((t) => t.id);
    if (ids.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-140px 0px -60% 0px',
        threshold: 0.1,
      }
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [tocItems]);

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const nextIndex =
      event.key === 'ArrowRight'
        ? (currentIndex + 1) % AUDIENCE_TABS.length
        : (currentIndex - 1 + AUDIENCE_TABS.length) % AUDIENCE_TABS.length;
    const nextTab = AUDIENCE_TABS[nextIndex].id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyFaqAnchor = (id: string) => {
    const url = `${window.location.origin}/como-funciona#${id}`;
    window.history.replaceState(null, '', `#${id}`);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedFaqId(id);
    window.setTimeout(() => {
      setCopiedFaqId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const totalMatches = filteredSections.length + filteredFaqs.length;
  const activePanelId = `panel-${activeTab}`;

  return (
    <div className="bg-[#faf7f2] text-[#1c1917]">
      {/* Compact dark editorial header matching JaldiShop CompanyLayout */}
      <header className="pt-28 sm:pt-32 pb-8 bg-gradient-to-b from-[#072720] to-[#02090a] text-white border-b border-[#1e2c31]">
        <Container size="lg">
          <div className="max-w-3xl space-y-5">
            <div className="space-y-2.5">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-white">
                Guía de uso de JaldiShop
              </h1>
              <p className="text-base text-[#99b3ad] leading-relaxed">
                Documentación práctica sobre franjas horarias reales, pagos, exoneración de tarifa de servicio, cupones y gestión de pedidos.
              </p>
            </div>

            {/* Instant Search */}
            <div className="relative max-w-xl">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#99b3ad]"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar franjas, tarifa de servicio, cupones, Yape..."
                aria-label="Buscar en la guía y preguntas frecuentes"
                className="w-full rounded-xl border border-[#1e2c31] bg-[#061a1c] pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#99b3ad]/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36f4a4] focus-visible:border-[#36f4a4] transition-colors motion-reduce:transition-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Borrar texto de búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#99b3ad] hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36f4a4]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="sr-only" aria-live="polite">
              {normalizedQuery
                ? `${totalMatches} resultados encontrados para ${searchQuery}`
                : ''}
            </div>

            {/* Audience Tabs */}
            <div
              role="tablist"
              aria-label="Audiencia de la guía"
              className="inline-flex p-1 rounded-xl bg-[#061a1c] border border-[#1e2c31] gap-1"
            >
              {AUDIENCE_TABS.map((tab, index) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={cn(
                      'px-4 py-2 rounded-lg text-sm font-medium transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36f4a4] cursor-pointer',
                      isSelected
                        ? 'bg-[#36f4a4] text-[#02090a] font-semibold'
                        : 'text-[#99b3ad] hover:text-white'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Container>
      </header>

      {/* Mobile sticky quick-jump bar (cleared below fixed Navbar + AnnouncementBar) */}
      {tocItems.length > 0 && (
        <nav
          aria-label="Navegación rápida de secciones"
          className="lg:hidden sticky top-24 sm:top-28 z-20 bg-[#faf7f2]/95 backdrop-blur-sm border-b border-[#e7e0d6]"
        >
          <Container size="lg">
            <ul className="flex items-center gap-2 py-2.5 overflow-x-auto no-scrollbar">
              {tocItems.map((item) => {
                const isActive = activeSectionId === item.id;
                return (
                  <li key={item.id} className="shrink-0">
                    <a
                      href={`#${item.id}`}
                      onClick={() => setActiveSectionId(item.id)}
                      className={cn(
                        'inline-block px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141]',
                        isActive
                          ? 'bg-[#005141] text-white'
                          : 'text-[#57534e] hover:text-[#1c1917] bg-white border border-[#e7e0d6]'
                      )}
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </Container>
        </nav>
      )}

      {/* Main 2-column docs layout on Warm Modern Retail surface */}
      <Container size="lg" className="py-10 sm:py-14">
        <div
          id={activePanelId}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 items-start"
        >
          {/* Desktop sticky TOC sidebar cleared below fixed Navbar */}
          <aside className="hidden lg:block sticky top-28 self-start max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
            <nav aria-label="Tabla de contenidos" className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e] mb-3">
                  En esta guía
                </p>
                {tocItems.length > 0 ? (
                  <ul className="space-y-1 border-l border-[#e7e0d6]">
                    {tocItems.map((item) => {
                      const isActive = activeSectionId === item.id;
                      return (
                        <li key={item.id}>
                          <a
                            href={`#${item.id}`}
                            onClick={() => setActiveSectionId(item.id)}
                            aria-current={isActive ? 'location' : undefined}
                            className={cn(
                              'block pl-3.5 py-1.5 text-sm border-l-2 -ml-px transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] rounded-r-md',
                              isActive
                                ? 'border-[#005141] text-[#005141] font-semibold bg-[#f0fdfa]'
                                : 'border-transparent text-[#57534e] hover:text-[#1c1917] hover:border-[#d6cfc4]'
                            )}
                          >
                            {item.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-[#78716c]">Sin secciones activas</p>
                )}
              </div>

              <div className="pt-4 border-t border-[#e7e0d6] space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                  Accesos directos
                </p>
                <ul className="space-y-1.5 text-sm">
                  <li>
                    <Link
                      href="/tiendas"
                      className="text-[#57534e] hover:text-[#005141] transition-colors motion-reduce:transition-none"
                    >
                      Explorar tiendas
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/productos"
                      className="text-[#57534e] hover:text-[#005141] transition-colors motion-reduce:transition-none"
                    >
                      Catálogo de productos
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/mis-pedidos"
                      className="text-[#57534e] hover:text-[#005141] transition-colors motion-reduce:transition-none"
                    >
                      Mis pedidos
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/mi-jaldishop/direcciones"
                      className="text-[#57534e] hover:text-[#005141] transition-colors motion-reduce:transition-none"
                    >
                      Direcciones guardadas
                    </Link>
                  </li>
                </ul>
              </div>
            </nav>
          </aside>

          {/* Main documentation column */}
          <div className="max-w-3xl min-w-0 space-y-14">
            {totalMatches === 0 ? (
              <div
                role="status"
                className="rounded-2xl border border-[#e7e0d6] bg-white p-8 space-y-4 shadow-xs"
              >
                <h2 className="font-display text-xl font-semibold text-[#1c1917]">
                  No encontramos resultados para &ldquo;{searchQuery}&rdquo;
                </h2>
                <p className="text-sm text-[#57534e] leading-relaxed">
                  Prueba con términos como{' '}
                  <span className="font-semibold text-[#1c1917]">franjas</span>,{' '}
                  <span className="font-semibold text-[#1c1917]">tarifa</span>,{' '}
                  <span className="font-semibold text-[#1c1917]">cupones</span> o{' '}
                  <span className="font-semibold text-[#1c1917]">WhatsApp</span>.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-4 py-2 rounded-xl bg-[#005141] text-sm font-semibold text-white hover:bg-[#003d31] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] cursor-pointer"
                  >
                    Limpiar búsqueda
                  </button>
                  {otherAudienceMatchCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab(otherAudience)}
                      className="px-4 py-2 rounded-xl border border-[#e7e0d6] bg-[#f7f3ec] text-sm font-medium text-[#1c1917] hover:bg-[#f0eae0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] cursor-pointer"
                    >
                      Ver {otherAudienceMatchCount} resultados en{' '}
                      {otherAudience === 'compradores'
                        ? 'Para Compradores'
                        : 'Para Comercios'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {filteredSections.map((section) => (
                  <GuideSectionBlock key={section.id} section={section} />
                ))}

                {/* Interactive FAQ by category */}
                {faqGroups.length > 0 && (
                  <section
                    id="faq"
                    aria-labelledby="faq-heading"
                    className="scroll-mt-36 pt-10 border-t border-[#e7e0d6] space-y-8"
                  >
                    <div className="space-y-2">
                      <h2
                        id="faq-heading"
                        className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#1c1917]"
                      >
                        Preguntas frecuentes
                      </h2>
                      <p className="text-sm sm:text-base text-[#57534e]">
                        Respuestas directas organizadas por categoría. Cada pregunta tiene un enlace compartible.
                      </p>
                    </div>

                    <div className="space-y-8">
                      {faqGroups.map((group) => (
                        <div key={group.category} className="space-y-3">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#005141]">
                            {group.label}
                          </h3>
                          <div className="divide-y divide-[#e7e0d6] rounded-2xl border border-[#e7e0d6] bg-white shadow-xs">
                            {group.items.map((item) => {
                              const isOpen = Boolean(openFaqIds[item.id]);
                              const buttonId = `${item.id}-trigger`;
                              const panelId = `${item.id}-panel`;
                              return (
                                <div key={item.id} id={item.id} className="scroll-mt-36">
                                  <h4 className="m-0">
                                    <button
                                      id={buttonId}
                                      type="button"
                                      aria-expanded={isOpen}
                                      aria-controls={panelId}
                                      onClick={() => toggleFaq(item.id)}
                                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-semibold text-[#1c1917] hover:bg-[#f7f3ec]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#005141] transition-colors motion-reduce:transition-none cursor-pointer"
                                    >
                                      <span>{item.question}</span>
                                      <ChevronDown
                                        aria-hidden="true"
                                        className={cn(
                                          'w-4 h-4 shrink-0 text-[#57534e] transition-transform duration-200 motion-reduce:transition-none',
                                          isOpen && 'rotate-180 text-[#005141]'
                                        )}
                                      />
                                    </button>
                                  </h4>
                                  <div
                                    id={panelId}
                                    role="region"
                                    aria-labelledby={buttonId}
                                    hidden={!isOpen}
                                    className="px-5 pb-5 pt-1 text-sm text-[#57534e] leading-relaxed space-y-3"
                                  >
                                    <p>{item.answer}</p>
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyFaqAnchor(item.id)}
                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534e] hover:text-[#005141] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] rounded px-1 py-0.5 cursor-pointer"
                                      >
                                        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>
                                          {copiedFaqId === item.id
                                            ? 'Enlace copiado'
                                            : 'Copiar enlace de esta pregunta'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Contextual bottom quick-links */}
                <section
                  aria-label="Accesos rápidos de JaldiShop"
                  className="pt-8 border-t border-[#e7e0d6]"
                >
                  <div className="rounded-2xl border border-[#e7e0d6] bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg font-semibold text-[#1c1917]">
                        ¿Listo para continuar?
                      </h2>
                      <p className="text-sm text-[#57534e]">
                        Explora comercios activos, revisa tus pedidos o actualiza tus direcciones.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <Link
                        href="/tiendas"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005141] text-white text-sm font-semibold hover:bg-[#003d31] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141]"
                      >
                        <span>Explorar tiendas</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/mis-pedidos"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#e7e0d6] bg-[#f7f3ec] text-sm font-medium text-[#1c1917] hover:bg-[#f0eae0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141]"
                      >
                        <span>Ver mis pedidos</span>
                      </Link>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}

function GuideSectionBlock({ section }: { section: GuideSection }) {
  return (
    <section
      id={section.id}
      aria-labelledby={`${section.id}-heading`}
      className="scroll-mt-36 space-y-5"
    >
      <div className="space-y-2">
        <h2
          id={`${section.id}-heading`}
          className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#1c1917]"
        >
          {section.title}
        </h2>
        <p className="text-base text-[#1c1917]/85 leading-relaxed font-medium">
          {section.summary}
        </p>
      </div>

      <div className="space-y-3 text-sm sm:text-base text-[#57534e] leading-relaxed max-w-[70ch]">
        {section.paragraphs.map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>

      {section.steps && section.steps.length > 0 && (
        <ol className="space-y-3 pt-1">
          {section.steps.map((step, idx) => (
            <li
              key={step.title}
              className="flex items-start gap-3.5 rounded-xl border border-[#e7e0d6] bg-white px-4 py-3.5 shadow-xs"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f0fdfa] border border-[#ccfbf1] text-xs font-bold text-[#005141] tabular-nums mt-0.5"
              >
                {idx + 1}
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#1c1917]">
                  {step.title}
                </p>
                <p className="text-sm text-[#57534e] leading-relaxed">
                  {step.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {section.examples && section.examples.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#e7e0d6] bg-white shadow-xs">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e7e0d6] bg-[#f7f3ec] text-xs uppercase tracking-wider text-[#57534e]">
                <th scope="col" className="py-3 px-4 font-semibold">
                  Ejemplo en S/
                </th>
                <th scope="col" className="py-3 px-4 font-semibold">
                  Subtotal
                </th>
                <th scope="col" className="py-3 px-4 font-semibold">
                  Tarifa de servicio
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e7e0d6]">
              {section.examples.map((row) => (
                <tr key={row.scenario}>
                  <td className="py-3.5 px-4 text-[#1c1917]">
                    <div className="font-semibold">{row.scenario}</div>
                    <div className="text-xs text-[#57534e] mt-0.5">
                      {row.totalNote}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-[#1c1917] font-semibold tabular-nums whitespace-nowrap">
                    {row.subtotal}
                  </td>
                  <td className="py-3.5 px-4 text-[#005141] font-semibold tabular-nums whitespace-nowrap">
                    {row.serviceFee}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {section.callouts && section.callouts.length > 0 && (
        <div className="space-y-3">
          {section.callouts.map((callout) => {
            const style = CALLOUT_STYLES[callout.variant];
            const Icon = style.Icon;
            return (
              <div
                key={callout.title}
                className={cn(
                  'rounded-xl border p-4 space-y-1.5',
                  style.border,
                  style.bg
                )}
              >
                <div
                  className={cn(
                    'flex items-center gap-2 text-xs font-bold uppercase tracking-wider',
                    style.text
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{style.label}</span>
                </div>
                <p className="text-sm font-semibold text-[#1c1917]">
                  {callout.title}
                </p>
                <p className="text-sm text-[#57534e] leading-relaxed">
                  {callout.body}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {section.cta && (
        <div className="pt-1">
          {section.cta.external ? (
            <a
              href={section.cta.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005141] hover:text-[#003d31] hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] rounded"
            >
              <span>{section.cta.label}</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
          ) : (
            <Link
              href={section.cta.href}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005141] hover:text-[#003d31] hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005141] rounded"
            >
              <span>{section.cta.label}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
