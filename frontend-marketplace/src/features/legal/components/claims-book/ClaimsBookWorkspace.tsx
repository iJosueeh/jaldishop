'use client';

import React, { useEffect, useState } from 'react';
import { FileEdit, Search } from 'lucide-react';
import { ClaimsBookForm } from './ClaimsBookForm';
import { ClaimsBookLookup } from './ClaimsBookLookup';

type ActiveTab = 'registrar' | 'consultar';

export function ClaimsBookWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('registrar');
  const [lookupCode, setLookupCode] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const codeParam = params.get('code');
    if (tabParam === 'consultar' || codeParam) {
      setActiveTab('consultar');
    }
    if (codeParam) {
      setLookupCode(codeParam.trim().toUpperCase());
    }
  }, []);

  const handleOpenLookup = (claimCode?: string) => {
    if (claimCode) {
      setLookupCode(claimCode);
    }
    setActiveTab('consultar');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Accessible Tab Switcher */}
      <div
        role="tablist"
        aria-label="Opciones del Libro de Reclamaciones"
        className="inline-flex w-full sm:w-auto p-1.5 rounded-2xl bg-stone-200/70 border border-stone-200 gap-1.5 print:hidden"
      >
        <button
          id="tab-registrar"
          type="button"
          role="tab"
          aria-selected={activeTab === 'registrar'}
          aria-controls="panel-registrar"
          onClick={() => setActiveTab('registrar')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'registrar'
              ? 'bg-white text-[#005141] shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <FileEdit className="w-4 h-4" />
          <span>Registrar Reclamación</span>
        </button>

        <button
          id="tab-consultar"
          type="button"
          role="tab"
          aria-selected={activeTab === 'consultar'}
          aria-controls="panel-consultar"
          onClick={() => setActiveTab('consultar')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'consultar'
              ? 'bg-white text-[#005141] shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>Consultar Estado</span>
        </button>
      </div>

      {/* Panels */}
      <div
        id="panel-registrar"
        role="tabpanel"
        aria-labelledby="tab-registrar"
        hidden={activeTab !== 'registrar'}
      >
        {activeTab === 'registrar' && (
          <ClaimsBookForm onGoToLookup={handleOpenLookup} />
        )}
      </div>

      <div
        id="panel-consultar"
        role="tabpanel"
        aria-labelledby="tab-consultar"
        hidden={activeTab !== 'consultar'}
      >
        {activeTab === 'consultar' && <ClaimsBookLookup initialCode={lookupCode} />}
      </div>
    </div>
  );
}
