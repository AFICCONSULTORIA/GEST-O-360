import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, FolderUp, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import { DriveFileRecord, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from '../../../lib/api/driveFiles';
import {
  AccessLevel,
  deriveShortExt,
  DOCTYPE_OPTIONS,
  DocumentStatus,
  FileExtendedMeta,
  generateProtocolNumber,
  getRetentionForDocType,
} from '../lib/arquivoMunicipalMeta';
import {
  extractDroppedFiles,
  extractInputFiles,
  mergeQueuedFiles,
  QueuedUploadFile,
} from '../lib/dropEntries';

export interface BatchUploadProgress {
  currentIndex: number;
  total: number;
  currentFileName: string;
  filePercent: number;
}

interface ArquivoUploadViewProps {
  folderName: string;
  folderPathLabel: string;
  existingFiles: DriveFileRecord[];
  initialFiles?: QueuedUploadFile[];
  uploading: boolean;
  batchProgress: BatchUploadProgress | null;
  onCancel: () => void;
  onSubmitUpload: (params: {
    items: QueuedUploadFile[];
    title: string;
    status: DocumentStatus;
    meta: Omit<FileExtendedMeta, 'lockedBy' | 'lockedAt' | 'versions'>;
  }) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const ArquivoUploadView: React.FC<ArquivoUploadViewProps> = ({
  folderName,
  folderPathLabel,
  existingFiles,
  initialFiles = [],
  uploading,
  batchProgress,
  onCancel,
  onSubmitUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<QueuedUploadFile[]>(initialFiles);
  const [title, setTitle] = useState(() =>
    initialFiles.length === 1 ? initialFiles[0].file.name.replace(/\.[^.]+$/, '') : ''
  );
  const [doctype, setDoctype] = useState(DOCTYPE_OPTIONS[0].label);
  const [linkedProcess, setLinkedProcess] = useState('');
  const [access, setAccess] = useState<AccessLevel>('Público');
  const [hasLgpd, setHasLgpd] = useState(false);
  const [keywords, setKeywords] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    if (initialFiles.length > 0) {
      setSelectedFiles((prev) => mergeQueuedFiles(prev, initialFiles));
      if (initialFiles.length === 1 && !title.trim()) {
        setTitle(initialFiles[0].file.name.replace(/\.[^.]+$/, ''));
      }
    }
  }, [initialFiles]);

  const isBatch = selectedFiles.length > 1;
  const primaryItem = selectedFiles[0] || null;

  const uniqueFolderPaths = useMemo(() => {
    const set = new Set<string>();
    for (const item of selectedFiles) {
      if (item.folderSegments.length > 0) {
        set.add(item.folderSegments.join('/'));
      }
    }
    return Array.from(set);
  }, [selectedFiles]);

  const oversizedCount = useMemo(
    () => selectedFiles.filter((item) => item.file.size > MAX_UPLOAD_BYTES).length,
    [selectedFiles]
  );

  const totalSize = useMemo(
    () => selectedFiles.reduce((acc, item) => acc + item.file.size, 0),
    [selectedFiles]
  );

  const protocol = useMemo(
    () => generateProtocolNumber(primaryItem?.file.name || title || 'novo', folderName),
    [primaryItem?.file.name, title, folderName]
  );

  const retention = useMemo(() => getRetentionForDocType(doctype), [doctype]);

  const similarFile = useMemo(() => {
    if (isBatch) return null;
    const target = (primaryItem?.file.name || title || '').trim().toLowerCase();
    if (!target) return null;
    const base = target.replace(/\.[^.]+$/, '');
    return existingFiles.find((f) => f.file_name.toLowerCase().includes(base)) || null;
  }, [existingFiles, isBatch, primaryItem, title]);

  const addIncomingItems = (incoming: QueuedUploadFile[]) => {
    if (incoming.length === 0) return;
    setErrorMsg(null);
    setSelectedFiles((prev) => {
      const next = mergeQueuedFiles(prev, incoming);
      if (next.length === 1 && !title.trim()) {
        setTitle(next[0].file.name.replace(/\.[^.]+$/, ''));
      }
      return next;
    });
  };

  const handleRemoveItem = (id: string) => {
    setSelectedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const extracted = await extractDroppedFiles(e.dataTransfer);
    addIncomingItems(extracted);
  };

  const handleSubmit = async (status: DocumentStatus) => {
    const validItems = selectedFiles.filter((item) => item.file.size <= MAX_UPLOAD_BYTES);
    if (validItems.length === 0) {
      setErrorMsg(
        selectedFiles.length > 0
          ? `Todos os arquivos excedem o limite de ${MAX_UPLOAD_MB} MB.`
          : 'Selecione pelo menos um arquivo ou pasta antes de enviar.'
      );
      return;
    }
    setErrorMsg(null);
    await onSubmitUpload({
      items: validItems,
      title: isBatch ? '' : title.trim() || validItems[0].file.name,
      status,
      meta: {
        protocol,
        doctype,
        access,
        hasLgpd,
        retention,
        status,
        version: 1,
        linkedProcess: linkedProcess.trim(),
        keywords: keywords.trim(),
      },
    });
  };

  const overallPercent = batchProgress
    ? Math.round(
        ((batchProgress.currentIndex + batchProgress.filePercent / 100) / Math.max(1, batchProgress.total)) *
          100
      )
    : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F8] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <button
          type="button"
          disabled={uploading}
          onClick={onCancel}
          className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 flex items-center gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer disabled:opacity-50"
        >
          <ChevronLeft size={15} />
          <span>Cancelar</span>
        </button>
        <h1 className="m-0 text-base sm:text-lg font-black text-neutral-900 dark:text-white">
          Enviar arquivos para {folderName || 'Arquivo Municipal'}
        </h1>
      </header>

      <div className="flex flex-wrap gap-6 p-5 sm:p-7 items-start max-w-[1240px] w-full mx-auto">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit('Publicado');
          }}
          className="flex-[999_1_560px] min-w-0 flex flex-col gap-5"
        >
          {/* Dropzone / Multi-file & Folder Queue */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              void handleDrop(e);
            }}
            className={`border-2 border-dashed rounded-2xl p-6 flex flex-col gap-4 transition-colors ${
              dragOver
                ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40'
                : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addIncomingItems(extractInputFiles(e.target.files));
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addIncomingItems(extractInputFiles(e.target.files));
                e.target.value = '';
              }}
            />

            {selectedFiles.length === 0 ? (
              <div className="w-full flex flex-col items-center text-center gap-2.5 py-4">
                <UploadCloud size={30} className="text-[#1F4E9C]" />
                <p className="m-0 text-sm font-semibold text-[#14202B]">
                  Arraste arquivos ou pastas inteiras aqui
                </p>
                <p className="m-0 text-xs text-[#5B6773]">
                  Suporta múltiplos arquivos simultâneos e subpastas automáticas · até {MAX_UPLOAD_MB} MB por arquivo
                </p>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm font-medium text-[#14202B] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Selecionar arquivos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="h-10 px-4 border border-[#1F4E9C]/40 bg-white hover:bg-[#EAF1FB] rounded-lg text-sm font-medium text-[#1F4E9C] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <FolderUp size={15} />
                    <span>Selecionar pasta inteira</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm text-[#14202B]">
                      {selectedFiles.length === 1
                        ? '1 arquivo pronto para envio'
                        : `${selectedFiles.length} arquivos na fila de envio`}
                      {' · '}
                      {formatFileSize(totalSize)}
                    </span>
                    {uniqueFolderPaths.length > 0 && (
                      <span className="text-xs text-[#1F4E9C]">
                        {uniqueFolderPaths.length} subpasta(s) serão criadas/vinculadas automaticamente
                      </span>
                    )}
                    {similarFile && (
                      <span className="text-xs text-[#5B6773]">
                        Já existe arquivo parecido nesta pasta:{' '}
                        <strong className="text-[#14202B]">{similarFile.file_name}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 px-3 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-xs font-medium text-[#14202B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus size={14} />
                      <span>+ Arquivos</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => folderInputRef.current?.click()}
                      className="h-9 px-3 border border-[#1F4E9C]/40 bg-white hover:bg-[#EAF1FB] rounded-lg text-xs font-medium text-[#1F4E9C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <FolderUp size={14} />
                      <span>+ Pasta</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => setSelectedFiles([])}
                      className="h-9 px-3 border border-[#E3B4AE] bg-white hover:bg-[#FBE3E1]/40 rounded-lg text-xs font-medium text-[#A21C10] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={13} />
                      <span>Limpar</span>
                    </button>
                  </div>
                </div>

                {uploading && batchProgress && (
                  <div className="flex flex-col gap-1.5 bg-white border border-[#DDE3E8] rounded-lg p-3">
                    <div className="flex items-center justify-between text-xs font-medium text-[#14202B]">
                      <span className="truncate">
                        Enviando {batchProgress.currentIndex + 1} de {batchProgress.total}:{' '}
                        <strong>{batchProgress.currentFileName}</strong>
                      </span>
                      <span className="font-mono text-[#1F4E9C] shrink-0 ml-2">{overallPercent}%</span>
                    </div>
                    <div aria-hidden="true" className="h-2 bg-[#DCE4EE] rounded-full overflow-hidden">
                      <div
                        className="h-2 bg-[#1C7A4A] rounded-full transition-all"
                        style={{ width: `${Math.max(5, overallPercent)}%` }}
                      />
                    </div>
                  </div>
                )}

                {oversizedCount > 0 && (
                  <p className="m-0 text-xs font-medium text-[#A21C10] bg-[#FBE3E1] rounded-md px-3 py-2">
                    {oversizedCount} arquivo(s) ultrapassam o limite de {MAX_UPLOAD_MB} MB e serão ignorados no envio.
                  </p>
                )}

                <div className="max-h-[240px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                  {selectedFiles.map((item) => {
                    const ext = deriveShortExt(item.file.name, item.file.type);
                    const tooBig = item.file.size > MAX_UPLOAD_BYTES;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg border bg-white ${
                          tooBig ? 'border-[#E3B4AE] bg-[#FBE3E1]/30' : 'border-[#DDE3E8]'
                        }`}
                      >
                        <span
                          className="flex-none w-10 text-center text-[10px] font-bold py-1 rounded text-white"
                          style={{ backgroundColor: ext.bg }}
                        >
                          {ext.label}
                        </span>
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="text-[13px] font-medium text-[#14202B] truncate">
                            {item.file.name}
                          </span>
                          <span className="text-[11px] text-[#5B6773] truncate">
                            {formatFileSize(item.file.size)}
                            {item.folderSegments.length > 0 && ` · Pasta: ${item.folderSegments.join(' / ')}`}
                            {tooBig && ` · Excede ${MAX_UPLOAD_MB} MB`}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => handleRemoveItem(item.id)}
                          className="p-1.5 rounded-md text-[#5B6773] hover:text-[#A21C10] hover:bg-[#FBE3E1]/50 cursor-pointer disabled:opacity-40"
                          title="Remover da fila"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Identificação */}
          <section className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 text-base font-black text-neutral-900 dark:text-white">Identificação</h2>
              {isBatch && (
                <span className="text-xs text-blue-600 dark:text-blue-400 font-bold">
                  Classificação em lote aplicada aos {selectedFiles.length} arquivos
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>{isBatch ? 'Descrição comum do lote (opcional)' : 'Título'}</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    isBatch
                      ? 'Cada arquivo manterá seu próprio nome original'
                      : 'Ex.: Termo de referência – Recapeamento Av. Central'
                  }
                  className="h-11 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-xl px-3 text-sm font-normal text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Nº de protocolo</span>
                <input
                  value={
                    isBatch
                      ? `${protocol} e sequenciais (automático)`
                      : `${protocol} (gerado automaticamente)`
                  }
                  readOnly
                  className="h-11 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl px-3 text-sm font-normal font-mono text-neutral-500 dark:text-neutral-400 outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Tipo documental</span>
                <select
                  value={doctype}
                  onChange={(e) => setDoctype(e.target.value)}
                  className="h-11 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 text-sm font-normal bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                >
                  {DOCTYPE_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Processo vinculado (opcional)</span>
                <input
                  value={linkedProcess}
                  onChange={(e) => setLinkedProcess(e.target.value)}
                  placeholder="Ex.: PA 2026/1187"
                  className="h-11 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-xl px-3 text-sm font-normal text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                />
              </label>
            </div>
          </section>

          {/* Acesso e proteção de dados */}
          <section className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-6 flex flex-col gap-4">
            <h2 className="m-0 text-base font-black text-neutral-900 dark:text-white">Acesso e proteção de dados</h2>

            <fieldset className="border-0 m-0 p-0">
              <legend className="text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2.5">Nível de acesso (LAI)</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { value: 'Público', desc: 'Pode ir ao Portal da Transparência' },
                    { value: 'Restrito', desc: 'Só servidores da secretaria' },
                    { value: 'Sigiloso', desc: 'Pessoas nomeadas; exige justificativa' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.value}
                    className={`flex gap-2.5 items-start rounded-xl p-3 text-sm cursor-pointer transition-colors ${
                      access === item.value
                        ? 'border-2 border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="acesso"
                      checked={access === item.value}
                      onChange={() => setAccess(item.value)}
                      className="mt-1"
                    />
                    <span>
                      <strong className="text-neutral-900 dark:text-white">{item.value}</strong>
                      <br />
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">{item.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="border-0 m-0 p-0 flex flex-wrap gap-4 items-center">
              <legend className="text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">Contém dados pessoais (LGPD)?</legend>
              <label className="flex gap-2 items-center text-sm min-h-[40px] cursor-pointer">
                <input
                  type="radio"
                  name="lgpd"
                  checked={!hasLgpd}
                  onChange={() => setHasLgpd(false)}
                />
                <span>Não</span>
              </label>
              <label className="flex gap-2 items-center text-sm min-h-[40px] cursor-pointer">
                <input
                  type="radio"
                  name="lgpd"
                  checked={hasLgpd}
                  onChange={() => setHasLgpd(true)}
                />
                <span>Sim – CPF, endereço, saúde ou similares</span>
              </label>
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Prazo de guarda</span>
                <input
                  value={retention}
                  readOnly
                  className="h-11 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 rounded-xl px-3 text-sm font-normal text-neutral-500 dark:text-neutral-400 outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Palavras-chave</span>
                <input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="Ex.: pavimentação, recapeamento, Av. Central"
                  className="h-11 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 rounded-xl px-3 text-sm font-normal text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                />
              </label>
            </div>
          </section>

          {errorMsg && (
            <p className="m-0 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          <div className="flex gap-2.5 flex-wrap justify-end">
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleSubmit('Rascunho')}
              className="h-11 px-4 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer disabled:opacity-50"
            >
              Salvar como rascunho
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="h-11 px-5 border-0 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {uploading
                ? 'Enviando...'
                : selectedFiles.length > 1
                ? `Enviar ${selectedFiles.length} arquivos`
                : 'Enviar e registrar'}
            </button>
          </div>
        </form>

        {/* Right Info Card */}
        <aside className="flex-[1_1_300px] max-w-full lg:max-w-[360px] w-full bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-5 flex flex-col gap-3.5">
          <h2 className="m-0 text-sm font-black text-neutral-900 dark:text-white">Ao enviar, o sistema vai</h2>
          <ol className="m-0 pl-5 flex flex-col gap-2.5 text-xs leading-relaxed list-decimal text-neutral-600 dark:text-neutral-300">
            <li>
              Salvar os arquivos no Drive em{' '}
              <span className="font-mono text-[11px] font-semibold text-neutral-900 dark:text-white">{folderPathLabel || 'Arquivo Municipal'}</span>
              {uniqueFolderPaths.length > 0 && ' (recriando automaticamente as subpastas enviadas)'}
            </li>
            <li>Aplicar as permissões da pasta e do nível de acesso escolhido</li>
            <li>Gerar protocolo e gravar a v1 com seu nome, lotação e data/hora</li>
            <li>Registrar cada envio no log de auditoria</li>
            <li>Disponibilizar para transparência (quando classificado como Público)</li>
          </ol>
          <p className="m-0 text-xs text-neutral-500 dark:text-neutral-400 border-t border-neutral-100 dark:border-neutral-800 pt-3">
            Você também pode arrastar arquivos ou pastas diretamente sobre a tela do Explorador para iniciar o envio.
          </p>
        </aside>
      </div>
    </div>
  );
};
