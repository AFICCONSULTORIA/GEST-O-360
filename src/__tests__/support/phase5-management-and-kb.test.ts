import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';
import {
  SupportArticle,
  computeSupportDeskMetrics,
  suggestSupportArticles
} from '../../lib/api/supportKnowledge';
import { SupportCaseWithAssignment } from '../../lib/api/supportDesk';

const makeCase = (
  overrides: Partial<SupportCaseWithAssignment> = {}
): SupportCaseWithAssignment => ({
  id: 'c1',
  protocol: 'SUP-2026-000100',
  institution_id: 'inst_1',
  institution_name: 'Prefeitura Teste',
  requester_user_id: 'u1',
  requester_admin_id: null,
  requester_name: 'João',
  requester_email: 'joao@pref.gov.br',
  subject: 'Dúvida',
  description: 'Detalhes',
  category: 'duvida',
  priority: 'media',
  status: 'aberto',
  module: 'education',
  route_url: '/educacao',
  app_version: '0.0.18.87',
  browser_info: 'Chrome',
  last_error: null,
  attachment_path: null,
  sla_first_response_due_at: '2026-12-01T15:30:00.000Z',
  sla_resolution_due_at: '2026-12-02T15:00:00.000Z',
  first_response_at: null,
  resolved_at: null,
  rating: null,
  rating_comment: null,
  assigned_agent_id: null,
  assigned_agent_name: null,
  created_at: '2026-12-01T15:00:00.000Z',
  updated_at: '2026-12-01T15:00:00.000Z',
  ...overrides
});

describe('Fase 5 — Indicadores gerenciais e autoatendimento', () => {
  it('calcula métricas de fila, SLA em risco, 1ª resposta média e satisfação', () => {
    const now = new Date('2026-12-01T15:10:00.000Z');
    const metrics = computeSupportDeskMetrics(
      [
        makeCase({ id: '1', status: 'aberto', assigned_agent_id: null }),
        makeCase({
          id: '2',
          status: 'resolvido',
          assigned_agent_id: 'ag1',
          created_at: '2026-12-01T14:00:00.000Z',
          first_response_at: '2026-12-01T14:20:00.000Z',
          rating: 5
        }),
        makeCase({
          id: '3',
          status: 'fechado',
          assigned_agent_id: 'ag1',
          created_at: '2026-12-01T13:00:00.000Z',
          first_response_at: '2026-12-01T13:40:00.000Z',
          rating: 4
        })
      ],
      now
    );

    expect(metrics.total).toBe(3);
    expect(metrics.openCount).toBe(1);
    expect(metrics.unassignedCount).toBe(1);
    expect(metrics.slaAtRiskCount).toBe(1);
    expect(metrics.resolvedCount).toBe(2);
    expect(metrics.avgFirstResponseMinutes).toBe(30);
    expect(metrics.avgRating).toBe(4.5);
    expect(metrics.ratedCount).toBe(2);
  });

  it('sugere artigos publicados relevantes conforme assunto e módulo', () => {
    const articles: SupportArticle[] = [
      {
        id: 'a1',
        slug: 'boletim-urna',
        title: 'Como imprimir o Boletim Oficial da Urna',
        module_key: 'education',
        summary: 'Impressão A4 da eleição escolar',
        content: 'Passo a passo',
        tags: ['boletim', 'urna'],
        is_published: true,
        created_at: '',
        updated_at: ''
      },
      {
        id: 'a2',
        slug: 'rascunho',
        title: 'Boletim rascunho não publicado',
        module_key: 'education',
        summary: 'Interno',
        content: 'Rascunho',
        tags: ['boletim'],
        is_published: false,
        created_at: '',
        updated_at: ''
      }
    ];

    const matches = suggestSupportArticles(articles, 'erro imprimir boletim urna', 'education');
    expect(matches.map((a) => a.id)).toEqual(['a1']);
  });
});

describe('Fase 5 — Migração SQL (support_articles e support_macros)', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201070000_phase5_support_articles_and_macros.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlNoComments = sql.replace(/--.*$/gm, '');

  it('cria tabelas com RLS estrito sem acesso anônimo e macros restritas à equipe', () => {
    expect(/CREATE TABLE IF NOT EXISTS public\.support_articles/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE TABLE IF NOT EXISTS public\.support_macros/i.test(sqlNoComments)).toBe(true);
    expect(/REVOKE ALL ON TABLE public\.support_articles FROM PUBLIC, anon/i.test(sqlNoComments)).toBe(true);
    expect(/REVOKE ALL ON TABLE public\.support_macros FROM PUBLIC, anon/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE POLICY support_macros_select[^;]*is_active_support_agent/i.test(sqlNoComments)).toBe(true);
  });
});
