import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Receipt, X, CheckSquare, FileCode, CheckCircle2, AlertTriangle, XCircle, Loader2 } from 'lucide-react';
import { FuelSupplyOrder } from '../../../../lib/api/fleetFuel';
import { formatFuelLabel } from '../FuelAuthorizationVoucherPDF';
import {
  validateFiscalDocument,
  type NotaFiscalAnalysisResult,
} from '../../../../services/notaFiscalValidatorService';
import { RtcEngineSeal } from '../../../../components/fiscal/RtcEngineSeal';

export interface FleetLinkInvoiceModalProps {
  isOpen: boolean;
  order: (FuelSupplyOrder & { total_authorized_value?: number }) | null;
  invoiceLinkNumber: string;
  onInvoiceLinkNumberChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const FleetLinkInvoiceModal: React.FC<FleetLinkInvoiceModalProps> = ({
  isOpen,
  order,
  invoiceLinkNumber,
  onInvoiceLinkNumberChange,
  onClose,
  onSubmit,
}) => {
  const [xmlAuditResult, setXmlAuditResult] = useState<NotaFiscalAnalysisResult | null>(null);
  const [xmlFileName, setXmlFileName] = useState<string>('');
  const [isAuditingXml, setIsAuditingXml] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setXmlAuditResult(null);
      setXmlFileName('');
      setIsAuditingXml(false);
    }
  }, [isOpen]);

  const handleAuditFuelXml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAuditingXml(true);
    setXmlFileName(file.name);
    try {
      const analysis = await validateFiscalDocument(file);
      setXmlAuditResult(analysis);
      if (!invoiceLinkNumber.trim() && analysis.resumo.numero && analysis.resumo.numero !== 'S/N') {
        onInvoiceLinkNumberChange(`NF-e ${analysis.resumo.numero}`);
      }
    } finally {
      setIsAuditingXml(false);
      e.target.value = '';
    }
  };

  return (
    <AnimatePresence>
      {isOpen && order && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-lg w-full p-6 overflow-hidden"
          >
            <div className="flex justify-between items-center pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Receipt size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    Vincular Nota Fiscal à Requisição
                  </h3>
                  <p className="text-neutral-400 text-xs">Controle Interno & Conciliação Faturada</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={onSubmit} className="mt-4 space-y-4">
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">Ordem de Fornecimento:</span>
                  <span className="font-mono font-bold text-amber-600">{order.order_number}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">Veículo Oficial:</span>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    {order.vehicle?.model || 'Veículo Municipal'} ({order.vehicle?.plate})
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">Motorista:</span>
                  <span className="font-medium">{order.driver_name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">Combustível & Litros:</span>
                  <span className="font-bold text-blue-600">
                    {order.liters_supplied || order.liters_authorized} L ({formatFuelLabel(order.fuel_type)})
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-neutral-200 dark:border-neutral-700">
                  <span className="text-neutral-500">Valor Homologado:</span>
                  <strong className="text-emerald-600 font-bold">
                    R${' '}
                    {Number(order.total_authorized_value || 0).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Número da Nota Fiscal / Fatura Eletrônica (NF-e) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: NF-e 004821 ou Fatura Mensal 2026/089"
                  value={invoiceLinkNumber}
                  onChange={(e) => onInvoiceLinkNumberChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Insira o número da nota fiscal enviada posteriormente pelo posto conveniado para liquidar a despesa.
                </p>
              </div>

              {/* Pré-Auditoria Opcional de XML da NF-e (Reforma Tributária / Motor RFB RTC) */}
              <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-dashed border-neutral-300 dark:border-neutral-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCode size={15} className="text-indigo-500 shrink-0" />
                    <span className="text-[11px] font-bold text-neutral-700 dark:text-neutral-200 truncate">
                      {xmlFileName || 'Auditar XML da NF-e do Posto (Opcional — IBS/CBS)'}
                    </span>
                  </div>
                  <label className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer shrink-0 transition-colors">
                    {isAuditingXml ? (
                      <span className="inline-flex items-center gap-1">
                        <Loader2 size={11} className="animate-spin" /> Auditando...
                      </span>
                    ) : (
                      'Carregar XML'
                    )}
                    <input
                      type="file"
                      accept=".xml,text/xml,application/xml"
                      onChange={handleAuditFuelXml}
                      className="hidden"
                      disabled={isAuditingXml}
                    />
                  </label>
                </div>

                {xmlAuditResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      xmlAuditResult.aprovada
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                        : xmlAuditResult.status === 'atencao'
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                        : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-black text-[11px]">
                        {xmlAuditResult.aprovada ? (
                          <CheckCircle2 size={14} className="text-emerald-600" />
                        ) : xmlAuditResult.status === 'atencao' ? (
                          <AlertTriangle size={14} className="text-amber-600" />
                        ) : (
                          <XCircle size={14} className="text-rose-600" />
                        )}
                        {xmlAuditResult.aprovada
                          ? `NF-e Nº ${xmlAuditResult.resumo.numero} conforme (${xmlAuditResult.resumo.valorTotalDestacado})`
                          : `${xmlAuditResult.problemas.length} apontamento(s) encontrado(s) na NF-e`}
                      </span>
                    </div>

                    <RtcEngineSeal metadata={xmlAuditResult.rtcMetadata} compact />

                    {xmlAuditResult.problemas.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-neutral-700 dark:text-neutral-300 list-disc pl-4">
                        {xmlAuditResult.problemas.slice(0, 3).map((p, idx) => (
                          <li key={idx}>{p.problema}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckSquare size={14} />
                  <span>Vincular Nota Fiscal</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
