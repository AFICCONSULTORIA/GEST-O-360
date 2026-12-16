import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  FileCheck2,
  Calculator,
  BookOpen,
  Scale,
  TrendingUp,
  Sun,
  Moon,
  ArrowLeft,
  Landmark,
  Sparkles,
  Send,
} from 'lucide-react';
import type { Institution } from '../types';
import type { RtcClassificacaoTributaria } from '../types/rtc';
import { AuditorUnifiedWorkspace } from '../components/fiscal/AuditorUnifiedWorkspace';
import { RtcTaxCalculatorTab } from '../components/fiscal/RtcTaxCalculatorTab';
import { RtcClassTribLookup } from '../components/fiscal/RtcClassTribLookup';
import { NfseNacionalEmitterTab } from '../components/fiscal/NfseNacionalEmitterTab';
import { RtcContractRebalanceModal } from '../modules/Contracts/components/RtcContractRebalanceModal';
import { IbsRevenueProjectionPanel } from '../modules/AdminFinancas/IbsRevenueProjectionPanel';

interface PublicNotaFiscalAuditorProps {
  darkMode?: boolean;
  setDarkMode?: (val: boolean) => void;
  currentInstitution?: Institution | null;
  onNavigateHome?: () => void;
}

type CentralTab = 'auditor' | 'emitir' | 'calculadora' | 'cclasstrib' | 'reequilibrio' | 'projecao_ibs';

const TABS: Array<{
  id: CentralTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { id: 'auditor', label: 'Auditar Nota (XML / PDF)', shortLabel: 'Auditar', icon: FileCheck2 },
  { id: 'emitir', label: 'Emitir NFS-e Nacional', shortLabel: 'Emitir NFS-e', icon: Send },
  { id: 'calculadora', label: 'Calculadora IBS / CBS', shortLabel: 'Calculadora', icon: Calculator },
  { id: 'cclasstrib', label: 'Tabela cClassTrib', shortLabel: 'cClassTrib', icon: BookOpen },
  { id: 'reequilibrio', label: 'Reequilíbrio Contratos', shortLabel: 'Reequilíbrio', icon: Scale },
  { id: 'projecao_ibs', label: 'Projeção IBS (LDO/LOA)', shortLabel: 'Projeção IBS', icon: TrendingUp },
];

export const PublicNotaFiscalAuditor: React.FC<PublicNotaFiscalAuditorProps> = ({
  darkMode = false,
  setDarkMode,
  currentInstitution,
  onNavigateHome,
}) => {
  const [activeTab, setActiveTab] = useState<CentralTab>('auditor');
  const [selectedClassTrib, setSelectedClassTrib] = useState<RtcClassificacaoTributaria | null>(null);
  const [externalXmlRequest, setExternalXmlRequest] = useState<{
    xml: string;
    label: string;
    nonce: number;
  } | null>(null);
  const [isRebalanceModalOpen, setIsRebalanceModalOpen] = useState(false);

  const handleGenerateAndAuditXml = (xml: string, label: string) => {
    setExternalXmlRequest({ xml, label, nonce: Date.now() });
    setActiveTab('auditor');
  };

  const handleApplyClassTribToCalculator = (item: RtcClassificacaoTributaria) => {
    setSelectedClassTrib(item);
    setActiveTab('calculadora');
  };

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 pb-20 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
          {/* CABEÇALHO EXECUTIVO DA CENTRAL DA REFORMA TRIBUTÁRIA */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-indigo-900/40 print:hidden">
            <div className="absolute -right-24 -top-24 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute left-1/3 -bottom-24 w-72 h-72 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col gap-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-emerald-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-1 ring-white/20 shrink-0">
                    <Landmark size={28} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight">
                        Central Municipal da Reforma Tributária
                      </h1>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded-full text-[10px] font-black uppercase tracking-wider">
                        <ShieldCheck size={12} /> Motor RTC RFB • LC 214/2025
                      </span>
                    </div>
                    <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
                      {currentInstitution?.name
                        ? `${currentInstitution.name} — Auditoria oficial de NF-e/NFS-e (NT 2026.010 e NT 008), catálogo cClassTrib da Receita Federal, reequilíbrio de contratos e projeção IBS.`
                        : 'Auditoria oficial de NF-e/NFS-e (NT 2026.010 e NT 008), catálogo cClassTrib da Receita Federal, calculadora IBS/CBS, reequilíbrio contratual e projeção LDO/LOA.'}
                    </p>
                  </div>
                </div>

                {/* Controles de Topo */}
                <div className="flex items-center gap-2 self-start lg:self-center shrink-0">
                  {onNavigateHome && (
                    <button
                      type="button"
                      onClick={onNavigateHome}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowLeft size={14} /> Voltar
                    </button>
                  )}
                  {setDarkMode && (
                    <button
                      type="button"
                      onClick={() => setDarkMode(!darkMode)}
                      title={darkMode ? 'Modo Claro' : 'Modo Escuro'}
                      className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white transition cursor-pointer"
                    >
                      {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                    </button>
                  )}
                </div>
              </div>

              {/* NAVEGAÇÃO PRINCIPAL EM 5 ABAS */}
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/60 backdrop-blur-md p-1.5 rounded-2xl border border-white/10">
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-lg shadow-indigo-500/25'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon size={15} />
                      <span className="hidden md:inline">{tab.label}</span>
                      <span className="md:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CONTEÚDO DA ABA ATIVA */}
          <AnimatePresence mode="wait">
            {activeTab === 'auditor' && (
              <motion.div
                key="auditor"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <AuditorUnifiedWorkspace
                  currentInstitution={currentInstitution}
                  externalXmlRequest={externalXmlRequest}
                />
              </motion.div>
            )}

            {activeTab === 'emitir' && (
              <motion.div
                key="emitir"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <NfseNacionalEmitterTab
                  currentInstitution={currentInstitution}
                  onAuditEmittedXml={handleGenerateAndAuditXml}
                />
              </motion.div>
            )}

            {activeTab === 'calculadora' && (
              <motion.div
                key="calculadora"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <RtcTaxCalculatorTab
                  selectedClassTrib={selectedClassTrib}
                  onGenerateAndAuditXml={handleGenerateAndAuditXml}
                />
              </motion.div>
            )}

            {activeTab === 'cclasstrib' && (
              <motion.div
                key="cclasstrib"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <RtcClassTribLookup onSelectCode={handleApplyClassTribToCalculator} />
              </motion.div>
            )}

            {activeTab === 'reequilibrio' && (
              <motion.div
                key="reequilibrio"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-8 shadow-sm space-y-6"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20 shrink-0">
                      <Scale size={24} />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-neutral-900 dark:text-white">
                        Simulador de Reequilíbrio Econômico-Financeiro de Contratos
                      </h2>
                      <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1 max-w-2xl">
                        Confronte pedidos de aditivo de fornecedores durante a transição 2026–2033 contra o impacto tributário real da LC nº 214/2025, considerando créditos não-cumulativos e reduções oficiais de `cClassTrib` (Cesta Básica, Saúde, Educação e Medicamentos).
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsRebalanceModalOpen(true)}
                    className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    <Sparkles size={15} /> Abrir Simulador Completo
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                    <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                      Ano-Teste 2026 (Art. 348)
                    </span>
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mt-1">
                      Alíquotas de 0,9% CBS e 0,1% IBS são compensáveis com PIS/COFINS — não justificam aditivo de reequilíbrio.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                    <span className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-400">
                      Revisão em Favor do Erário
                    </span>
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mt-1">
                      Itens com redução de 60% ou 100% (Merenda, Saúde, Educação) reduzem a carga tributária e permitem revisão para baixo.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                    <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">
                      Nota Técnica Pronta
                    </span>
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mt-1">
                      Gere o parecer fundamentado na Lei nº 14.133/2021 (Arts. 124 e 134) e LC nº 214/2025 pronto para o processo.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'projecao_ibs' && (
              <motion.div
                key="projecao_ibs"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <IbsRevenueProjectionPanel currentInstitution={currentInstitution} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <RtcContractRebalanceModal
        isOpen={isRebalanceModalOpen}
        contract={null}
        institutionName={currentInstitution?.name}
        onClose={() => setIsRebalanceModalOpen(false)}
      />
    </div>
  );
};
