-- ============================================================================
-- MÓDULO: PREMIAÇÕES E RECONHECIMENTOS DA EDUCAÇÃO MUNICIPAL
-- Schema completo multi-tenant (institution_id) com RLS estrito e índices
-- ============================================================================

-- 1. Catálogo de Premiações, Selos, Menções e Programas
CREATE TABLE IF NOT EXISTS public.edu_premiacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  sigla TEXT,
  descricao TEXT,
  esfera TEXT NOT NULL DEFAULT 'nacional' CHECK (esfera IN ('nacional', 'estadual_mt', 'municipal', 'internacional')),
  classificacao TEXT NOT NULL DEFAULT 'premiacao' CHECK (classificacao IN ('premiacao', 'selo', 'mencao_honrosa', 'programa_politica', 'financiamento')),
  prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('maxima', 'alta', 'media', 'normal')),
  rumo_ao_ouro BOOLEAN NOT NULL DEFAULT false,
  orgao_responsavel TEXT,
  link_regulamento TEXT,
  responsavel_nome TEXT,
  status TEXT NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('planejada', 'em_andamento', 'conquistada', 'pendente', 'encerrada')),
  ativa BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_inst_codigo_unique UNIQUE (institution_id, codigo)
);

-- 2. Edições das Premiações (permite regras, metas e pontuações distintas por edição)
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_edicoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  premiacao_id UUID NOT NULL REFERENCES public.edu_premiacoes(id) ON DELETE CASCADE,
  nome_edicao TEXT NOT NULL,
  ano_inicio INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
  ano_fim INTEGER,
  pontuacao_maxima NUMERIC,
  pontuacao_atual NUMERIC,
  meta_numerica NUMERIC,
  meta_unidade TEXT,
  meta_descricao TEXT,
  resultado_alcancado TEXT,
  link_regulamento TEXT,
  prazo_final DATE,
  ativa BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_edicoes_unique UNIQUE (institution_id, premiacao_id, nome_edicao)
);

-- 3. Categorias / Faixas de Pontuação por Edição (Bronze, Prata, Ouro, Diamante...)
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  edicao_id UUID NOT NULL REFERENCES public.edu_premiacoes_edicoes(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  pontuacao_minima NUMERIC,
  pontuacao_maxima NUMERIC,
  cor TEXT DEFAULT '#f59e0b',
  ordem INTEGER NOT NULL DEFAULT 1,
  meta_alvo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_categorias_unique UNIQUE (edicao_id, nome)
);

-- 4. Requisitos por Premiação / Edição (com peso configurável e validação de "Não Aplicável")
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_requisitos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  premiacao_id UUID NOT NULL REFERENCES public.edu_premiacoes(id) ON DELETE CASCADE,
  edicao_id UUID REFERENCES public.edu_premiacoes_edicoes(id) ON DELETE SET NULL,
  codigo TEXT,
  titulo TEXT NOT NULL,
  descricao TEXT,
  eixo TEXT,
  peso NUMERIC NOT NULL DEFAULT 1 CHECK (peso >= 0),
  obrigatorio BOOLEAN NOT NULL DEFAULT true,
  exige_documento BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluido', 'nao_aplicavel')),
  justificativa_nao_aplicavel TEXT,
  validado_por TEXT,
  validado_em TIMESTAMPTZ,
  responsavel_nome TEXT,
  prazo DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Cadastro Centralizado de Indicadores Educacionais
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_indicadores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  area TEXT NOT NULL DEFAULT 'alfabetizacao' CHECK (area IN ('alfabetizacao', 'educacao_infantil', 'ensino_fundamental', 'gestao_educacional')),
  tipo_valor TEXT NOT NULL DEFAULT 'percentual' CHECK (tipo_valor IN ('percentual', 'numerico', 'quantitativo', 'qualitativo')),
  unidade TEXT DEFAULT '%',
  valor_atual NUMERIC,
  valor_qualitativo TEXT,
  meta_desejada NUMERIC,
  meta_qualitativa TEXT,
  fonte_dados TEXT,
  periodicidade TEXT DEFAULT 'Bimestral',
  responsavel_nome TEXT,
  ultima_atualizacao DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_indicadores_inst_cod_unique UNIQUE (institution_id, codigo)
);

-- 6. Vínculo N:N entre Indicadores e Premiações/Requisitos
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_indicadores_vinculos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  indicador_id UUID NOT NULL REFERENCES public.edu_premiacoes_indicadores(id) ON DELETE CASCADE,
  premiacao_id UUID NOT NULL REFERENCES public.edu_premiacoes(id) ON DELETE CASCADE,
  requisito_id UUID REFERENCES public.edu_premiacoes_requisitos(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_ind_vinc_unique UNIQUE (indicador_id, premiacao_id)
);

-- 7. Histórico de Resultados dos Indicadores
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_indicadores_historico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  indicador_id UUID NOT NULL REFERENCES public.edu_premiacoes_indicadores(id) ON DELETE CASCADE,
  data_referencia DATE NOT NULL DEFAULT CURRENT_DATE,
  ano INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
  periodo TEXT,
  valor_numerico NUMERIC,
  valor_qualitativo TEXT,
  observacao TEXT,
  registrado_por TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. Plano de Ação (Tarefas executáveis)
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_tarefas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  nome TEXT NOT NULL,
  descricao TEXT,
  premiacao_id UUID REFERENCES public.edu_premiacoes(id) ON DELETE SET NULL,
  requisito_id UUID REFERENCES public.edu_premiacoes_requisitos(id) ON DELETE SET NULL,
  indicador_id UUID REFERENCES public.edu_premiacoes_indicadores(id) ON DELETE SET NULL,
  escola_ou_setor TEXT,
  responsavel_nome TEXT,
  data_inicio DATE,
  prazo_final DATE,
  prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('critica', 'alta', 'media', 'baixa')),
  situacao TEXT NOT NULL DEFAULT 'nao_iniciada' CHECK (situacao IN (
    'nao_iniciada',
    'em_andamento',
    'aguardando_documentacao',
    'aguardando_validacao',
    'concluida',
    'atrasada',
    'nao_aplicavel'
  )),
  percentual_conclusao INTEGER NOT NULL DEFAULT 0 CHECK (percentual_conclusao BETWEEN 0 AND 100),
  recorrente BOOLEAN NOT NULL DEFAULT false,
  periodicidade_recorrencia TEXT,
  observacoes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 9. Repositório de Documentação Comprobatória
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_documentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'comprovante_execucao',
  premiacao_id UUID REFERENCES public.edu_premiacoes(id) ON DELETE SET NULL,
  requisito_id UUID REFERENCES public.edu_premiacoes_requisitos(id) ON DELETE SET NULL,
  tarefa_id UUID REFERENCES public.edu_premiacoes_tarefas(id) ON DELETE SET NULL,
  data_emissao DATE,
  data_validade DATE,
  responsavel_envio TEXT,
  arquivo_url TEXT,
  arquivo_nome TEXT,
  situacao_validacao TEXT NOT NULL DEFAULT 'pendente' CHECK (situacao_validacao IN ('pendente', 'validado', 'rejeitado')),
  validado_por TEXT,
  validado_em TIMESTAMPTZ,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 10. Acompanhamento de Resultados por Escola (integrado com edu_schools)
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_escolas_resultados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  school_id UUID REFERENCES public.edu_schools(id) ON DELETE SET NULL,
  school_name TEXT NOT NULL,
  diretor_nome TEXT,
  ano INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
  etapa TEXT NOT NULL DEFAULT 'Geral',
  turma TEXT NOT NULL DEFAULT 'Todas',
  qtd_estudantes INTEGER,
  alfabetizacao_pct NUMERIC,
  portugues_nota NUMERIC,
  matematica_nota NUMERIC,
  ideb NUMERIC,
  frequencia_pct NUMERIC,
  aprovacao_pct NUMERIC,
  reprovacao_pct NUMERIC,
  abandono_pct NUMERIC,
  participacao_avaliacoes_pct NUMERIC,
  metas_alcancadas INTEGER NOT NULL DEFAULT 0,
  metas_pendentes INTEGER NOT NULL DEFAULT 0,
  premiacoes_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_escolas_res_unique UNIQUE (institution_id, school_name, ano, etapa, turma)
);

-- 11. Calendário de Prazos
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_prazos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  titulo TEXT NOT NULL,
  tipo_evento TEXT NOT NULL DEFAULT 'entrega_documentos' CHECK (tipo_evento IN (
    'abertura_inscricoes',
    'encerramento_inscricoes',
    'prazo_avaliacao',
    'aplicacao_prova',
    'entrega_documentos',
    'atualizacao_dados',
    'reuniao_acompanhamento',
    'divulgacao_resultados',
    'cerimonia_premiacao'
  )),
  premiacao_id UUID REFERENCES public.edu_premiacoes(id) ON DELETE SET NULL,
  edicao_id UUID REFERENCES public.edu_premiacoes_edicoes(id) ON DELETE SET NULL,
  data_evento DATE NOT NULL,
  data_fim DATE,
  responsavel_nome TEXT,
  alertas_dias INTEGER[] NOT NULL DEFAULT '{30,15,7,1}'::INTEGER[],
  concluido BOOLEAN NOT NULL DEFAULT false,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 12. Histórico de Conquistas
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_conquistas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  premiacao_id UUID REFERENCES public.edu_premiacoes(id) ON DELETE SET NULL,
  premiacao_nome TEXT NOT NULL,
  edicao_nome TEXT,
  ano INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
  categoria_conquistada TEXT,
  pontuacao_obtida NUMERIC,
  orgao_concedente TEXT,
  data_conquista DATE,
  certificado_url TEXT,
  observacoes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 13. Histórico de Alterações (Auditoria do Módulo)
CREATE TABLE IF NOT EXISTS public.edu_premiacoes_historico_alteracoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  entidade TEXT NOT NULL,
  entidade_id TEXT,
  acao TEXT NOT NULL,
  descricao TEXT NOT NULL,
  usuario_nome TEXT,
  dados_anteriores JSONB,
  dados_novos JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ============================================================================
-- ÍNDICES DE PERFORMANCE (Multi-tenant + FKs)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_edu_prem_inst ON public.edu_premiacoes(institution_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_edicoes_prem ON public.edu_premiacoes_edicoes(institution_id, premiacao_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_cats_edicao ON public.edu_premiacoes_categorias(institution_id, edicao_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_reqs_prem ON public.edu_premiacoes_requisitos(institution_id, premiacao_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_ind_inst ON public.edu_premiacoes_indicadores(institution_id, area);
CREATE INDEX IF NOT EXISTS idx_edu_prem_ind_vinc_prem ON public.edu_premiacoes_indicadores_vinculos(institution_id, premiacao_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_ind_hist_ind ON public.edu_premiacoes_indicadores_historico(institution_id, indicador_id, data_referencia DESC);
CREATE INDEX IF NOT EXISTS idx_edu_prem_tarefas_inst ON public.edu_premiacoes_tarefas(institution_id, situacao, prazo_final);
CREATE INDEX IF NOT EXISTS idx_edu_prem_docs_inst ON public.edu_premiacoes_documentos(institution_id, premiacao_id, requisito_id);
CREATE INDEX IF NOT EXISTS idx_edu_prem_escolas_inst ON public.edu_premiacoes_escolas_resultados(institution_id, ano);
CREATE INDEX IF NOT EXISTS idx_edu_prem_prazos_inst ON public.edu_premiacoes_prazos(institution_id, data_evento);
CREATE INDEX IF NOT EXISTS idx_edu_prem_conquistas_inst ON public.edu_premiacoes_conquistas(institution_id, ano DESC);
CREATE INDEX IF NOT EXISTS idx_edu_prem_audit_inst ON public.edu_premiacoes_historico_alteracoes(institution_id, created_at DESC);

-- ============================================================================
-- SEGURANÇA & RLS ESTRITO POR TENANT (institution_id)
-- ============================================================================
DO $$
DECLARE
  v_tables TEXT[] := ARRAY[
    'edu_premiacoes',
    'edu_premiacoes_edicoes',
    'edu_premiacoes_categorias',
    'edu_premiacoes_requisitos',
    'edu_premiacoes_indicadores',
    'edu_premiacoes_indicadores_vinculos',
    'edu_premiacoes_indicadores_historico',
    'edu_premiacoes_tarefas',
    'edu_premiacoes_documentos',
    'edu_premiacoes_escolas_resultados',
    'edu_premiacoes_prazos',
    'edu_premiacoes_conquistas',
    'edu_premiacoes_historico_alteracoes'
  ];
  t TEXT;
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY v_tables LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
      'USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id())) ' ||
      'WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))',
      t || '_tenant_strict',
      t
    );
  END LOOP;
END $$;

-- RLS explícito (redundante com o bloco dinâmico acima; deixa o estado auditável estaticamente)
ALTER TABLE public.edu_premiacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_edicoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_requisitos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_indicadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_indicadores_vinculos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_indicadores_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_tarefas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_escolas_resultados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_prazos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_conquistas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_premiacoes_historico_alteracoes ENABLE ROW LEVEL SECURITY;
