import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Shield,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { TimbreData, TimbreStyle, WatermarkConfig } from './types';
import {
  DEFAULT_BRASAO_SVG,
  generateFooterHtml,
  generateHeaderHtml,
} from './timbrePresets';
import {
  extractLetterheadFromFile,
  optimizeSingleImageFile,
  sliceLetterheadCanvas,
} from './lib/letterheadExtractor';
import { sanitizeRichHtml } from '../../utils/sanitizeHtml';
import { showToast } from '../../components/ui/Toast';

interface TimbreModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTimbre: TimbreData;
  currentWatermark?: WatermarkConfig;
  onApplyTimbre: (timbre: TimbreData, watermark?: WatermarkConfig) => void;
}

const ACCENT_COLORS = ['#0f766e', '#1e3a8a', '#0284c7', '#15803d', '#b91c1c', '#111827'];

const SIMPLE_STYLES: Array<{ id: TimbreStyle; label: string; desc: string }> = [
  { id: 'classico', label: 'Clássico Centralizado', desc: 'Brasão no topo + linha dupla' },
  { id: 'secretaria', label: 'Secretaria Lateral', desc: 'Brasão à esquerda + nome da secretaria' },
  { id: 'moderno', label: 'Moderno Institucional', desc: 'Layout limpo com barra colorida' },
];

export const TimbreModal: React.FC<TimbreModalProps> = ({
  isOpen,
  onClose,
  currentTimbre,
  onApplyTimbre,
}) => {
  const [mode, setMode] = useState<'upload' | 'builder'>(() =>
    currentTimbre.style === 'imagem_cabecalho' || currentTimbre.headerImageUrl ? 'upload' : 'upload'
  );
  const [timbre, setTimbre] = useState<TimbreData>({ ...currentTimbre });
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [headerPct, setHeaderPct] = useState(15);
  const [footerPct, setFooterPct] = useState(12);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const fullFileInputRef = useRef<HTMLInputElement>(null);
  const headerOnlyInputRef = useRef<HTMLInputElement>(null);
  const footerOnlyInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimbre({ ...currentTimbre });
    sourceCanvasRef.current = null;
    setHeaderPct(15);
    setFooterPct(12);
    setMode(
      currentTimbre.style === 'imagem_cabecalho' || Boolean(currentTimbre.headerImageUrl)
        ? 'upload'
        : currentTimbre.id.startsWith('timbre-') && !currentTimbre.headerImageUrl
        ? 'upload'
        : 'builder'
    );
  }, [currentTimbre, isOpen]);

  if (!isOpen) return null;

  const handleFullLetterheadFile = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      showToast('O arquivo do papel timbrado deve ter no máximo 15 MB.', 'warning');
      return;
    }
    setProcessing(true);
    try {
      const { canvas, extracted } = await extractLetterheadFromFile(file, {
        headerPercent: headerPct,
        footerPercent: footerPct,
      });
      sourceCanvasRef.current = canvas;
      setTimbre((prev) => ({
        ...prev,
        style: 'imagem_cabecalho',
        headerImageUrl: extracted.headerImageUrl,
        footerImageUrl: extracted.footerImageUrl,
        backgroundImageUrl: undefined,
      }));
      showToast('Cabeçalho e rodapé extraídos automaticamente do papel timbrado!', 'success');
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível processar o arquivo enviado.',
        'error'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleReslice = (nextHeaderPct: number, nextFooterPct: number) => {
    setHeaderPct(nextHeaderPct);
    setFooterPct(nextFooterPct);
    if (!sourceCanvasRef.current) return;
    const extracted = sliceLetterheadCanvas(
      sourceCanvasRef.current,
      nextHeaderPct,
      nextFooterPct
    );
    setTimbre((prev) => ({
      ...prev,
      style: 'imagem_cabecalho',
      headerImageUrl: extracted.headerImageUrl,
      footerImageUrl: extracted.footerImageUrl,
    }));
  };

  const handleSingleImageUpload = async (
    file: File,
    field: 'headerImageUrl' | 'footerImageUrl' | 'logoUrl'
  ) => {
    if (file.size > 8 * 1024 * 1024) {
      showToast('A imagem deve ter no máximo 8 MB.', 'warning');
      return;
    }
    setProcessing(true);
    try {
      const dataUrl = await optimizeSingleImageFile(file, field === 'logoUrl' ? 400 : 1200);
      setTimbre((prev) => ({
        ...prev,
        [field]: dataUrl,
        style: field === 'logoUrl' ? prev.style : 'imagem_cabecalho',
      }));
      showToast('Imagem carregada com sucesso!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar imagem.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleSave = () => {
    const cleanName =
      (timbre.name || '').trim() ||
      (timbre.secretaria || '').trim() ||
      'Papel Timbrado Oficial';
    onApplyTimbre({ ...timbre, name: cleanName });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-neutral-950/70 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Configurar Papel Timbrado"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col max-h-[92vh] my-auto"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Shield size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black text-neutral-900 dark:text-white truncate m-0">
                Configurar Papel Timbrado
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 m-0">
                Envie o PDF/imagem pronto da prefeitura ou secretaria, ou monte com brasão em segundos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Identificação rápida */}
        <div className="px-6 py-3 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
              Nome do Papel Timbrado (Prefeitura ou Secretaria)
            </label>
            <input
              type="text"
              value={timbre.name || ''}
              onChange={(e) => setTimbre((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Prefeitura Geral · ou Secretaria de Saúde"
              className="w-full h-9 px-3 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
              Tipo
            </label>
            <select
              value={timbre.scope || 'secretaria'}
              onChange={(e) =>
                setTimbre((prev) => ({
                  ...prev,
                  scope: e.target.value === 'prefeitura' ? 'prefeitura' : 'secretaria',
                }))
              }
              className="h-9 px-3 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none"
            >
              <option value="prefeitura">Prefeitura (Geral)</option>
              <option value="secretaria">Secretaria / Órgão</option>
            </select>
          </div>

          <label className="flex items-center gap-2 pt-4 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(timbre.isDefault)}
              onChange={(e) => setTimbre((prev) => ({ ...prev, isDefault: e.target.checked }))}
              className="rounded accent-blue-600"
            />
            <span>Padrão da Prefeitura</span>
          </label>
        </div>

        {/* 2 Modos Simples */}
        <div className="px-6 pt-3 pb-0 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 inline-flex items-center gap-2 cursor-pointer transition-colors ${
              mode === 'upload'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <FileUp size={15} />
            <span>Enviar Papel Timbrado (PDF ou Imagem)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('builder');
              if (timbre.style === 'imagem_cabecalho' || timbre.style === 'fundo_completo') {
                setTimbre((prev) => ({ ...prev, style: 'classico' }));
              }
            }}
            className={`px-4 py-2.5 text-xs font-black border-b-2 inline-flex items-center gap-2 cursor-pointer transition-colors ${
              mode === 'builder'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Building2 size={15} />
            <span>Montar com Brasão + Dados</span>
          </button>
        </div>

        {/* Body: Esquerda (Controles) + Direita (Prévia A4 Fiel) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {mode === 'upload' ? (
              <>
                {/* Dropzone Principal */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFullLetterheadFile(file);
                  }}
                  onClick={() => fullFileInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-6 text-center transition-all cursor-pointer ${
                    dragActive
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                      : timbre.headerImageUrl
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-800/40 hover:border-blue-400'
                  }`}
                >
                  <input
                    ref={fullFileInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFullLetterheadFile(f);
                      e.target.value = '';
                    }}
                  />
                  {processing ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <Loader2 size={24} className="animate-spin text-blue-600" />
                      <p className="text-xs font-bold text-blue-700 dark:text-blue-300 m-0">
                        Extraindo cabeçalho e rodapé em alta definição...
                      </p>
                    </div>
                  ) : timbre.headerImageUrl ? (
                    <div className="flex items-center justify-center gap-3 text-left">
                      <CheckCircle2 size={24} className="text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-xs font-black text-emerald-800 dark:text-emerald-300 m-0">
                          Papel timbrado pronto!
                        </p>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 m-0">
                          Clique ou arraste outro PDF/imagem aqui se quiser substituir.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                        <UploadCloud size={24} />
                      </div>
                      <p className="text-sm font-black text-neutral-900 dark:text-white m-0">
                        Arraste o PDF ou imagem do Papel Timbrado aqui
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md m-0">
                        O sistema recorta automaticamente o <strong>cabeçalho</strong> e o <strong>rodapé</strong> da folha A4 para sair certinho no Google Docs.
                      </p>
                    </div>
                  )}
                </div>

                {/* Ajuste fino do recorte (quando veio de um PDF/A4 completo) */}
                {sourceCanvasRef.current && (
                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/40 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black text-neutral-700 dark:text-neutral-200">
                      <SlidersHorizontal size={14} className="text-blue-600" />
                      <span>Ajuste fino do recorte (opcional)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 block">
                        Altura do Cabeçalho: <strong className="text-blue-600">{headerPct}%</strong>
                        <input
                          type="range"
                          min={6}
                          max={30}
                          value={headerPct}
                          onChange={(e) => handleReslice(Number(e.target.value), footerPct)}
                          className="w-full mt-1 accent-blue-600"
                        />
                      </label>
                      <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 block">
                        Altura do Rodapé: <strong className="text-blue-600">{footerPct}%</strong>
                        <input
                          type="range"
                          min={0}
                          max={25}
                          value={footerPct}
                          onChange={(e) => handleReslice(headerPct, Number(e.target.value))}
                          className="w-full mt-1 accent-blue-600"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Upload avulso opcional (Cabeçalho ou Rodapé separados) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neutral-800 dark:text-neutral-100 m-0">
                        Só Cabeçalho
                      </p>
                      <p className="text-[11px] text-neutral-500 m-0">
                        {timbre.headerImageUrl ? 'Imagem carregada' : 'Opcional (PNG/JPG)'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        ref={headerOnlyInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSingleImageUpload(f, 'headerImageUrl');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => headerOnlyInputRef.current?.click()}
                        className="h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
                      >
                        Escolher
                      </button>
                      {timbre.headerImageUrl && (
                        <button
                          type="button"
                          onClick={() => setTimbre((p) => ({ ...p, headerImageUrl: undefined }))}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 cursor-pointer"
                          title="Remover cabeçalho"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neutral-800 dark:text-neutral-100 m-0">
                        Só Rodapé
                      </p>
                      <p className="text-[11px] text-neutral-500 m-0">
                        {timbre.footerImageUrl ? 'Imagem carregada' : 'Opcional (PNG/JPG)'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        ref={footerOnlyInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSingleImageUpload(f, 'footerImageUrl');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => footerOnlyInputRef.current?.click()}
                        className="h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
                      >
                        Escolher
                      </button>
                      {timbre.footerImageUrl && (
                        <button
                          type="button"
                          onClick={() => setTimbre((p) => ({ ...p, footerImageUrl: undefined }))}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 cursor-pointer"
                          title="Remover rodapé"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* MODO 2: MONTAR COM BRASÃO + DADOS ESSENCIAIS */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SIMPLE_STYLES.map((st) => {
                    const active = timbre.style === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setTimbre((prev) => ({ ...prev, style: st.id }))}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500/30'
                            : 'border-neutral-200 dark:border-neutral-800 hover:border-blue-300'
                        }`}
                      >
                        <p className="text-xs font-black text-neutral-900 dark:text-white m-0">
                          {st.label}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 m-0 mt-0.5">
                          {st.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Brasão + Cor */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center gap-3">
                    <img
                      src={timbre.logoUrl || DEFAULT_BRASAO_SVG}
                      alt="Brasão"
                      className="w-11 h-11 object-contain rounded-xl bg-neutral-50 border border-neutral-200 p-1"
                    />
                    <div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSingleImageUpload(f, 'logoUrl');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="h-8 px-3 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon size={13} />
                        <span>Trocar Brasão / Logo</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {ACCENT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setTimbre((p) => ({ ...p, accentColor: hex }))}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          timbre.accentColor === hex ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : ''
                        }`}
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
                      Prefeitura / Município
                    </label>
                    <input
                      type="text"
                      value={timbre.prefeitura || ''}
                      onChange={(e) => setTimbre((p) => ({ ...p, prefeitura: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
                      Secretaria / Órgão
                    </label>
                    <input
                      type="text"
                      value={timbre.secretaria || ''}
                      onChange={(e) => setTimbre((p) => ({ ...p, secretaria: e.target.value }))}
                      placeholder="Ex: Secretaria Municipal de Saúde"
                      className="w-full h-9 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
                      Endereço (Rodapé)
                    </label>
                    <input
                      type="text"
                      value={timbre.endereco || ''}
                      onChange={(e) => setTimbre((p) => ({ ...p, endereco: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-neutral-500 block mb-1">
                      Telefone / E-mail (Rodapé)
                    </label>
                    <input
                      type="text"
                      value={timbre.telefone || ''}
                      onChange={(e) => setTimbre((p) => ({ ...p, telefone: e.target.value }))}
                      placeholder="(66) 9 9920-4558"
                      className="w-full h-9 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Prévia da Folha A4 */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 mb-2">
              Prévia da Folha A4 (como sairá no Google Docs)
            </span>
            <div className="w-full max-w-[330px] aspect-[210/297] bg-white border border-neutral-200 rounded-2xl shadow-lg p-5 flex flex-col justify-between overflow-hidden select-none">
              <div
                className="w-full"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(generateHeaderHtml(timbre)) }}
              />

              <div className="my-auto py-6 space-y-2.5 px-2">
                <div className="h-2 w-1/3 bg-neutral-200 rounded-full ml-auto" />
                <div className="h-2.5 w-2/3 bg-neutral-200 rounded-full" />
                <div className="h-2 w-full bg-neutral-100 rounded-full" />
                <div className="h-2 w-full bg-neutral-100 rounded-full" />
                <div className="h-2 w-5/6 bg-neutral-100 rounded-full" />
                <div className="h-2 w-4/6 bg-neutral-100 rounded-full" />
              </div>

              <div
                className="w-full"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(generateFooterHtml(timbre)) }}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/70 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={handleSave}
            className="h-10 px-6 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
          >
            <Check size={15} />
            <span>Salvar Papel Timbrado</span>
          </button>
        </div>
      </div>
    </div>
  );
};
