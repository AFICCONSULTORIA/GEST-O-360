import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Upload,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  KeyRound,
} from 'lucide-react';
import { getApiAuthHeaders } from '../../lib/supabase';

interface CertMetadata {
  configured: boolean;
  institutionId: string;
  cnpj?: string | null;
  subjectName?: string | null;
  adnEnv: 'producao' | 'homologacao';
  lastUsedAt?: string | null;
  updatedAt?: string | null;
}

interface InstitutionCertA1CardProps {
  institutionId?: string;
  institutionName?: string;
  onCertificateUpdated?: () => void;
}

export const InstitutionCertA1Card: React.FC<InstitutionCertA1CardProps> = ({
  institutionId,
  institutionName,
  onCertificateUpdated,
}) => {
  const [cert, setCert] = useState<CertMetadata | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);

  const [pfxFile, setPfxFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [adnEnv, setAdnEnv] = useState<'producao' | 'homologacao'>('producao');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchStatus = React.useCallback(async () => {
    setLoading(true);
    setNeedsLogin(false);
    try {
      const headers = await getApiAuthHeaders();
      if (!headers.Authorization) {
        setNeedsLogin(true);
        setLoading(false);
        return;
      }
      const query = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
      const resp = await fetch(`/api/institution-certificate${query}`, {
        method: 'GET',
        headers,
      });
      if (resp.status === 401) {
        setNeedsLogin(true);
        return;
      }
      if (resp.ok) {
        const data = (await resp.json()) as {
          certificate?: CertMetadata;
          canManage?: boolean;
        };
        setCert(data.certificate || null);
        setCanManage(Boolean(data.canManage));
        if (data.certificate?.adnEnv) setAdnEnv(data.certificate.adnEnv);
        if (data.certificate?.cnpj) setCnpj(data.certificate.cnpj);
      }
    } catch {
      // Ambiente sem API local
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleUploadCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pfxFile || !password) {
      setFeedback({ type: 'err', text: 'Selecione o arquivo .pfx/.p12 e informe a senha do certificado A1.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.includes(',') ? res.split(',')[1] : res);
        };
        reader.onerror = () => reject(new Error('Falha ao ler arquivo .pfx.'));
        reader.readAsDataURL(pfxFile);
      });

      const headers = await getApiAuthHeaders();
      const resp = await fetch('/api/institution-certificate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          institutionId,
          pfxBase64: base64,
          password,
          cnpj: cnpj.replace(/\D/g, ''),
          subjectName: institutionName,
          adnEnv,
        }),
      });

      const data = (await resp.json()) as { ok?: boolean; certificate?: CertMetadata; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback({ type: 'err', text: data.error || 'Não foi possível validar o Certificado A1.' });
        return;
      }

      setCert(data.certificate || null);
      setPfxFile(null);
      setPassword('');
      setFeedback({
        type: 'ok',
        text: 'Certificado A1 validado, criptografado (AES-256-GCM) e ativado para esta Prefeitura!',
      });
      onCertificateUpdated?.();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar certificado A1.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveCertificate = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const headers = await getApiAuthHeaders();
      const query = institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : '';
      const resp = await fetch(`/api/institution-certificate${query}`, {
        method: 'DELETE',
        headers,
      });
      if (resp.ok) {
        setCert((prev) => (prev ? { ...prev, configured: false } : null));
        setFeedback({ type: 'ok', text: 'Certificado A1 removido com sucesso do cofre desta Prefeitura.' });
        onCertificateUpdated?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-slate-50 dark:bg-neutral-800/60 border border-slate-200 dark:border-neutral-700 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Lock size={16} />
          </div>
          <div>
            <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wide">
              Cofre Multi-Prefeituras — Certificado Digital A1 (e-CNPJ)
            </h4>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {institutionName || 'Prefeitura Atual'} • Criptografia AES-256-GCM exclusiva no servidor (nunca exposto no navegador)
            </p>
          </div>
        </div>

        {cert?.configured && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase self-start">
            <ShieldCheck size={12} /> A1 Ativo ({cert.adnEnv})
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-neutral-500 py-2">
          <Loader2 size={14} className="animate-spin" /> Verificando status do cofre A1...
        </div>
      ) : needsLogin ? (
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          Faça login no painel administrativo da Prefeitura para cadastrar ou gerenciar o Certificado Digital A1 (e-CNPJ) desta instância.
        </p>
      ) : (
        <>
          {cert?.configured && (
            <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600" />
                  Certificado A1 configurado para consulta real no ADN (adn.nfse.gov.br)
                </p>
                <p className="text-[11px] text-neutral-500">
                  {cert.cnpj ? `CNPJ: ${cert.cnpj} • ` : ''}
                  Ambiente: <strong>{cert.adnEnv === 'homologacao' ? 'Homologação' : 'Produção'}</strong>
                  {cert.lastUsedAt ? ` • Último uso: ${new Date(cert.lastUsedAt).toLocaleString('pt-BR')}` : ''}
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRemoveCertificate}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer self-start"
                >
                  <Trash2 size={12} /> Remover A1
                </button>
              )}
            </div>
          )}

          {canManage && (
            <form onSubmit={handleUploadCertificate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-dashed border-neutral-300 dark:border-neutral-700 hover:border-indigo-500 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer truncate">
                <Upload size={14} className="text-indigo-500 shrink-0" />
                <span className="truncate">{pfxFile ? pfxFile.name : 'Selecionar .pfx / .p12'}</span>
                <input
                  type="file"
                  accept=".pfx,.p12"
                  onChange={(e) => setPfxFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <div className="relative">
                <KeyRound size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha do Certificado A1"
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
                />
              </div>

              <select
                value={adnEnv}
                onChange={(e) => setAdnEnv(e.target.value as 'producao' | 'homologacao')}
                className="px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
              >
                <option value="producao">ADN Produção (Oficial)</option>
                <option value="homologacao">ADN Homologação (Testes)</option>
              </select>

              <button
                type="submit"
                disabled={submitting || !pfxFile || !password}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                {cert?.configured ? 'Substituir A1' : 'Salvar Certificado A1'}
              </button>
            </form>
          )}
        </>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          {feedback.text}
        </div>
      )}
    </div>
  );
};
