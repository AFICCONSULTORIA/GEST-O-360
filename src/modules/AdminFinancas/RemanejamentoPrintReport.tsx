import React from 'react';
import { Institution } from '../../types';
import {
  OriginAccount,
  DestinationDemand,
  BalanceAllocation
} from './RemanejamentoSaldos';

interface RemanejamentoPrintReportProps {
  currentInstitution?: Institution | null;
  competenceLabel: string;
  origins: OriginAccount[];
  destinations: DestinationDemand[];
  allocations: BalanceAllocation[];
  getOriginTotals: (originId: string) => {
    initial: number;
    totalDebited: number;
    remainingBalance: number;
  };
  getDestinationTotals: (destId: string) => {
    totalRequired: number;
    totalAllocated: number;
    pendingDemand: number;
    progressPercent: number;
    isLiquidated: boolean;
    surplus: number;
  };
  formatCurrency: (val: number) => string;
}

export const RemanejamentoPrintReport: React.FC<RemanejamentoPrintReportProps> = ({
  currentInstitution,
  competenceLabel,
  origins,
  destinations,
  allocations,
  getOriginTotals,
  getDestinationTotals,
  formatCurrency
}) => {
  const emissionDateTime = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const totalInitialOrigin = origins.reduce((acc, o) => acc + o.initialBalance, 0);
  const totalRemainingOrigin = origins.reduce((acc, o) => acc + getOriginTotals(o.id).remainingBalance, 0);
  const totalDemandsRequired = destinations.reduce((acc, d) => acc + d.totalRequired, 0);
  const totalAllocated = allocations.reduce((acc, a) => acc + a.amount, 0);
  const totalLiquidated = destinations.filter(d => getDestinationTotals(d.id).isLiquidated).length;

  return (
    <div className="hidden print:block bg-white text-slate-900 p-2 font-['Inter'] text-xs leading-normal">
      {/* CABEÇALHO OFICIAL */}
      <div className="border-b-2 border-slate-900 pb-3 mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Secretaria Municipal de Finanças • Tesouraria
          </p>
          <h1 className="text-lg font-black text-slate-900 tracking-tight mt-0.5 font-['Montserrat']">
            {currentInstitution?.name || 'Prefeitura Municipal'}
          </h1>
          <p className="text-sm font-bold text-slate-700 mt-1">
            Mapa de Remanejamento de Saldos — Ordem de Transferência Bancária
          </p>
        </div>
        <div className="text-right text-[11px] text-slate-600 shrink-0">
          <p>
            <strong>Competência:</strong> {competenceLabel}
          </p>
          <p>
            <strong>Emitido em:</strong> {emissionDateTime}
          </p>
          <p>
            <strong>Transferências:</strong> {allocations.length} operação(ões)
          </p>
        </div>
      </div>

      {/* RESUMO CONSOLIDADO */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        <div className="border border-slate-300 rounded-lg p-2.5">
          <p className="text-[9px] font-bold uppercase text-slate-500">Saldo Inicial Origens</p>
          <p className="text-sm font-black text-slate-900 mt-0.5">{formatCurrency(totalInitialOrigin)}</p>
        </div>
        <div className="border border-slate-300 rounded-lg p-2.5">
          <p className="text-[9px] font-bold uppercase text-slate-500">Total Remanejado</p>
          <p className="text-sm font-black text-slate-900 mt-0.5">{formatCurrency(totalAllocated)}</p>
        </div>
        <div className="border border-slate-300 rounded-lg p-2.5">
          <p className="text-[9px] font-bold uppercase text-slate-500">Saldo Restante Origens</p>
          <p className="text-sm font-black text-slate-900 mt-0.5">{formatCurrency(totalRemainingOrigin)}</p>
        </div>
        <div className="border border-slate-300 rounded-lg p-2.5">
          <p className="text-[9px] font-bold uppercase text-slate-500">Demandas Liquidadas</p>
          <p className="text-sm font-black text-slate-900 mt-0.5">
            {totalLiquidated} de {destinations.length} ({formatCurrency(totalDemandsRequired)})
          </p>
        </div>
      </div>

      {/* TABELA 1: TRANSFERÊNCIAS A EXECUTAR */}
      <div className="mb-6">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1.5 mb-2">
          1. Ordem de Transferências ({allocations.length})
        </h2>

        {allocations.length === 0 ? (
          <p className="text-slate-500 italic py-3">
            Nenhum remanejamento registrado até o momento.
          </p>
        ) : (
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-y border-slate-300 text-left uppercase text-[10px] font-bold text-slate-700">
                <th className="py-1.5 px-2 w-8">#</th>
                <th className="py-1.5 px-2">Conta de Origem (Débito)</th>
                <th className="py-1.5 px-2">Conta de Destino (Crédito)</th>
                <th className="py-1.5 px-2 text-right">Valor (R$)</th>
                <th className="py-1.5 px-2">Observação / Trâmite</th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((alloc, idx) => {
                const orig = origins.find(o => o.id === alloc.originId);
                const dest = destinations.find(d => d.id === alloc.destinationId);
                return (
                  <tr key={alloc.id} className="border-b border-slate-200">
                    <td className="py-1.5 px-2 font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-1.5 px-2">
                      <span className="font-bold text-slate-900">
                        {orig ? `${orig.code} — ${orig.name}` : alloc.originId}
                      </span>
                      {orig?.bank && (
                        <span className="block text-[10px] text-slate-500">{orig.bank}</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2">
                      <span className="font-bold text-slate-900">
                        {dest ? `${dest.code} — ${dest.name}` : alloc.destinationId}
                      </span>
                      {dest?.department && (
                        <span className="block text-[10px] text-slate-500">{dest.department}</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-right font-black text-slate-900 whitespace-nowrap">
                      {formatCurrency(alloc.amount)}
                    </td>
                    <td className="py-1.5 px-2 text-slate-600">{alloc.observation || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-400 font-black">
                <td colSpan={3} className="py-2 px-2 text-right uppercase text-[10px]">
                  Total Geral das Transferências:
                </td>
                <td className="py-2 px-2 text-right text-slate-900 whitespace-nowrap">
                  {formatCurrency(totalAllocated)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* TABELA 2: POSIÇÃO FINAL DAS CONTAS DE ORIGEM E DESTINO */}
      <div className="grid grid-cols-2 gap-4 mb-8 break-inside-avoid">
        <div>
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1.5 mb-2">
            2. Posição Final — Contas de Origem
          </h2>
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 border-y border-slate-300 text-left uppercase font-bold text-slate-700">
                <th className="py-1 px-1.5">Conta</th>
                <th className="py-1 px-1.5 text-right">Inicial</th>
                <th className="py-1 px-1.5 text-right">Debitado</th>
                <th className="py-1 px-1.5 text-right">Restante</th>
              </tr>
            </thead>
            <tbody>
              {origins.map(orig => {
                const { initial, totalDebited, remainingBalance } = getOriginTotals(orig.id);
                return (
                  <tr key={orig.id} className="border-b border-slate-200">
                    <td className="py-1 px-1.5 font-semibold">
                      {orig.code} - {orig.name}
                    </td>
                    <td className="py-1 px-1.5 text-right whitespace-nowrap">{formatCurrency(initial)}</td>
                    <td className="py-1 px-1.5 text-right whitespace-nowrap">{formatCurrency(totalDebited)}</td>
                    <td className="py-1 px-1.5 text-right font-bold whitespace-nowrap">{formatCurrency(remainingBalance)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div>
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1.5 mb-2">
            3. Posição Final — Demandas de Destino
          </h2>
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 border-y border-slate-300 text-left uppercase font-bold text-slate-700">
                <th className="py-1 px-1.5">Demanda</th>
                <th className="py-1 px-1.5 text-right">Exigido</th>
                <th className="py-1 px-1.5 text-right">Alocado</th>
                <th className="py-1 px-1.5 text-right">Pendente</th>
              </tr>
            </thead>
            <tbody>
              {destinations.map(dest => {
                const { totalRequired, totalAllocated: destAllocated, pendingDemand } = getDestinationTotals(dest.id);
                return (
                  <tr key={dest.id} className="border-b border-slate-200">
                    <td className="py-1 px-1.5 font-semibold">
                      {dest.code} - {dest.name}
                    </td>
                    <td className="py-1 px-1.5 text-right whitespace-nowrap">{formatCurrency(totalRequired)}</td>
                    <td className="py-1 px-1.5 text-right whitespace-nowrap">{formatCurrency(destAllocated)}</td>
                    <td className="py-1 px-1.5 text-right font-bold whitespace-nowrap">{formatCurrency(pendingDemand)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ASSINATURAS */}
      <div className="grid grid-cols-2 gap-12 pt-10 break-inside-avoid text-center">
        <div>
          <div className="border-t border-slate-700 pt-1.5 mx-6">
            <p className="font-bold text-[11px] text-slate-900">Secretaria Municipal de Finanças</p>
            <p className="text-[10px] text-slate-500">Ordenador / Autorização</p>
          </div>
        </div>
        <div>
          <div className="border-t border-slate-700 pt-1.5 mx-6">
            <p className="font-bold text-[11px] text-slate-900">Tesouraria / Contabilidade</p>
            <p className="text-[10px] text-slate-500">Execução Bancária</p>
          </div>
        </div>
      </div>
    </div>
  );
};
