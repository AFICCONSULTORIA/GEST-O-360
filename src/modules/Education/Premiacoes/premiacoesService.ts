import { supabase } from '../../../lib/supabase';
import {
  NotaEducacaoMunicipio,
  Premiacao,
  PremiacaoAuditLog,
  PremiacaoCategoria,
  PremiacaoConquista,
  PremiacaoDocumento,
  PremiacaoEdicao,
  PremiacaoEscolaResultado,
  PremiacaoIndicador,
  PremiacaoIndicadorHistorico,
  PremiacaoIndicadorVinculo,
  PremiacaoPrazo,
  PremiacaoProgressSummary,
  PremiacaoRequisito,
  PremiacaoTarefa,
  PremiacoesBundle,
  RealEducationStats,
  RequisitoStatus
} from './types';
import { INITIAL_INDICADORES_CATALOG, INITIAL_PREMIACOES_CATALOG, SeedPremiacao } from './seedCatalog';
import { CONDICIONALIDADES_CATALOG } from './seedCondicionalidades';

const FULL_CATALOG: SeedPremiacao[] = [...INITIAL_PREMIACOES_CATALOG, ...CONDICIONALIDADES_CATALOG];

/** Extrai uma mensagem legível de um erro desconhecido (Error ou PostgrestError). */
export function premiacoesErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
  return 'Erro inesperado';
}

/**
 * Calcula automaticamente o percentual de preparação (simples e ponderado)
 * de uma premiação, desconsiderando requisitos marcados como 'nao_aplicavel'.
 * IMPORTANTE: Separa preparação interna de pontuação oficial do órgão.
 */
export function calculatePremiacaoProgress(
  premiacaoId: string,
  requisitos: PremiacaoRequisito[],
  documentos: PremiacaoDocumento[]
): PremiacaoProgressSummary {
  const reqs = requisitos.filter(r => r.premiacao_id === premiacaoId);
  const naoAplicaveis = reqs.filter(r => r.status === 'nao_aplicavel');
  const aplicaveis = reqs.filter(r => r.status !== 'nao_aplicavel');
  const concluidos = aplicaveis.filter(r => r.status === 'concluido');

  const percentualPreparacao =
    aplicaveis.length > 0 ? Math.round((concluidos.length / aplicaveis.length) * 100) : 0;

  const totalPeso = aplicaveis.reduce((acc, r) => acc + (Number(r.peso) || 1), 0);
  const pesoConcluido = concluidos.reduce((acc, r) => acc + (Number(r.peso) || 1), 0);
  const percentualPonderado =
    totalPeso > 0 ? Math.round((pesoConcluido / totalPeso) * 100) : percentualPreparacao;

  const documentosFaltantes = aplicaveis.filter(r => {
    if (!r.exige_documento) return false;
    const hasDoc = documentos.some(
      d => d.requisito_id === r.id && d.situacao_validacao !== 'rejeitado'
    );
    return !hasDoc;
  }).length;

  return {
    totalRequisitos: reqs.length,
    requisitosAplicaveis: aplicaveis.length,
    requisitosConcluidos: concluidos.length,
    requisitosPendentes: aplicaveis.length - concluidos.length,
    requisitosNaoAplicaveis: naoAplicaveis.length,
    percentualPreparacao,
    percentualPonderado,
    documentosFaltantes
  };
}

export async function logPremiacoesAudit(
  institutionId: string,
  entidade: string,
  acao: string,
  descricao: string,
  usuarioNome?: string,
  entidadeId?: string,
  dadosAnteriores?: Record<string, unknown> | null,
  dadosNovos?: Record<string, unknown> | null
): Promise<void> {
  try {
    await supabase.from('edu_premiacoes_historico_alteracoes').insert({
      institution_id: institutionId,
      entidade,
      entidade_id: entidadeId || null,
      acao,
      descricao,
      usuario_nome: usuarioNome || 'Secretaria de Educação',
      dados_anteriores: dadosAnteriores || null,
      dados_novos: dadosNovos || null
    });
  } catch (err) {
    console.warn('[Premiacoes] Falha ao gravar auditoria:', err);
  }
}

async function fetchRealEducationStats(institutionId: string): Promise<RealEducationStats> {
  try {
    const [schoolsRes, studentsRes, buscaRes, trainingsRes, profRes] = await Promise.all([
      supabase
        .from('edu_schools')
        .select('id, name, principal_name, address')
        .eq('institution_id', institutionId)
        .order('name', { ascending: true }),
      supabase
        .from('education_students')
        .select('id, school_name')
        .eq('institution_id', institutionId),
      supabase
        .from('education_busca_ativa_cases')
        .select('id, status')
        .eq('institution_id', institutionId),
      supabase
        .from('education_teacher_trainings')
        .select('id, completed')
        .eq('institution_id', institutionId),
      supabase
        .from('education_proficiencies')
        .select('id')
        .eq('institution_id', institutionId)
    ]);

    const students = studentsRes.data || [];
    const countBySchool = new Map<string, number>();
    students.forEach(s => {
      const key = (s.school_name || '').trim().toLowerCase();
      if (key) countBySchool.set(key, (countBySchool.get(key) || 0) + 1);
    });

    const schools = (schoolsRes.data || []).map(sc => ({
      id: sc.id,
      name: sc.name,
      principal_name: sc.principal_name,
      address: sc.address,
      studentsCount: countBySchool.get(sc.name.trim().toLowerCase()) || 0
    }));

    return {
      schools,
      totalStudents: students.length,
      buscaAtivaActiveCount: (buscaRes.data || []).filter(b => b.status !== 'resolvido' && b.status !== 'encerrado').length,
      trainingsCompletedCount: (trainingsRes.data || []).filter(t => t.completed).length,
      proficiencyCount: (profRes.data || []).length
    };
  } catch (err) {
    console.warn('[Premiacoes] Erro ao carregar dados integrados da Educação:', err);
    return {
      schools: [],
      totalStudents: 0,
      buscaAtivaActiveCount: 0,
      trainingsCompletedCount: 0,
      proficiencyCount: 0
    };
  }
}

export async function fetchPremiacoesBundle(institutionId: string): Promise<PremiacoesBundle> {
  const [
    premRes,
    edRes,
    catRes,
    reqRes,
    indRes,
    vincRes,
    histRes,
    tarRes,
    docRes,
    escRes,
    prazRes,
    conqRes,
    auditRes,
    notasRes,
    realStats
  ] = await Promise.all([
    supabase.from('edu_premiacoes').select('*').eq('institution_id', institutionId).order('rumo_ao_ouro', { ascending: false }).order('nome', { ascending: true }),
    supabase.from('edu_premiacoes_edicoes').select('*').eq('institution_id', institutionId).order('ano_inicio', { ascending: false }),
    supabase.from('edu_premiacoes_categorias').select('*').eq('institution_id', institutionId).order('ordem', { ascending: true }),
    supabase.from('edu_premiacoes_requisitos').select('*').eq('institution_id', institutionId).order('codigo', { ascending: true }).order('created_at', { ascending: true }),
    supabase.from('edu_premiacoes_indicadores').select('*').eq('institution_id', institutionId).order('area', { ascending: true }).order('nome', { ascending: true }),
    supabase.from('edu_premiacoes_indicadores_vinculos').select('*').eq('institution_id', institutionId),
    supabase.from('edu_premiacoes_indicadores_historico').select('*').eq('institution_id', institutionId).order('data_referencia', { ascending: true }).limit(500),
    supabase.from('edu_premiacoes_tarefas').select('*').eq('institution_id', institutionId).order('prazo_final', { ascending: true }),
    supabase.from('edu_premiacoes_documentos').select('*').eq('institution_id', institutionId).order('created_at', { ascending: false }),
    supabase.from('edu_premiacoes_escolas_resultados').select('*').eq('institution_id', institutionId).order('ano', { ascending: false }).order('school_name', { ascending: true }),
    supabase.from('edu_premiacoes_prazos').select('*').eq('institution_id', institutionId).order('data_evento', { ascending: true }),
    supabase.from('edu_premiacoes_conquistas').select('*').eq('institution_id', institutionId).order('ano', { ascending: false }),
    supabase.from('edu_premiacoes_historico_alteracoes').select('*').eq('institution_id', institutionId).order('created_at', { ascending: false }).limit(150),
    supabase.from('edu_premiacoes_notas_municipio').select('*').eq('institution_id', institutionId).order('ano', { ascending: false }),
    fetchRealEducationStats(institutionId)
  ]);

  return {
    premiacoes: (premRes.data || []) as Premiacao[],
    edicoes: (edRes.data || []) as PremiacaoEdicao[],
    categorias: (catRes.data || []) as PremiacaoCategoria[],
    requisitos: (reqRes.data || []) as PremiacaoRequisito[],
    indicadores: (indRes.data || []) as PremiacaoIndicador[],
    vinculos: (vincRes.data || []) as PremiacaoIndicadorVinculo[],
    historicoIndicadores: (histRes.data || []) as PremiacaoIndicadorHistorico[],
    tarefas: (tarRes.data || []) as PremiacaoTarefa[],
    documentos: (docRes.data || []) as PremiacaoDocumento[],
    escolasResultados: (escRes.data || []) as PremiacaoEscolaResultado[],
    prazos: (prazRes.data || []) as PremiacaoPrazo[],
    conquistas: (conqRes.data || []) as PremiacaoConquista[],
    auditLogs: (auditRes.data || []) as PremiacaoAuditLog[],
    notasMunicipio: (notasRes.data || []) as NotaEducacaoMunicipio[],
    realStats
  };
}

/**
 * Inicializa o catálogo oficial de premiações, edições, categorias,
 * requisitos e indicadores (idempotente — evita duplicações por código).
 */
export async function seedOfficialPremiacoesCatalog(
  institutionId: string,
  userName: string
): Promise<{ createdAwards: number; createdIndicators: number; createdSteps: number }> {
  const [{ data: existingPrem }, { data: existingReqs }] = await Promise.all([
    supabase.from('edu_premiacoes').select('id, codigo').eq('institution_id', institutionId),
    supabase.from('edu_premiacoes_requisitos').select('premiacao_id, codigo').eq('institution_id', institutionId)
  ]);

  const codeToPremId = new Map<string, string>();
  (existingPrem || []).forEach(p => codeToPremId.set(p.codigo, p.id));
  const existingReqKeys = new Set((existingReqs || []).map(r => `${r.premiacao_id}::${r.codigo}`));

  let createdAwards = 0;
  let createdSteps = 0;

  for (const item of FULL_CATALOG) {
    const existingId = codeToPremId.get(item.codigo);
    if (existingId) {
      // Sincroniza passos novos do guia em premiações já carregadas (sem alterar os existentes)
      const missing = item.requisitos.filter(req => !existingReqKeys.has(`${existingId}::${req.codigo}`));
      if (missing.length > 0) {
        const { error } = await supabase.from('edu_premiacoes_requisitos').insert(
          missing.map(req => ({
            institution_id: institutionId,
            premiacao_id: existingId,
            codigo: req.codigo,
            titulo: req.titulo,
            eixo: req.eixo,
            peso: req.peso ?? 1,
            obrigatorio: true,
            exige_documento: req.exige_documento ?? true,
            status: 'pendente'
          }))
        );
        if (error) {
          console.error('[Premiacoes] Erro ao sincronizar passos:', item.codigo, error);
        } else {
          createdSteps += missing.length;
        }
      }
      continue;
    }

    const { data: prem, error: premErr } = await supabase
      .from('edu_premiacoes')
      .insert({
        institution_id: institutionId,
        codigo: item.codigo,
        nome: item.nome,
        sigla: item.sigla,
        descricao: item.descricao,
        esfera: item.esfera,
        classificacao: item.classificacao,
        prioridade: item.prioridade,
        rumo_ao_ouro: item.rumo_ao_ouro,
        orgao_responsavel: item.orgao_responsavel,
        link_regulamento: item.link_regulamento,
        status: 'em_andamento',
        created_by: userName
      })
      .select()
      .single();

    if (premErr || !prem) {
      console.error('[Premiacoes] Erro ao criar premiação do catálogo:', item.codigo, premErr);
      continue;
    }

    createdAwards++;
    codeToPremId.set(item.codigo, prem.id);

    const { data: edicao } = await supabase
      .from('edu_premiacoes_edicoes')
      .insert({
        institution_id: institutionId,
        premiacao_id: prem.id,
        nome_edicao: item.edicao.nome_edicao,
        ano_inicio: item.edicao.ano_inicio,
        ano_fim: item.edicao.ano_fim || null,
        pontuacao_maxima: item.edicao.pontuacao_maxima ?? null,
        meta_numerica: item.edicao.meta_numerica ?? null,
        meta_unidade: item.edicao.meta_unidade || null,
        meta_descricao: item.edicao.meta_descricao,
        link_regulamento: item.link_regulamento,
        ativa: true
      })
      .select()
      .single();

    if (edicao && item.categorias && item.categorias.length > 0) {
      await supabase.from('edu_premiacoes_categorias').insert(
        item.categorias.map(cat => ({
          institution_id: institutionId,
          edicao_id: edicao.id,
          nome: cat.nome,
          pontuacao_minima: cat.pontuacao_minima ?? null,
          pontuacao_maxima: cat.pontuacao_maxima ?? null,
          cor: cat.cor,
          ordem: cat.ordem,
          meta_alvo: Boolean(cat.meta_alvo)
        }))
      );
    }

    if (item.requisitos.length > 0) {
      createdSteps += item.requisitos.length;
      await supabase.from('edu_premiacoes_requisitos').insert(
        item.requisitos.map(req => ({
          institution_id: institutionId,
          premiacao_id: prem.id,
          edicao_id: edicao?.id || null,
          codigo: req.codigo,
          titulo: req.titulo,
          eixo: req.eixo,
          peso: req.peso ?? 1,
          obrigatorio: true,
          exige_documento: req.exige_documento ?? true,
          status: 'pendente'
        }))
      );
    }
  }

  // Indicadores oficiais
  const { data: existingInd } = await supabase
    .from('edu_premiacoes_indicadores')
    .select('id, codigo')
    .eq('institution_id', institutionId);

  const existingIndCodes = new Set((existingInd || []).map(i => i.codigo));
  let createdIndicators = 0;

  for (const ind of INITIAL_INDICADORES_CATALOG) {
    if (existingIndCodes.has(ind.codigo)) continue;

    const { data: createdInd, error: indErr } = await supabase
      .from('edu_premiacoes_indicadores')
      .insert({
        institution_id: institutionId,
        codigo: ind.codigo,
        nome: ind.nome,
        descricao: ind.descricao,
        area: ind.area,
        tipo_valor: ind.tipo_valor,
        unidade: ind.unidade,
        fonte_dados: ind.fonte_dados,
        periodicidade: ind.periodicidade
      })
      .select()
      .single();

    if (indErr || !createdInd) continue;
    createdIndicators++;

    const vinculosRows = ind.premiacoes_codigos
      .map(code => codeToPremId.get(code))
      .filter((pid): pid is string => Boolean(pid))
      .map(premiacao_id => ({
        institution_id: institutionId,
        indicador_id: createdInd.id,
        premiacao_id
      }));

    if (vinculosRows.length > 0) {
      await supabase.from('edu_premiacoes_indicadores_vinculos').insert(vinculosRows);
    }
  }

  await logPremiacoesAudit(
    institutionId,
    'catalogo',
    'CARGA_INICIAL',
    `Catálogo oficial sincronizado: ${createdAwards} premiação(ões)/programa(s), ${createdSteps} passo(s) e ${createdIndicators} indicador(es).`,
    userName
  );

  return { createdAwards, createdIndicators, createdSteps };
}

/** Atualiza a situação de um passo do guia (requisito). */
export async function updateRequisitoStatus(
  institutionId: string,
  requisitoId: string,
  status: RequisitoStatus,
  userName: string,
  justificativa?: string | null
): Promise<void> {
  const now = new Date().toISOString();
  const finalizado = status === 'concluido' || status === 'nao_aplicavel';
  const { error } = await supabase
    .from('edu_premiacoes_requisitos')
    .update({
      status,
      justificativa_nao_aplicavel: status === 'nao_aplicavel' ? justificativa || null : null,
      validado_por: finalizado ? userName : null,
      validado_em: finalizado ? now : null,
      updated_at: now
    })
    .eq('id', requisitoId)
    .eq('institution_id', institutionId);
  if (error) throw error;
}

/** Atualiza responsável e prazo de um passo do guia. */
export async function updateRequisitoPlanejamento(
  institutionId: string,
  requisitoId: string,
  fields: { responsavel_nome?: string | null; prazo?: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('edu_premiacoes_requisitos')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', requisitoId)
    .eq('institution_id', institutionId);
  if (error) throw error;
}

/**
 * Anexa um ou mais arquivos a um passo do guia (vão para a Pasta de Evidências).
 * Se o passo estava pendente, avança automaticamente para "em andamento".
 */
export async function attachFilesToRequisito(params: {
  institutionId: string;
  premiacaoId: string;
  requisito: PremiacaoRequisito;
  files: File[];
  userName: string;
  descricaoEvidencia?: string;
}): Promise<number> {
  const { institutionId, premiacaoId, requisito, files, userName, descricaoEvidencia } = params;
  let saved = 0;
  for (const file of files) {
    const up = await uploadPremiacaoDocumentFile(institutionId, file);
    const descricao = descricaoEvidencia?.trim();
    const { error } = await supabase.from('edu_premiacoes_documentos').insert({
      institution_id: institutionId,
      nome: descricao ? (files.length > 1 ? `${descricao} — ${file.name}` : descricao) : file.name,
      tipo: 'comprovante_execucao',
      premiacao_id: premiacaoId,
      requisito_id: requisito.id,
      data_emissao: new Date().toISOString().slice(0, 10),
      responsavel_envio: userName,
      arquivo_url: up.url,
      arquivo_nome: up.fileName,
      situacao_validacao: 'pendente'
    });
    if (error) throw error;
    saved++;
  }

  if (saved > 0 && requisito.status === 'pendente') {
    await updateRequisitoStatus(institutionId, requisito.id, 'em_andamento', userName);
  }

  await logPremiacoesAudit(
    institutionId,
    'documento',
    'ANEXAR_GUIA',
    `${saved} arquivo(s) anexado(s) ao passo "${requisito.titulo}".`,
    userName,
    requisito.id
  );
  return saved;
}

export async function deletePremiacaoDocumento(institutionId: string, documentoId: string): Promise<void> {
  const { error } = await supabase
    .from('edu_premiacoes_documentos')
    .delete()
    .eq('id', documentoId)
    .eq('institution_id', institutionId);
  if (error) throw error;
}

export async function uploadPremiacaoDocumentFile(
  institutionId: string,
  file: File
): Promise<{ url: string; fileName: string }> {
  const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${institutionId}/edu-premiacoes/${Date.now()}_${sanitized}`;
  const { error } = await supabase.storage
    .from('document_attachments')
    .upload(path, file, { upsert: false });

  if (error) {
    throw new Error(`Falha no upload do arquivo: ${error.message}`);
  }

  const { data } = supabase.storage.from('document_attachments').getPublicUrl(path);
  return { url: data.publicUrl, fileName: file.name };
}
