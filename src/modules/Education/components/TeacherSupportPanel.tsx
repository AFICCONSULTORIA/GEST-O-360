import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Headset, LifeBuoy, Search } from 'lucide-react';
import { SupportArticle, fetchSupportArticles } from '../../../lib/api/supportKnowledge';
import { openSupportHelpModal } from '../../../components/support/SupportHelpLauncher';

export const TeacherSupportPanel: React.FC = () => {
  const [articles, setArticles] = useState<SupportArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<SupportArticle | null>(null);

  useEffect(() => {
    let active = true;
    void fetchSupportArticles().then((res) => {
      if (!active) return;
      if (!res.error && res.data) {
        setArticles(res.data.filter((a) => a.is_published));
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q)
    );
  }, [articles, searchQuery]);

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto w-full pb-24 md:pb-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-neutral-900 p-6 md:p-8 rounded-3xl border border-neutral-200/60 dark:border-neutral-800 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-3.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-2xl">
            <LifeBuoy size={28} />
          </div>
          <div>
            <h2 className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight">
              Central de Ajuda e Suporte Oficial
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
              Abra chamados acompanhados pela equipe do Gestão 360 ou consulte os guias publicados.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openSupportHelpModal()}
          className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <Headset size={16} /> Abrir ou acompanhar chamado
        </button>
      </div>

      <div className="bg-white dark:bg-neutral-900 p-6 rounded-3xl border border-neutral-200/60 dark:border-neutral-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
            <BookOpen size={18} className="text-emerald-600" />
            Base de Conhecimento
          </h3>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar guias publicados..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white outline-none"
            />
          </div>
        </div>

        {isLoading ? (
          <p className="text-xs text-neutral-500 py-6 text-center">Carregando base de conhecimento...</p>
        ) : filteredArticles.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
            <p className="text-sm font-bold text-neutral-700 dark:text-neutral-300">
              Ainda não há artigos publicados para esta busca.
            </p>
            <p className="text-xs text-neutral-500">
              Precisa de ajuda agora? Use o botão acima para abrir um chamado oficial.
            </p>
          </div>
        ) : selectedArticle ? (
          <div className="space-y-3 p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                {selectedArticle.category}
              </span>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="text-xs font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
              >
                Voltar para a lista
              </button>
            </div>
            <h4 className="text-base font-black text-neutral-900 dark:text-white">
              {selectedArticle.title}
            </h4>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-line leading-relaxed">
              {selectedArticle.content}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredArticles.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => setSelectedArticle(article)}
                className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/10 border border-neutral-200/70 dark:border-neutral-700/70 text-left transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                  {article.category}
                </span>
                <p className="text-sm font-bold text-neutral-900 dark:text-white mt-1">
                  {article.title}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
