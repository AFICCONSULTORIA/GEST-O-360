import React, { useState } from 'react';
import { ChevronLeft, ExternalLink, FileUp, Lock } from 'lucide-react';
import { DriveFileRecord } from '../../../lib/api/driveFiles';
import { FileExtendedMeta } from '../lib/arquivoMunicipalMeta';

interface ArquivoEditViewProps {
  file: DriveFileRecord;
  meta: FileExtendedMeta;
  folderName: string;
  saving: boolean;
  onBack: () => void;
  onSaveVersion: (params: {
    mode: 'new_version' | 'new_file';
    reason: string;
    draftNote: string;
    notifyOwner: boolean;
    replacementFile?: File | null;
  }) => Promise<void>;
  onDiscardLock: () => void;
  onRestoreVersion: (versionNumber: number) => void;
  onOpenPreview: (file: DriveFileRecord) => void;
  onOpenAuditForFile: (protocol: string) => void;
}

export const ArquivoEditView: React.FC<ArquivoEditViewProps> = ({
  file,
  meta,
  folderName,
  saving,
  onBack,
  onSaveVersion,
  onDiscardLock,
  onRestoreVersion,
  onOpenPreview,
  onOpenAuditForFile,
}) => {
  const [saveMode, setSaveMode] = useState<'new_version' | 'new_file'>('new_version');
  const [reason, setReason] = useState('');
  const [draftNote, setDraftNote] = useState(meta.draftNote || file.description || '');
  const [notifyOwner, setNotifyOwner] = useState(true);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nextVersion = meta.version + 1;
  const savedTime = meta.lockedAt || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const handleSubmit = async () => {
    if (!reason.trim()) {
      setErrorMsg('Informe o motivo da alteração para registrar no histórico e na auditoria.');
      return;
    }
    setErrorMsg(null);
    await onSaveVersion({
      mode: saveMode,
      reason: reason.trim(),
      draftNote: draftNote.trim(),
      notifyOwner,
      replacementFile,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF1F4] text-[#14202B]">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3.5 bg-white border-b border-[#DDE3E8]">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-[#1F4E9C] hover:text-[#163A75] min-h-[44px] cursor-pointer font-medium"
        >
          <ChevronLeft size={16} />
          <span>{folderName || 'Arquivo Municipal'}</span>
        </button>

        <div className="flex-1 min-w-[260px] flex flex-col">
          <span className="font-semibold text-base text-[#14202B] truncate">{file.file_name}</span>
          <span className="font-mono text-[12.5px] text-[#3A4652]">
            {meta.protocol} · editando a partir da v{meta.version}
          </span>
        </div>

        <span className="flex items-center gap-2 text-[13px] text-[#1C5A38]">
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#1C7A4A]" />
          <span>Rascunho protegido desde {savedTime}</span>
        </span>
      </header>

      {/* Lock Banner */}
      <div className="flex gap-3 items-center flex-wrap bg-[#FDF1DC] text-[#6B3F00] px-5 sm:px-7 py-3 text-sm">
        <Lock size={18} className="shrink-0" />
        <span className="flex-1 min-w-[280px]">
          <strong>Arquivo bloqueado para você desde {savedTime}.</strong> Outras pessoas veem a v{meta.version} em modo
          leitura até você salvar ou descartar. O bloqueio expira após 4 h sem atividade.
        </span>
      </div>

      {/* Main Layout */}
      <div className="flex flex-wrap gap-6 p-5 sm:p-7 items-start">
        <section
          aria-label="Editor"
          className="flex-[999_1_560px] min-w-0 bg-white border border-[#DDE3E8] rounded-[10px] flex flex-col min-h-[580px] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#EEF1F4] flex-wrap">
            <span className="text-xs text-[#5B6773] px-2.5 py-1.5 border border-dashed border-[#C9D2DA] rounded-md">
              Área de edição controlada · {meta.doctype}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenPreview(file)}
                className="px-3 py-1.5 rounded-md border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#14202B] cursor-pointer"
              >
                Visualizar arquivo atual
              </button>
              {file.web_view_link && (
                <a
                  href={file.web_view_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-md border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#1F4E9C] inline-flex items-center gap-1.5"
                >
                  <span>Abrir no Google Drive</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>

          <div className="flex-1 flex justify-center p-6 sm:p-8 bg-[#F7F9FA]">
            <div className="w-full max-w-[680px] bg-white shadow-sm border border-[#E5E9EE] p-7 sm:p-10 flex flex-col gap-5 text-sm leading-relaxed">
              <div className="flex flex-col gap-1 border-b border-[#EEF1F4] pb-4">
                <span className="text-xs text-[#5B6773] uppercase tracking-[0.06em]">
                  Documento em edição ({meta.access})
                </span>
                <span className="font-bold text-base text-[#14202B]">{file.file_name}</span>
                <span className="font-mono text-xs text-[#5B6773]">
                  Protocolo {meta.protocol} · Versão base v{meta.version}
                </span>
              </div>

              <label className="flex flex-col gap-2 text-[13px] font-semibold text-[#14202B]">
                <span>Anotações da revisão / Despacho técnico</span>
                <textarea
                  rows={8}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Descreva as alterações realizadas no documento, despachos ou observações desta versão..."
                  className="w-full text-sm font-normal border border-[#C9D2DA] rounded-lg p-3 resize-y outline-none focus:border-[#1F4E9C]"
                />
              </label>

              <div className="border border-dashed border-[#9FB3CC] bg-[#F5F8FC] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[13px] font-semibold text-[#14202B]">
                    {replacementFile ? replacementFile.name : 'Anexar arquivo revisado (opcional)'}
                  </span>
                  <span className="text-xs text-[#5B6773]">
                    {replacementFile
                      ? `${(replacementFile.size / 1024).toFixed(1)} KB · será enviado ao salvar`
                      : 'Se editou localmente ou no Drive, anexe aqui para registrar o novo binário'}
                  </span>
                </div>
                <label className="h-10 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-xs font-semibold text-[#14202B] inline-flex items-center gap-2 cursor-pointer">
                  <FileUp size={14} />
                  <span>{replacementFile ? 'Trocar arquivo' : 'Selecionar arquivo'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => setReplacementFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Right Aside: Save + Version History */}
        <aside className="flex-[1_1_340px] max-w-full lg:max-w-[400px] w-full flex flex-col gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
            className="bg-white border border-[#DDE3E8] rounded-[10px] p-5 flex flex-col gap-4"
          >
            <h2 className="m-0 text-[17px] font-semibold text-[#14202B]">Salvar alterações</h2>

            <fieldset className="border-0 m-0 p-0 flex flex-col gap-2">
              <legend className="text-[13px] font-semibold mb-2">Tipo de alteração</legend>

              <label
                className={`flex gap-2.5 items-start rounded-lg p-3 text-sm cursor-pointer ${
                  saveMode === 'new_version'
                    ? 'border-2 border-[#1F4E9C] bg-[#F3F7FD]'
                    : 'border border-[#C9D2DA] bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="tipo"
                  checked={saveMode === 'new_version'}
                  onChange={() => setSaveMode('new_version')}
                  className="mt-1"
                />
                <span>
                  <strong>Nova versão (v{nextVersion})</strong>
                  <br />
                  <span className="text-[13px] text-[#5B6773]">
                    Mantém a v{meta.version} intacta no histórico
                  </span>
                </span>
              </label>

              <label
                className={`flex gap-2.5 items-start rounded-lg p-3 text-sm cursor-pointer ${
                  saveMode === 'new_file'
                    ? 'border-2 border-[#1F4E9C] bg-[#F3F7FD]'
                    : 'border border-[#C9D2DA] bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="tipo"
                  checked={saveMode === 'new_file'}
                  onChange={() => setSaveMode('new_file')}
                  className="mt-1"
                />
                <span>
                  <strong>Salvar como novo arquivo</strong>
                  <br />
                  <span className="text-[13px] text-[#5B6773]">
                    Gera outro protocolo, sem alterar este
                  </span>
                </span>
              </label>
            </fieldset>

            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              <span>Motivo da alteração</span>
              <span className="font-normal text-[#5B6773]">
                Obrigatório. Fica gravado no log e no histórico.
              </span>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: Inclusão de fiança bancária no item 7.2 conforme parecer jurídico..."
                className="text-sm font-normal border border-[#C9D2DA] rounded-lg p-2.5 resize-y outline-none focus:border-[#1F4E9C]"
              />
            </label>

            {errorMsg && (
              <p className="m-0 text-xs font-medium text-[#A21C10] bg-[#FBE3E1] rounded-md px-3 py-2">
                {errorMsg}
              </p>
            )}

            <label className="flex gap-2.5 items-center text-sm min-h-[40px] cursor-pointer">
              <input
                type="checkbox"
                checked={notifyOwner}
                onChange={(e) => setNotifyOwner(e.target.checked)}
              />
              <span>Avisar responsável ({file.uploaded_by_name || 'Servidor'})</span>
            </label>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={saving}
                className="h-11 bg-[#1F4E9C] hover:bg-[#163A75] text-white border-0 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? 'Salvando...'
                  : saveMode === 'new_version'
                  ? `Salvar v${nextVersion} e liberar arquivo`
                  : 'Salvar como novo arquivo'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onDiscardLock}
                className="h-11 bg-white hover:bg-[#FBE3E1]/40 text-[#A21C10] border border-[#E3B4AE] rounded-lg text-sm cursor-pointer disabled:opacity-50"
              >
                Descartar rascunho e liberar
              </button>
            </div>
          </form>

          {/* Version History */}
          <section className="bg-white border border-[#DDE3E8] rounded-[10px] p-5 flex flex-col gap-3.5">
            <div className="flex justify-between items-baseline">
              <h2 className="m-0 text-[15px] font-semibold text-[#14202B]">Histórico de versões</h2>
              <button
                type="button"
                onClick={() => onOpenAuditForFile(meta.protocol)}
                className="text-[13px] text-[#1F4E9C] hover:underline cursor-pointer"
              >
                Log do arquivo
              </button>
            </div>

            <ol className="list-none m-0 p-0 flex flex-col gap-3.5">
              {meta.versions.map((ver, idx) => (
                <li
                  key={ver.version}
                  className="grid grid-cols-[36px_minmax(0,1fr)] gap-2.5 text-[13px] leading-snug"
                >
                  <span
                    className={`font-mono font-medium ${
                      idx === 0 ? 'text-[#1F4E9C]' : 'text-[#3A4652]'
                    }`}
                  >
                    v{ver.version}
                  </span>
                  <span>
                    <strong>{ver.author}</strong> · {ver.createdAt}
                    <br />
                    <span className="text-[#3A4652]">{ver.reason}</span>
                    {idx > 0 && (
                      <span className="flex gap-3 mt-1">
                        <button
                          type="button"
                          onClick={() => onRestoreVersion(ver.version)}
                          className="text-xs text-[#1F4E9C] hover:underline cursor-pointer"
                        >
                          Restaurar como v{nextVersion}
                        </button>
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
};
