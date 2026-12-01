-- ==============================================================================
-- FASE 5 — GESTÃO, BASE DE CONHECIMENTO (`support_articles`) E MACROS (`support_macros`)
-- Versão: 20261201070000
-- Objetivo:
--   1. Criar `public.support_articles` para autoatendimento inteligente antes da
--      abertura de chamado e consulta pela equipe.
--   2. Criar `public.support_macros` com respostas prontas exclusivas da equipe.
--   3. Aplicar RLS estrito (InitPlan) e seeds idempotentes iniciais.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.support_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  module_key TEXT NOT NULL DEFAULT 'geral',
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_articles_module_published
  ON public.support_articles (module_key, is_published);

CREATE TABLE IF NOT EXISTS public.support_macros (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shortcut TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'geral',
  content TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_macros_active
  ON public.support_macros (is_active, category);

-- RLS estrito (InitPlan) — sem acesso anônimo
REVOKE ALL ON TABLE public.support_articles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.support_macros FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_articles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_macros TO authenticated;

ALTER TABLE public.support_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_macros ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_articles_select ON public.support_articles;
CREATE POLICY support_articles_select ON public.support_articles
  FOR SELECT TO authenticated
  USING (
    is_published = true
    OR (SELECT public.is_super_admin())
    OR (SELECT public.is_active_support_agent())
  );

DROP POLICY IF EXISTS support_articles_manage ON public.support_articles;
CREATE POLICY support_articles_manage ON public.support_articles
  FOR ALL TO authenticated
  USING ((SELECT public.is_support_supervisor()))
  WITH CHECK ((SELECT public.is_support_supervisor()));

DROP POLICY IF EXISTS support_macros_select ON public.support_macros;
CREATE POLICY support_macros_select ON public.support_macros
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.is_active_support_agent())
  );

DROP POLICY IF EXISTS support_macros_manage ON public.support_macros;
CREATE POLICY support_macros_manage ON public.support_macros
  FOR ALL TO authenticated
  USING ((SELECT public.is_support_supervisor()))
  WITH CHECK ((SELECT public.is_support_supervisor()));

-- Seeds iniciais idempotentes
INSERT INTO public.support_articles (slug, title, module_key, summary, content, tags, is_published)
VALUES
  (
    'como-autorizar-sessao-assistida',
    'Como funciona a sessão assistida do suporte',
    'geral',
    'Entenda como autorizar e encerrar o acesso temporário do suporte com total segurança.',
    'Quando o atendente precisar verificar uma tela, você receberá um aviso no topo do sistema informando quem pede, o motivo, os módulos e o tempo (30 min). Você pode autorizar ou recusar, e encerrar a qualquer momento clicando em Encerrar na hora.',
    ARRAY['suporte', 'sessao', 'seguranca'],
    true
  ),
  (
    'como-imprimir-boletim-urna',
    'Como imprimir o Boletim Oficial da Urna e Auditoria',
    'education',
    'Passo a passo para gerar a folha A4 oficial da eleição escolar sem cortes.',
    'Acesse Educação -> Eleição Escolar -> clique em Boletim de Urna na barra superior para pré-visualizar e imprimir em A4. Para auditoria cronológica de comprovantes e CPFs mascarados, abra a aba Auditoria (CPFs) e clique em Boletim de Auditoria.',
    ARRAY['educacao', 'votacao', 'boletim', 'impressao'],
    true
  ),
  (
    'erro-carregar-arquivos-drive',
    'Banco de Arquivos: como organizar pastas e enviar arquivos grandes',
    'drive_files',
    'Orientações sobre a árvore única de pastas e envio em partes no Banco de Arquivos.',
    'Use o menu lateral de pastas para navegar pelas secretarias e subpastas. Arquivos grandes são enviados automaticamente em partes com barra de progresso. Caso o envio interrompa, verifique sua conexão e clique em tentar novamente.',
    ARRAY['drive', 'arquivos', 'upload', 'pastas'],
    true
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.support_macros (shortcut, title, category, content, is_active)
VALUES
  (
    '/boas-vindas',
    'Saudação inicial',
    'atendimento',
    'Olá! Assumi o seu chamado e já estou analisando o contexto técnico enviado. Em instantes retorno com a orientação.',
    true
  ),
  (
    '/pedir-autorizacao',
    'Aviso de pedido de sessão assistida',
    'sessao',
    'Enviei um pedido de sessão assistida para visualizar somente o módulo do chamado por 30 minutos. Caso concorde, clique em Autorizar no aviso no topo da tela.',
    true
  ),
  (
    '/confirmar-resolucao',
    'Confirmação de resolução',
    'encerramento',
    'Realizei o ajuste solicitado e registrei o resumo no chamado. Poderia testar na sua tela e confirmar se ficou tudo certo?',
    true
  )
ON CONFLICT (shortcut) DO NOTHING;

NOTIFY pgrst, 'reload schema';
