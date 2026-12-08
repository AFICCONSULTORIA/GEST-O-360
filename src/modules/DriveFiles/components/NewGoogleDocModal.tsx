import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText, RefreshCw, X } from 'lucide-react';
import { AccessLevel } from '../lib/arquivoMunicipalMeta';

interface NewGoogleDocModalProps {
  open: boolean;
  folderName: string | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    docKind: 'document' | 'spreadsheet';
    name: string;
    access: AccessLevel;
  }) => Promise<void>;
}

export const NewGoogleDocModal: React.FC<NewGoogleDocModalProps> = ({
  open,
  folderName,
  saving,
  onClose,
  onSubmit,
}) => {
  const [docKind, setDocKind] = useState<'document' | 'spreadsheet'>('document');
  const [name, setName] = useState('');
  const [access, setAccess] = useState<AccessLevel>('Restrito');

  useEffect(() => {
    if (open) {
      setDocKind('document');
      setName('');
      setAccess('Restrito');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSubmit({ docKind, name: name.trim(), access });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !saving && onClose()}
    >
      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 w-full max-w-md rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="m-0 text-base font-black text-neutral-900 dark:text-white">
              Novo documento online
            </h3>
            <p className="m-0 mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Será criado em <strong>{folderName || 'Arquivo Municipal'}</strong> e aberto no editor.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setDocKind('document')}
            className={`p-3.5 rounded-2xl border text-left flex flex-col gap-2 cursor-pointer transition-all ${
              docKind === 'document'
                ? 'border-2 border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-neutral-200 dark:border-neutral-700 hover:border-blue-300'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <FileText size={18} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-black text-neutral-900 dark:text-white">Google Docs</span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Ofícios, atas, editais</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDocKind('spreadsheet')}
            className={`p-3.5 rounded-2xl border text-left flex flex-col gap-2 cursor-pointer transition-all ${
              docKind === 'spreadsheet'
                ? 'border-2 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-neutral-200 dark:border-neutral-700 hover:border-emerald-300'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-black text-neutral-900 dark:text-white">Google Planilhas</span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Orçamentos, controles</span>
            </div>
          </button>
        </div>

        <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
          <span>Título do arquivo</span>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              docKind === 'document'
                ? 'Ex: Ofício 042-2026 – Secretaria de Obras'
                : 'Ex: Planilha Orçamentária – Pavimentação 2026'
            }
            className="h-11 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-sm font-normal text-neutral-900 dark:text-white outline-none focus:border-blue-500"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
          <span>Nível de acesso (LAI)</span>
          <select
            value={access}
            onChange={(e) => setAccess(e.target.value as AccessLevel)}
            className="h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
          >
            <option value="Público">Público (Transparência)</option>
            <option value="Restrito">Restrito (Servidores da secretaria)</option>
          </select>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving && <RefreshCw size={13} className="animate-spin" />}
            <span>{saving ? 'Criando...' : 'Criar e abrir editor'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
