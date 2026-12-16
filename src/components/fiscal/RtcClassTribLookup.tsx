import React, { useEffect, useState } from 'react';
import { Search, Copy, Check, BookOpen, Percent, Scale, Loader2 } from 'lucide-react';
import {
  getAliquotasReferencia,
  searchClassificacoesTributarias,
} from '../../services/rtcCatalogService';
import type { RtcAliquotaReferencia, RtcClassificacaoTributaria } from '../../types/rtc';

const FALLBACK_CLASSIFICACOES: RtcClassificacaoTributaria[] = [
  {
    codigo_cclasstrib: '000001',
    codigo_cst: '000',
    descricao: 'Situações tributadas integralmente pelo IBS e CBS',
    tipo_aliquota: 'padrao',
    percentual_reducao_ibs: 0,
    percentual_reducao_cbs: 0,
    ind_redutor_bc: false,
    ind_tributacao_regular: true,
    ind_credito_presumido: false,
    fundamentacao_legal: 'LC nº 214/2025, Art. 4º',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
  {
    codigo_cclasstrib: '200003',
    codigo_cst: '200',
    descricao: 'Vendas de produtos destinados à alimentação humana (Cesta Básica Nacional)',
    tipo_aliquota: 'zero',
    percentual_reducao_ibs: 100,
    percentual_reducao_cbs: 100,
    ind_redutor_bc: false,
    ind_tributacao_regular: false,
    ind_credito_presumido: false,
    fundamentacao_legal: 'LC nº 214/2025, Art. 125 e Anexo I',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
  {
    codigo_cclasstrib: '200028',
    codigo_cst: '200',
    descricao: 'Fornecimento dos serviços de educação relacionados no Anexo II',
    tipo_aliquota: 'reduzida',
    percentual_reducao_ibs: 60,
    percentual_reducao_cbs: 60,
    ind_redutor_bc: false,
    ind_tributacao_regular: false,
    ind_credito_presumido: false,
    fundamentacao_legal: 'LC nº 214/2025, Art. 129 e Anexo II',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
  {
    codigo_cclasstrib: '200029',
    codigo_cst: '200',
    descricao: 'Fornecimento dos serviços de saúde relacionados no Anexo III',
    tipo_aliquota: 'reduzida',
    percentual_reducao_ibs: 60,
    percentual_reducao_cbs: 60,
    ind_redutor_bc: false,
    ind_tributacao_regular: false,
    ind_credito_presumido: false,
    fundamentacao_legal: 'LC nº 214/2025, Art. 130 e Anexo III',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
  {
    codigo_cclasstrib: '200030',
    codigo_cst: '200',
    descricao: 'Venda dos dispositivos médicos e medicamentos relacionados nos Anexos IV e XIV',
    tipo_aliquota: 'reduzida',
    percentual_reducao_ibs: 60,
    percentual_reducao_cbs: 60,
    ind_redutor_bc: false,
    ind_tributacao_regular: false,
    ind_credito_presumido: false,
    fundamentacao_legal: 'LC nº 214/2025, Art. 131 e 133',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
  {
    codigo_cclasstrib: '410001',
    codigo_cst: '410',
    descricao: 'Fornecimento de bens e serviços com imunidade ou não incidência (Administração Pública Direta)',
    tipo_aliquota: 'imune',
    percentual_reducao_ibs: 100,
    percentual_reducao_cbs: 100,
    ind_redutor_bc: false,
    ind_tributacao_regular: false,
    ind_credito_presumido: false,
    fundamentacao_legal: 'CF/88 Art. 150, VI, a / LC nº 214/2025, Art. 6º',
    vigencia_inicio: '2026-01-01',
    vigencia_fim: null,
    versao_rfb: 'seed-2026.1',
  },
];

const QUICK_FILTERS = [
  { label: 'Todos', query: '' },
  { label: 'Saúde / Medicamentos', query: 'saúde' },
  { label: 'Educação', query: 'educação' },
  { label: 'Cesta Básica', query: 'cesta' },
  { label: 'Administração Pública', query: 'imunidade' },
];

interface RtcClassTribLookupProps {
  uf?: string;
  onSelectCode?: (item: RtcClassificacaoTributaria) => void;
}

export const RtcClassTribLookup: React.FC<RtcClassTribLookupProps> = ({
  uf = 'MT',
  onSelectCode,
}) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<RtcClassificacaoTributaria[]>(FALLBACK_CLASSIFICACOES);
  const [aliquotas, setAliquotas] = useState<RtcAliquotaReferencia[]>([]);
  const [loading, setLoading] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const remote = await searchClassificacoesTributarias(query, 20);
        if (!active) return;
        if (remote.length > 0) {
          setItems(remote);
          setUsingFallback(false);
        } else {
          const normalized = query.trim().toLowerCase();
          const filtered = normalized
            ? FALLBACK_CLASSIFICACOES.filter(
                (f) =>
                  f.codigo_cclasstrib.toLowerCase().includes(normalized) ||
                  f.codigo_cst.toLowerCase().includes(normalized) ||
                  f.descricao.toLowerCase().includes(normalized) ||
                  (f.fundamentacao_legal || '').toLowerCase().includes(normalized)
              )
            : FALLBACK_CLASSIFICACOES;
          setItems(filtered);
          setUsingFallback(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    let active = true;
    getAliquotasReferencia({ uf, anoVigencia: 2026 }).then((rows) => {
      if (active) setAliquotas(rows);
    });
    return () => {
      active = false;
    };
  }, [uf]);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen size={18} />
          </div>
          <div>
            <h3 className="text-sm font-black text-neutral-900 dark:text-white">
              Consulta Oficial cClassTrib / CST — Reforma Tributária (RFB)
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Tabela de Classificação Tributária (LC nº 214/2025) sincronizada com os Dados Abertos da Calculadora RTC
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {aliquotas.length > 0 ? (
            aliquotas.map((a) => (
              <span
                key={`${a.esfera}-${a.tributo}-${a.ano_vigencia}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-emerald-800 dark:text-emerald-300"
              >
                <Percent size={10} />
                {a.tributo.replace('_', ' ')} ({a.ano_vigencia}): {Number(a.aliquota_referencia).toFixed(2)}%
              </span>
            ))
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[10px] font-bold text-slate-600 dark:text-neutral-300">
              <Percent size={10} />
              Ano-Teste 2026: CBS 0,90% • IBS 0,10%
            </span>
          )}
        </div>
      </div>

      {/* Campo de busca + chips rápidos */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busque por cClassTrib (ex: 200030), CST (200) ou descrição (medicamentos, educação, cesta básica)..."
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {loading && (
            <Loader2
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-indigo-500 animate-spin"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_FILTERS.map((chip) => {
            const active = query.toLowerCase() === chip.query.toLowerCase();
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => setQuery(chip.query)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {usingFallback && (
            <span className="ml-auto text-[10px] text-neutral-400">
              Exibindo carga inicial LC 214/2025
            </span>
          )}
        </div>
      </div>

      {/* Lista de resultados */}
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-72 overflow-y-auto rounded-2xl border border-neutral-200 dark:border-neutral-800">
        {items.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-500">
            Nenhuma classificação tributária encontrada para "{query}".
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.codigo_cclasstrib}
              className="p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-mono text-xs font-black">
                    {item.codigo_cclasstrib}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono text-[10px] font-bold">
                    CST {item.codigo_cst}
                  </span>
                  {(item.percentual_reducao_ibs > 0 || item.percentual_reducao_cbs > 0) && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
                      Redução {item.percentual_reducao_ibs}% IBS / {item.percentual_reducao_cbs}% CBS
                    </span>
                  )}
                </div>

                <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  {item.descricao}
                </p>

                {item.fundamentacao_legal && (
                  <p className="text-[11px] text-neutral-500 flex items-center gap-1">
                    <Scale size={11} className="shrink-0" />
                    {item.fundamentacao_legal}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(item.codigo_cclasstrib)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode === item.codigo_cclasstrib ? (
                    <>
                      <Check size={12} className="text-emerald-500" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      Copiar
                    </>
                  )}
                </button>

                {onSelectCode && (
                  <button
                    type="button"
                    onClick={() => onSelectCode(item)}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Aplicar
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
