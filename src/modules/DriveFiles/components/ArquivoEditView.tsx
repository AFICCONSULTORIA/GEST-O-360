import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ExternalLink, FileUp, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { DriveFileRecord, manageDriveEditSession } from '../../../lib/api/driveFiles';
import { FileExtendedMeta } from '../lib/arquivoMunicipalMeta';

function isGoogleEditableFile(file: DriveFileRecord): boolean {
  const mime = (file.mime_type || '').toLowerCase();
  const name = (file.file_name || '').toLowerCase();
  return (
    mime === 'application/vnd.google-apps.document' ||
    mime === 'application/vnd.google-apps.spreadsheet' ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    name.endsWith('.docx') ||
    name.endsWith('.xlsx')
  );
}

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
  const [editorTab, setEditorTab] = useState<'google' | 'notes'>(() =>
    isGoogleEditableFile(file) && meta.access !== 'Sigiloso' ? 'google' : 'notes'
  );
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const permissionIdRef = useRef<string | null>(null);

  const canUseGoogleEmbed = isGoogleEditableFile(file) && meta.access !== 'Sigiloso';

  const endEditSession = async (useKeepalive = false) => {
    const permId = permissionIdRef.current;
    if (!permId || !file.drive_file_id) return;
    permissionIdRef.current = null;
    try {
      await manageDriveEditSession({
        mode: 'end',
        driveFileId: file.drive_file_id,
        permissionId: permId,
        keepalive: useKeepalive,
      });
    } catch {
      // Melhor esforço ao encerrar sessão temporária
    }
  };

  useEffect(() => {
    if (!canUseGoogleEmbed || !file.drive_file_id) return;
    let cancelled = false;
    setSessionLoading(true);
    setSessionError(null);

    const handlePageExit = () => {
      void endEditSession(true);
    };
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    manageDriveEditSession({ mode: 'start', driveFileId: file.drive_file_id })
      .then((res) => {
        if (cancelled) {
          if (res.permissionId) {
            void manageDriveEditSession({
              mode: 'end',
              driveFileId: file.drive_file_id,
              permissionId: res.permissionId,
              keepalive: true,
            });
          }
          return;
        }
        permissionIdRef.current = res.permissionId || null;
        setEmbedUrl(res.embedUrl || null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSessionError(
            err instanceof Error ? err.message : 'Não foi possível abrir o editor embutido do Google.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSessionLoading(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      void endEditSession(true);
    };
  }, [canUseGoogleEmbed, file.drive_file_id]);

  const nextVersion = meta.version + 1;
  const savedTime = meta.lockedAt || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const handleSubmit = async () => {
    if (!reason.trim()) {
      setErrorMsg('Informe o motivo da alteração para registrar no histórico e na auditoria.');
      return;
    }
    setErrorMsg(null);
    await endEditSession();
    await onSaveVersion({
      mode: saveMode,
      reason: reason.trim(),
      draftNote: draftNote.trim(),
      notifyOwner,
      replacementFile,
    });
  };

  const handleDiscard = async () => {
    await endEditSession();
    onDiscardLock();
  };

  const handleBackClick = async () => {
    await endEditSession();
    onBack();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F8] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => {
            void handleBackClick();
          }}
          className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 flex items-center gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
        >
          <ChevronLeft size={15} />
          <span>{folderName || 'Arquivo Municipal'}</span>
        </button>

        <div className="flex-1 min-w-[240px] flex flex-col">
          <span className="font-black text-base text-neutral-900 dark:text-white truncate">{file.file_name}</span>
          <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
            {meta.protocol} · editando a partir da v{meta.version}
          </span>
        </div>

        <span className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Rascunho protegido desde {savedTime}</span>
        </span>
      </header>

      {/* Lock Banner */}
      <div className="flex gap-3 items-center flex-wrap bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 px-5 sm:px-7 py-3 text-xs sm:text-sm">
        <Lock size={17} className="shrink-0 text-amber-600 dark:text-amber-400" />
        <span className="flex-1 min-w-[280px]">
          <strong>Arquivo bloqueado para você desde {savedTime}.</strong> Outras pessoas veem a v{meta.version} em modo
          leitura até você salvar ou descartar. O bloqueio expira após 4 h sem atividade.
        </span>
      </div>

      {/* Main Layout */}
      <div className="flex flex-wrap gap-6 p-5 sm:p-7 items-start">
        <section
          aria-label="Editor"
          className="flex-[999_1_560px] min-w-0 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs flex flex-col min-h-[560px] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-neutral-100 dark:border-neutral-800 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {canUseGoogleEmbed && (
                <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-neutral-800">
                  <button
                    type="button"
                    onClick={() => setEditorTab('google')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      editorTab === 'google'
                        ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    Editor Google Docs / Planilhas
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('notes')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      editorTab === 'notes'
                        ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    Anotações & Anexo
                  </button>
                </div>
              )}
              {!canUseGoogleEmbed && (
                <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 px-2.5 py-1 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-lg">
                  Área de edição controlada · {meta.doctype}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenPreview(file)}
                className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
              >
                Visualizar arquivo atual
              </button>
              {file.web_view_link && (
                <a
                  href={file.web_view_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5"
                >
                  <span>Abrir em nova aba</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>

          {canUseGoogleEmbed && editorTab === 'google' ? (
            <div className="flex-1 flex flex-col bg-neutral-50 dark:bg-neutral-950 min-h-[640px]">
              {sessionLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10 text-sm text-neutral-500 dark:text-neutral-400">
                  <RefreshCw size={22} className="animate-spin text-blue-600" />
                  <span>Habilitando sessão temporária de edição no Google Drive...</span>
                </div>
              ) : sessionError || !embedUrl ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10 text-center max-w-md mx-auto">
                  <ShieldAlert size={28} className="text-amber-600" />
                  <p className="m-0 text-sm font-bold text-neutral-800 dark:text-neutral-100">
                    {sessionError || 'Editor embutido indisponível para este arquivo.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditorTab('notes')}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Usar anotações e anexo revisado
                  </button>
                </div>
              ) : (
                <>
                  <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200/70 dark:border-emerald-900/60 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                    <span>
                      Sessão temporária ativa: edite diretamente abaixo. A permissão é revogada automaticamente ao salvar ou sair.
                    </span>
                  </div>
                  <iframe
                    src={embedUrl}
                    title={`Editor online: ${file.file_name}`}
                    className="w-full flex-1 min-h-[620px] border-0 bg-white"
                    allow="clipboard-read; clipboard-write"
                  />
                </>
              )}
            </div>
          ) : (
            <div className="flex-1 flex justify-center p-6 sm:p-8 bg-neutral-50/70 dark:bg-neutral-950/50">
              <div className="w-full max-w-[680px] bg-white dark:bg-neutral-900 shadow-xs border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 flex flex-col gap-5 text-sm leading-relaxed">
                {meta.access === 'Sigiloso' && isGoogleEditableFile(file) && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} className="shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Proteção LGPD/LAI:</strong> documentos classificados como <strong>Sigilosos</strong> não
                      liberam link temporário de edição embutida. Edite localmente e anexe a nova versão abaixo.
                    </span>
                  </div>
                )}
                <div className="flex flex-col gap-1 border-b border-neutral-100 dark:border-neutral-800 pb-4">
                <span className="text-[11px] font-black text-neutral-400 uppercase tracking-wider">
                  Documento em edição ({meta.access})
                </span>
                <span className="font-black text-base text-neutral-900 dark:text-white">{file.file_name}</span>
                <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                  Protocolo {meta.protocol} · Versão base v{meta.version}
                </span>
              </div>

              <label className="flex flex-col gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <span>Anotações da revisão / Despacho técnico</span>
                <textarea
                  rows={8}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Descreva as alterações realizadas no documento, despachos ou observações desta versão..."
                  className="w-full text-sm font-normal border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white rounded-xl p-3 resize-y outline-none focus:border-blue-500"
                />
              </label>

              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-xs font-bold text-neutral-900 dark:text-white">
                    {replacementFile ? replacementFile.name : 'Anexar arquivo revisado (opcional)'}
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {replacementFile
                      ? `${(replacementFile.size / 1024).toFixed(1)} KB · será enviado ao salvar`
                      : 'Se editou localmente ou no Drive, anexe aqui para registrar o novo binário'}
                  </span>
                </div>
                <label className="h-9 px-3.5 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-2 cursor-pointer">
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
          )}
        </section>

        {/* Right Aside: Save + Version History */}
        <aside className="flex-[1_1_340px] max-w-full lg:max-w-[400px] w-full flex flex-col gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
            className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-5 flex flex-col gap-4"
          >
            <h2 className="m-0 text-base font-black text-neutral-900 dark:text-white">Salvar alterações</h2>

            <fieldset className="border-0 m-0 p-0 flex flex-col gap-2">
              <legend className="text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">Tipo de alteração</legend>

              <label
                className={`flex gap-2.5 items-start rounded-xl p-3 text-sm cursor-pointer ${
                  saveMode === 'new_version'
                    ? 'border-2 border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/50'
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
                  <strong className="text-neutral-900 dark:text-white">Nova versão (v{nextVersion})</strong>
                  <br />
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Mantém a v{meta.version} intacta no histórico
                  </span>
                </span>
              </label>

              <label
                className={`flex gap-2.5 items-start rounded-xl p-3 text-sm cursor-pointer ${
                  saveMode === 'new_file'
                    ? 'border-2 border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800/50'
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
                  <strong className="text-neutral-900 dark:text-white">Salvar como novo arquivo</strong>
                  <br />
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Gera outro protocolo, sem alterar este
                  </span>
                </span>
              </label>
            </fieldset>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
              <span>Motivo da alteração</span>
              <span className="font-normal text-neutral-500 dark:text-neutral-400">
                Obrigatório. Fica gravado no log e no histórico.
              </span>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: Inclusão de fiança bancária no item 7.2 conforme parecer jurídico..."
                className="text-sm font-normal border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white rounded-xl p-2.5 resize-y outline-none focus:border-blue-500"
              />
            </label>

            {errorMsg && (
              <p className="m-0 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            <label className="flex gap-2.5 items-center text-xs font-semibold text-neutral-700 dark:text-neutral-200 min-h-[36px] cursor-pointer">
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
                className="h-11 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border-0 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 shadow-sm"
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
                onClick={() => {
                  void handleDiscard();
                }}
                className="h-10 bg-white dark:bg-neutral-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/70 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Descartar rascunho e liberar
              </button>
            </div>
          </form>

          {/* Version History */}
          <section className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-5 flex flex-col gap-3.5">
            <div className="flex justify-between items-baseline">
              <h2 className="m-0 text-sm font-black text-neutral-900 dark:text-white">Histórico de versões</h2>
              <button
                type="button"
                onClick={() => onOpenAuditForFile(meta.protocol)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Log do arquivo
              </button>
            </div>

            <ol className="list-none m-0 p-0 flex flex-col gap-3.5">
              {meta.versions.map((ver, idx) => (
                <li
                  key={ver.version}
                  className="grid grid-cols-[36px_minmax(0,1fr)] gap-2.5 text-xs leading-snug"
                >
                  <span
                    className={`font-mono font-bold ${
                      idx === 0 ? 'text-blue-600 dark:text-blue-400' : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    v{ver.version}
                  </span>
                  <span className="text-neutral-700 dark:text-neutral-200">
                    <strong className="text-neutral-900 dark:text-white">{ver.author}</strong> · {ver.createdAt}
                    <br />
                    <span className="text-neutral-500 dark:text-neutral-400">{ver.reason}</span>
                    {idx > 0 && (
                      <span className="flex gap-3 mt-1">
                        <button
                          type="button"
                          onClick={() => onRestoreVersion(ver.version)}
                          className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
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
