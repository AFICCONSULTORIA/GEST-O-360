import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, UploadCloud } from 'lucide-react';
import { DriveFileRecord, MAX_UPLOAD_MB } from '../../../lib/api/driveFiles';
import {
  AccessLevel,
  deriveShortExt,
  DOCTYPE_OPTIONS,
  DocumentStatus,
  FileExtendedMeta,
  generateProtocolNumber,
  getRetentionForDocType,
} from '../lib/arquivoMunicipalMeta';

interface ArquivoUploadViewProps {
  folderName: string;
  folderPathLabel: string;
  existingFiles: DriveFileRecord[];
  uploading: boolean;
  progressPercent: number;
  onCancel: () => void;
  onSubmitUpload: (params: {
    file: File;
    title: string;
    status: DocumentStatus;
    meta: Omit<FileExtendedMeta, 'lockedBy' | 'lockedAt' | 'versions'>;
  }) => Promise<void>;
}

export const ArquivoUploadView: React.FC<ArquivoUploadViewProps> = ({
  folderName,
  folderPathLabel,
  existingFiles,
  uploading,
  progressPercent,
  onCancel,
  onSubmitUpload,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [doctype, setDoctype] = useState(DOCTYPE_OPTIONS[0].label);
  const [linkedProcess, setLinkedProcess] = useState('');
  const [access, setAccess] = useState<AccessLevel>('Público');
  const [hasLgpd, setHasLgpd] = useState(false);
  const [keywords, setKeywords] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const protocol = useMemo(
    () => generateProtocolNumber(selectedFile?.name || title || 'novo', folderName),
    [selectedFile?.name, title, folderName]
  );

  const retention = useMemo(() => getRetentionForDocType(doctype), [doctype]);

  const similarFile = useMemo(() => {
    const target = (selectedFile?.name || title || '').trim().toLowerCase();
    if (!target) return null;
    const base = target.replace(/\.[^.]+$/, '');
    return existingFiles.find((f) => f.file_name.toLowerCase().includes(base)) || null;
  }, [existingFiles, selectedFile, title]);

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleSubmit = async (status: DocumentStatus) => {
    if (!selectedFile) {
      setErrorMsg('Selecione um arquivo antes de enviar.');
      return;
    }
    setErrorMsg(null);
    await onSubmitUpload({
      file: selectedFile,
      title: title.trim() || selectedFile.name,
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

  const fileExt = selectedFile ? deriveShortExt(selectedFile.name, selectedFile.type) : null;
  const sizeLabel = selectedFile
    ? selectedFile.size >= 1024 * 1024
      ? `${(selectedFile.size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
      : `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF1F4] text-[#14202B]">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3.5 bg-white border-b border-[#DDE3E8]">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1.5 text-sm text-[#1F4E9C] hover:text-[#163A75] min-h-[44px] cursor-pointer font-medium"
        >
          <ChevronLeft size={16} />
          <span>Cancelar</span>
        </button>
        <h1 className="m-0 text-lg font-semibold text-[#14202B]">
          Enviar arquivo para {folderName || 'Arquivo Municipal'}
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
          {/* Dropzone / Selected File */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFileChosen(e.dataTransfer.files?.[0] || null);
            }}
            className={`border-2 border-dashed rounded-[10px] p-6 flex flex-wrap items-center gap-4 transition-colors ${
              dragOver ? 'border-[#1F4E9C] bg-[#EAF1FB]' : 'border-[#9FB3CC] bg-[#F5F8FC]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
            />

            {selectedFile && fileExt ? (
              <>
                <span
                  className="flex-none w-11 text-center text-[11px] font-bold py-2 rounded-md text-white"
                  style={{ backgroundColor: fileExt.bg }}
                >
                  {fileExt.label}
                </span>
                <div className="flex-1 min-w-[240px] flex flex-col gap-1.5">
                  <span className="font-semibold text-[15px] text-[#14202B] break-words">
                    {selectedFile.name}
                  </span>
                  <span className="text-[13px] text-[#5B6773]">
                    {sizeLabel} · pronto para envio
                    {similarFile && (
                      <> · já existe arquivo parecido: <strong className="text-[#14202B]">{similarFile.file_name}</strong></>
                    )}
                  </span>
                  <div aria-hidden="true" className="h-1.5 bg-[#DCE4EE] rounded-full overflow-hidden">
                    <div
                      className="h-1.5 bg-[#1C7A4A] rounded-full transition-all"
                      style={{ width: `${uploading ? Math.max(10, progressPercent) : 100}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="h-11 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm cursor-pointer"
                >
                  Trocar arquivo
                </button>
              </>
            ) : (
              <div className="w-full flex flex-col items-center text-center gap-2 py-3">
                <UploadCloud size={28} className="text-[#1F4E9C]" />
                <p className="m-0 text-sm font-semibold text-[#14202B]">
                  Arraste o documento aqui ou selecione do computador
                </p>
                <p className="m-0 text-xs text-[#5B6773]">
                  PDF, DOCX, XLSX, imagens ou outros formatos · até {MAX_UPLOAD_MB} MB
                </p>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="mt-1 h-10 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm font-medium text-[#14202B] cursor-pointer"
                >
                  Selecionar arquivo
                </button>
              </div>
            )}
          </div>

          {/* Identificação */}
          <section className="bg-white border border-[#DDE3E8] rounded-[10px] p-6 flex flex-col gap-4">
            <h2 className="m-0 text-base font-semibold text-[#14202B]">Identificação</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Título</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Termo de referência – Recapeamento Av. Central"
                  className="h-11 border border-[#C9D2DA] rounded-lg px-3 text-sm font-normal outline-none focus:border-[#1F4E9C]"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Nº de protocolo</span>
                <input
                  value={`${protocol} (gerado automaticamente)`}
                  readOnly
                  className="h-11 border border-[#DDE3E8] bg-[#F4F6F8] rounded-lg px-3 text-sm font-normal font-mono text-[#3A4652] outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Tipo documental</span>
                <select
                  value={doctype}
                  onChange={(e) => setDoctype(e.target.value)}
                  className="h-11 border border-[#C9D2DA] rounded-lg px-2.5 text-sm font-normal bg-white outline-none focus:border-[#1F4E9C]"
                >
                  {DOCTYPE_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Processo vinculado (opcional)</span>
                <input
                  value={linkedProcess}
                  onChange={(e) => setLinkedProcess(e.target.value)}
                  placeholder="Ex.: PA 2026/1187"
                  className="h-11 border border-[#C9D2DA] rounded-lg px-3 text-sm font-normal outline-none focus:border-[#1F4E9C]"
                />
              </label>
            </div>
          </section>

          {/* Acesso e proteção de dados */}
          <section className="bg-white border border-[#DDE3E8] rounded-[10px] p-6 flex flex-col gap-4">
            <h2 className="m-0 text-base font-semibold text-[#14202B]">Acesso e proteção de dados</h2>

            <fieldset className="border-0 m-0 p-0">
              <legend className="text-[13px] font-semibold mb-2.5">Nível de acesso (LAI)</legend>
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
                    className={`flex gap-2.5 items-start rounded-lg p-3 text-sm cursor-pointer ${
                      access === item.value
                        ? 'border-2 border-[#1F4E9C] bg-[#F3F7FD]'
                        : 'border border-[#C9D2DA] bg-white'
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
                      <strong>{item.value}</strong>
                      <br />
                      <span className="text-[12.5px] text-[#5B6773]">{item.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="border-0 m-0 p-0 flex flex-wrap gap-4 items-center">
              <legend className="text-[13px] font-semibold mb-2">Contém dados pessoais (LGPD)?</legend>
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
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Prazo de guarda</span>
                <input
                  value={retention}
                  readOnly
                  className="h-11 border border-[#DDE3E8] bg-[#F4F6F8] rounded-lg px-3 text-sm font-normal text-[#3A4652] outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                <span>Palavras-chave</span>
                <input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="Ex.: pavimentação, recapeamento, Av. Central"
                  className="h-11 border border-[#C9D2DA] rounded-lg px-3 text-sm font-normal outline-none focus:border-[#1F4E9C]"
                />
              </label>
            </div>
          </section>

          {errorMsg && (
            <p className="m-0 text-xs font-medium text-[#A21C10] bg-[#FBE3E1] rounded-lg px-4 py-3">
              {errorMsg}
            </p>
          )}

          <div className="flex gap-2.5 flex-wrap justify-end">
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleSubmit('Rascunho')}
              className="h-11 px-[18px] border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm cursor-pointer disabled:opacity-50"
            >
              Salvar como rascunho
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="h-11 px-[22px] border-0 bg-[#1F4E9C] hover:bg-[#163A75] text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {uploading ? 'Enviando...' : 'Enviar e registrar'}
            </button>
          </div>
        </form>

        {/* Right Info Card */}
        <aside className="flex-[1_1_300px] max-w-full lg:max-w-[360px] w-full bg-white border border-[#DDE3E8] rounded-[10px] p-5 flex flex-col gap-3.5">
          <h2 className="m-0 text-[15px] font-semibold text-[#14202B]">Ao enviar, o sistema vai</h2>
          <ol className="m-0 pl-5 flex flex-col gap-2.5 text-[13.5px] leading-relaxed list-decimal">
            <li>
              Salvar o arquivo no Drive em{' '}
              <span className="font-mono text-xs">{folderPathLabel || 'Arquivo Municipal'}</span>
            </li>
            <li>Aplicar as permissões da pasta e do nível de acesso escolhido</li>
            <li>Gravar a v1 com seu nome, lotação e data/hora</li>
            <li>Registrar o envio no log de auditoria</li>
            <li>Disponibilizar para transparência (quando classificado como Público)</li>
          </ol>
          <p className="m-0 text-[12.5px] text-[#5B6773] border-t border-[#EEF1F4] pt-3">
            Os campos de classificação vêm pré-preenchidos pelo tipo documental e pela pasta. O servidor só confirma.
          </p>
        </aside>
      </div>
    </div>
  );
};
