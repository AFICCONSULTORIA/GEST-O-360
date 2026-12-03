# Plano de Execução — Segurança, Suporte e Portais do Aluno e dos Pais

**Projeto:** Gestão 360 (`gestao-360`), SaaS GovTech multi-tenant
**Data da análise:** 01/12/2026
**Objetivo:** fechar falhas de segurança em produção, colocar o Suporte em operação real e preparar o Portal dos Pais e o Portal do Aluno para uso oficial na rede municipal.

---

## 0. Instruções para o agente executor (leia antes de tudo)

Você vai implementar este plano no repositório. Siga estas regras sem exceção:

1. **Responda e comente em português (PT-BR).**
2. **Uma etapa por vez, na ordem abaixo.** Não comece a etapa seguinte sem o "Pronto quando" da atual atendido.
3. **Nada é aplicado direto em produção.** Toda mudança de banco vira um arquivo novo em `supabase/migrations/` com timestamp (`AAAAMMDDHHMMSS_descricao.sql`), idempotente (`DROP POLICY IF EXISTS`, `CREATE OR REPLACE`, `IF NOT EXISTS`). O dono do projeto revisa e aplica.
4. **Antes de qualquer migração que mexa em votação ou arquivos, gere um script de backup** (ex.: `CREATE TABLE backup_edu_voting_votes_20261202 AS SELECT * FROM edu_voting_votes;`) e peça confirmação.
5. **Catracas de qualidade** (`src/__tests__/quality/code-health.test.ts`). Não quebre:
   - sem `any` explícito, `@ts-ignore` ou `@ts-nocheck`;
   - sem `catch` vazio nem `.catch(() => {})`;
   - arquivo novo com no máximo **800 linhas**; arquivo existente com mais de **1.500 linhas** só pode diminuir (extraia subcomponentes/helpers). Atenção: `src/lib/api/education.ts` tem 3.698 linhas, então **toda lógica nova vai em arquivos novos**;
   - sem `console.log` em produção (use `src/lib/logger.ts`);
   - nunca edite `src/__tests__/baselines/*.json` nem enfraqueça asserções.
6. **Segurança:**
   - nunca use `service_role` em `src/` nem exponha segredos em `VITE_*`;
   - endpoints em `api/` nunca devolvem `error.message` ou stack ao cliente;
   - `dangerouslySetInnerHTML` só com DOMPurify;
   - políticas RLS novas isolam por `institution_id`, consideram `is_super_admin()` quando fizer sentido e usam `(SELECT auth.uid())` / `(SELECT public.funcao())` (padrão InitPlan);
   - **nunca deixe uma política `USING (true)` ou `WITH CHECK` nulo em `ALL`.** Em `FOR ALL` sem `WITH CHECK`, o Postgres reaproveita o `USING` — se ele for `true`, a escrita fica livre.
7. **Validação obrigatória após cada etapa:**
   ```bash
   npx tsc --noEmit
   npm test
   npx vite build
   ```
   No Windows, rode a partir do caminho com a letra do drive **maiúscula** (`C:\...`). Com `c:` minúsculo o Vitest falha em todos os arquivos com `Cannot read properties of undefined (reading 'config')`. Isso é ambiente, não código.
8. **Dados reais e LGPD:** a base tem dados de crianças (CPF, data de nascimento, nome da mãe, NIS). Nunca crie dado fictício que possa ser exibido a pais ou alunos como se fosse real. Quando não houver dado, mostre um estado vazio claro ("Ainda não há lançamentos").
9. Ao terminar cada etapa, entregue: arquivos alterados, migrações criadas, resultado dos 3 comandos e o que ficou pendente.

---

## 1. Estado atual (diagnóstico)

### 1.1 Saúde do código
| Item | Situação |
|---|---|
| `npx tsc --noEmit` | ✅ passa |
| `npm test` | ✅ 198 passaram, 60 pulados (os pulados são os testes de RLS ao vivo em `src/__tests__/security/rls-integration.test.ts`, que só rodam com variáveis de staging) |
| `npx vite build` | ✅ passa |
| Histórico de migrações no Supabase | ⚠️ vazio — as tabelas existem, mas não há registro do que foi aplicado |
| Alterações não commitadas | `package.json`, `src/config/version.json`, `ChatAssistantModal.tsx` (botão humano abre o modal unificado "Preciso de ajuda"), `SupportHelpLauncher.tsx`, `Templates/index.tsx` (proteção contra estouro do localStorage) |

### 1.2 Banco de produção (resumo relevante)
- Uma instituição: `inst_1`.
- `education_students`: **401 alunos**, todos com CPF válido, data de nascimento, turma e código de matrícula; nenhum CPF duplicado.
- `education_enrollments`: **7 matrículas, nenhuma ligada a um aluno real** (`student_id` não bate com `education_students.id`).
- `education_grades`: 0 · `education_announcements`: 0 · `education_attendance`: 5 · `education_proficiencies`: 11.
- `edu_students` (tabela legada usada pela gamificação): 0 linhas.
- `edu_courses`: 1 curso, com `institution_id` nulo (10 aulas, 3 questões).
- Suporte: tabelas `support_*` das fases 1 a 5 existem; 2 chamados, 0 atendentes cadastrados em `support_agents`.
- Votação: eleição encerrada, 199 votos, 100 eleitores.

---

## 2. Etapa 0 — Segurança urgente em produção

**Por quê primeiro:** são falhas exploráveis hoje, independentes do suporte e da educação.

### 2.1 Votação (`edu_voting_*`)
**Problema.** Políticas antigas e permissivas continuam ativas e anulam as restritivas (políticas permissivas se somam com OR):

| Tabela | Política a remover |
|---|---|
| `edu_voting_votes` | `"Acesso registro e gerenciamento votos"` (ALL, `public`, `USING true`) e `"Acesso público leitura votos apuração"` (SELECT, `USING true`) |
| `edu_voting_elections` | `"Acesso gerenciamento eleições"` (ALL) e `"Acesso público leitura eleições"` (SELECT) |
| `edu_voting_candidates` | `"Acesso gerenciamento candidatos"` (ALL) e `"Acesso público leitura candidatos"` (SELECT) |
| `edu_voting_schools` | `"Acesso gerenciamento escolas votação"` (ALL) e `"Acesso público leitura escolas votação"` (SELECT) |

**Efeito hoje:** um anônimo pode inserir voto ignorando a política de elegibilidade `edu_voting_votes_eligible_ballot_insert`, mesmo com a eleição encerrada; qualquer usuário autenticado, de qualquer prefeitura, pode alterar ou apagar votos, eleições e candidatos.

**Tarefas.**
1. Script de backup das 4 tabelas (rodar antes).
2. Migração removendo as 8 políticas acima. Manter as políticas `*_tenant_write`, `*_tenant_admin`, `*_anon_open_select`, `*_anon_active_select` e `edu_voting_votes_eligible_ballot_insert`.
3. Conferir se a política de inserção anônima exige eleição com status `open` e escola com votação aberta; se não exigir, acrescentar.
4. **Sigilo do voto:** hoje cada linha de voto guarda `voter_cpf_clean`, `voter_name` e o candidato juntos. Propor (sem aplicar ainda) a separação em duas tabelas: `edu_voting_turnout` (quem votou, para impedir duplicidade) e `edu_voting_votes` (em quem, sem identificação). Para a eleição já encerrada, preservar os dados como estão; aplicar o novo modelo só para eleições futuras. Conferir o impacto em `votingService.ts`, `VotingBulletinModal.tsx` e `VotingAuditBulletinModal.tsx`.
5. Teste: um arquivo em `src/__tests__/security/` que leia as migrações e falhe se alguma política de `edu_voting_*` tiver `USING (true)` em `ALL`, `INSERT`, `UPDATE` ou `DELETE`.

### 2.2 Storage (`storage.objects`)
**Problema.** Há políticas para o papel `public` (inclui anônimos) permitindo `DELETE`/`UPDATE`/`INSERT` livres em vários buckets:

| Bucket | Objetos | Problema |
|---|---|---|
| `certidoes` | 7.595 | `delete_certidoes` e `upload_certidoes` liberados a `public` |
| `fleet-fuel-receipts` | 514 | `"Receipts public all"` (ALL) e políticas de update/delete públicas |
| `document_attachments` | 105 | upload e exclusão públicos |
| `protocolos` | 34 | insert, update e delete públicos |
| `education-certificates` | 1 | insert, update e delete públicos |
| `creche_documents` | 2 | leitura pública de documentos de crianças |
| `leis` | 192 | políticas duplicadas (`Auth ...` e `Authenticated ...`) |

**Tarefas.**
1. Remover todas as políticas de escrita (INSERT/UPDATE/DELETE) para `public`/`anon`, exceto onde o fluxo público precisar de upload. Exceção conhecida: o canhoto de abastecimento (`fleet-fuel-receipts`, pastas `pumps/` e `odometers/`, só imagens) — manter apenas `"Public upload for fleet fuel receipts"`.
2. Escrita para autenticados restrita à própria instituição. Use o primeiro segmento do caminho como `institution_id` (`(storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())`) e ajuste os uploads no frontend para gravar com esse prefixo. Antes de mudar, **mapeie no código todos os pontos de upload** de cada bucket (`grep -rn "storage.from('" src api`).
3. `creche_documents`: tornar o bucket privado e servir por URL assinada.
4. Remover as políticas duplicadas de `leis`.
5. Documentar no PR quais buckets continuam com leitura pública e por quê (`leis`, `diario_oficial`, `certidoes` são documentos públicos por natureza).

### 2.3 Certificados emitidos
**Problema.** `education_issued_certificates_anon_valid_select` deixa um anônimo **listar** todos os certificados válidos, com `recipient_document` e `recipient_email`.

**Tarefa.** Remover a leitura anônima direta e criar uma RPC `verify_issued_certificate(p_validation_hash text)` (SECURITY DEFINER, `search_path` fixo, rate limit com `check_public_rpc_rate_limit`) que devolva só nome, tipo, data, status e documento **mascarado**. Atualizar a tela de validação por QR Code para usar a RPC.

**Pronto quando:** as migrações estão revisadas, os testes de segurança novos passam e um roteiro de verificação manual (consultas como `anon` e como usuário de outra instituição) está escrito no PR.

---

## 3. Etapa 1 — Suporte pronto para operar

**Contexto.** O suporte foi construído em 5 fases (commits `6898198` a `ce6cd3f`): chamados unificados (`support_cases`, `support_messages`), mesa de atendimento (`src/modules/SupportDesk/`), atendentes (`support_agents`), notas internas, sessão assistida (`support_sessions`, `support_can()`), ações auditadas (`api/support/special-action.ts`, `support_audit`), artigos e macros. **Ainda não há atendentes cadastrados — não cadastre ninguém antes desta etapa terminar.**

### 3.1 Commit do trabalho pendente
Revisar e commitar as 5 alterações não commitadas listadas em 1.1 (mensagem em PT-BR, convenção `feat(support): ...` / `fix(templates): ...`).

### 3.2 Correções

| # | Prioridade | Problema | Correção esperada |
|---|---|---|---|
| S1 | Crítica | O atendente consegue autorizar a própria sessão assistida. O trigger `trg_support_sessions_guard` só bloqueia a transição `pending → active`; o atendente pode fazer `pending → ended` e depois `ended → active`, ou alterar `level`, `allowed_modules`, `expires_at` e `duration_minutes` de uma sessão já ativa. A política `support_sessions_update` deixa o próprio agente atualizar. | No trigger: (a) permitir somente as transições `pending→active`, `pending→rejected`, `pending→ended`, `active→ended`, `active→expired`; (b) tornar imutáveis após o INSERT: `level`, `allowed_modules`, `duration_minutes`, `case_id`, `institution_id`, `agent_user_id`, `requested_for_user_id`; (c) `expires_at`, `authorized_by_user_id` e `authorized_at` só são definidos pelo próprio trigger. Teste em SQL ou Vitest cobrindo cada tentativa. |
| S2 | Crítica | `api/support/special-action.ts` confia só na sessão nível 4; não confere se o autor ainda é supervisor ativo em `support_agents` nem se a sessão pertence ao chamado informado. Combinado com S1, permite redefinir senha de servidores. | Revalidar no endpoint: agente `ativo`, papel `supervisor`, instituição permitida, sessão ligada ao `caseId`, `authorized_by_user_id` diferente do autor. Adicionar rate limit. |
| S3 | Crítica | O bucket `support_attachments` é privado, mas a política de leitura permite a **qualquer usuário autenticado** ler anexos de chamados de todas as prefeituras. | Caminho já começa com `institution_id` (ver `uploadSupportAttachment` em `src/lib/api/supportCases.ts`). Restringir SELECT/INSERT ao próprio `institution_id`, ao super admin e a atendentes com acesso à instituição (`support_agent_can_access_institution`). |
| S4 | Alta | `support_can()` / `support_can_table()` existem, mas **nenhuma política RLS as usa**. A sessão assistida hoje não libera nem restringe dados — é só registro. | **Decisão pendente (ver seção 7).** Padrão recomendado para o lançamento: manter a sessão como "orientação + ações especiais auditadas" e ajustar os textos da interface para não prometer acesso aos dados. A integração com RLS fica para depois do piloto. |
| S5 | Alta | `require_mfa` é salvo em `support_agents`, mas nunca exigido. | Em `is_active_support_agent()` (ou numa função nova usada pelas políticas de atendente), exigir `(auth.jwt() ->> 'aal') = 'aal2'` quando `require_mfa = true`. Na mesa de atendimento, se o agente não estiver em `aal2`, mostrar o fluxo de cadastro/validação de TOTP do Supabase Auth. |
| S6 | Alta | O solicitante pode atualizar o próprio chamado sem restrição de colunas (status, prioridade, prazos de SLA, `first_response_at`, `assigned_agent_*`). | Trigger `BEFORE UPDATE` em `support_cases`: se o autor não for atendente/super admin, permitir apenas `rating`, `rating_comment` e a transição para `fechado` a partir de `resolvido`. SLA calculado no banco, a partir da prioridade, no INSERT (hoje vem do navegador em `computeSupportSlaTargets`). |
| S7 | Alta | A fila da mesa (`src/modules/SupportDesk/index.tsx`) carrega uma vez; chamado novo só aparece ao recarregar. | Assinar Realtime de `support_cases` (INSERT/UPDATE) e atualizar a fila; aviso sonoro/visual opcional para chamado novo e SLA em risco. |
| S8 | Média | No reset de senha, `auth.admin.listUsers()` só lê a primeira página (padrão 50 usuários). O resultado do INSERT em `support_audit` não é verificado. | Localizar o usuário por id vindo de `admin_users` (ou paginar). Se a auditoria falhar, reverter/abortar e retornar erro genérico. |
| S9 | Média | Mensagens de erro do Supabase chegam cruas à interface (`error.message` em `supportCases.ts`, `supportDesk.ts`, `supportSessions.ts`). | Mensagem amigável para o usuário e detalhe via `logger`. |
| S10 | Média | O suporte dentro da Educação (`src/modules/Education/SupportTicketsManager.tsx`, `SupportArticlesManager.tsx`, `SupportCommunityManager.tsx`, `SupportTutorialsManager.tsx`) usa dados fictícios em `localStorage` (`MOCK_TICKETS` etc.). | Substituir por `support_cases` e `support_articles` reais, ou remover do menu do professor até haver integração. |
| S11 | Baixa | Fluxos antigos (`saas_support_tickets`, `saas_live_messages`, `support_tickets`, `requestHumanTicket` em `src/services/liveChatService.ts`, `AdminLiveSupportChat.tsx` com 1.184 linhas) convivem com o novo. | Confirmar que não há mais caminho de entrada para eles e marcar para remoção numa etapa futura. |

### 3.3 Testes
- Ampliar `src/__tests__/support/` com casos para S1, S2, S3 e S6.
- Configurar um projeto de staging e as variáveis do job `rls-live-staging` em `.github/workflows/ci.yml` para que os 60 testes de RLS ao vivo deixem de ser pulados.

**Pronto quando:** um ciclo completo funciona com pessoas reais — servidor abre chamado com anexo → atendente recebe em tempo real → conversa → solicita sessão → servidor autoriza → atendente registra resolução → servidor avalia — e as tentativas de burla de S1, S2, S3 e S6 são negadas pelo banco.

---

## 4. Etapa 2 — Base de dados da Educação

Os dois portais dependem destes dados. Sem esta etapa, eles mostram informação vazia ou inventada.

1. **Matricular os 401 alunos.** Criar `education_enrollments` do ano letivo 2026 para cada aluno de `education_students`, com `student_id` correto, escola, turma (`class_name`) e turno. Fazer via script/RPC revisável, não manualmente. Decidir o que fazer com as 7 matrículas órfãs (provavelmente dados de teste).
2. **Unificar o cadastro do aluno.** Hoje há duas tabelas: `education_students` (401, cadastro oficial) e `edu_students` (0, usada por `awardStudent`/`spendCoins`). Padronizar tudo em `education_students` e deixar `edu_students` sem uso.
3. **Conteúdo pedagógico por instituição.** `edu_courses` tem 1 curso com `institution_id` nulo. Atribuir a `inst_1` e garantir que cursos, módulos, aulas e questões sempre tenham instituição.
4. **Login do professor.** `src/modules/Education/services/staffService.ts` usa senha padrão `123` e cache em `localStorage`. Migrar professores e coordenadores para Supabase Auth (conta real vinculada a `education_teachers`/`edu_staff`), sem senha em tabela. O professor é quem lança frequência e conceitos que os pais vão ver.
5. **Remover dados de demonstração do caminho de produção:** `DEFAULT_DEMO_STUDENTS` (`src/lib/api/education.ts`), `mockTeachers` e o ID padrão `'2'` (`StudentPortal.tsx`, `StudentDashboard.tsx`, `StudentLessonPlayer.tsx`, `StudentQuizPlayer.tsx`, `StudentAssessments.tsx`), `MOCK_COURSES`/`MOCK_QUESTIONS` (`PublicPortal.tsx`). Se quiser manter um modo demo, isolar atrás de uma flag explícita que nunca é ativada em produção.

**Pronto quando:** um professor real entra com conta própria, lança frequência e conceito SAEB de um aluno real, e os dados aparecem no banco ligados à matrícula correta.

---

## 5. Etapa 3 — Portal dos Pais (Família & Escola)

**Arquivos principais:** `src/modules/Education/PublicFamilyPortal.tsx` (756 linhas), `src/modules/Education/components/FamilyPortalView.tsx` (1.155 linhas), funções de família em `src/lib/api/education.ts`. Rotas: `/familia`, `/educacao/familia`, subdomínio `familia.`/`pais.` (`src/App.tsx`).

### 5.1 Problemas encontrados
1. **Boletim inventado (crítico).** `getStudentReportCardData` (`education.ts`, linha ~2492), quando não encontra notas, preenche conceitos por matéria (`defaultQualitativeProgression`), pareceres descritivos e nomes de professores fictícios (`defaultDescriptiveBySubject`), média 8,5 e até escola padrão ("Escola Municipal Monteiro Lobato"). No portal dos pais o usuário é anônimo e a RLS bloqueia as tabelas, então **todo pai veria um boletim falso como se fosse real.**
2. **Comunicados inventados.** `getFamilyAnnouncements` devolve 4 avisos fictícios quando não há dados, incluindo um aviso de faltas e busca ativa.
3. **RPC segura existe, mas não é usada.** `get_family_student_portal_data` (SECURITY DEFINER, com rate limit) já devolve matrícula, notas, frequência, comunicados e confirmações, mas nenhuma tela a chama. Ela também não devolve `education_proficiencies` (conceitos SAEB e pareceres) e aceita só o ID do aluno, sem sessão.
4. **Acesso frágil.** O responsável entra com CPF e data de nascimento **da criança** (`get_family_student_by_cpf_birth`), sem vínculo com o responsável. O contexto fica salvo em `localStorage` (`gestao360_family_portal_student`) sem expiração.
5. **"Ciente" falsificável.** `acknowledge_family_announcement` e `get_family_announcement_acks` são anônimas, não validam sessão e usam `'inst_1'` como padrão quando a instituição vem vazia.

### 5.2 Implementação
1. **Modelo de acesso do responsável** (decisão pendente, ver seção 7). Padrão recomendado:
   - tabela `education_guardians` (responsável) e `education_guardian_students` (vínculo N:N, com parentesco);
   - a escola gera um **código de ativação** por aluno/responsável (uso único, com validade);
   - no primeiro acesso, o responsável informa o código e o CPF da criança, cria um PIN ou senha e passa a ter conta (Supabase Auth com e-mail/telefone, ou sessão própria emitida por RPC com token de validade curta — escolher a opção mais simples que permita revogação);
   - um responsável pode ter vários filhos (o seletor de filhos já existe na tela).
2. **Nova RPC de leitura** (ex.: `get_guardian_student_portal`) que valida a sessão do responsável e o vínculo com o aluno, e devolve: matrícula, conceitos SAEB por bimestre e matéria (`education_proficiencies`), pareceres descritivos reais, frequência com o cálculo da LDB (75% Fundamental / 60% Infantil, já em `calculateLdbAttendanceSummary`) e comunicados da escola, da turma e do aluno.
3. **RPC de "Ciente"** que exige a mesma sessão e grava quem confirmou.
4. **Remover todos os fallbacks fictícios** do caminho dos pais. Sem dados → estado vazio ("O professor ainda não lançou avaliações deste bimestre").
5. **Separar a lógica nova** em arquivos próprios (ex.: `src/lib/api/familyPortal.ts`, `src/modules/Education/components/family/*`), sem crescer `education.ts` nem `FamilyPortalView.tsx`.
6. **Expiração de sessão** no aparelho e botão "Sair deste aparelho".
7. Testes: RPC nega aluno não vinculado; nega sem sessão; boletim sem dados não exibe conteúdo inventado.

**Pronto quando:** um responsável real ativa o acesso com o código entregue pela escola, vê **somente** os próprios filhos, com dados lançados pelo professor, e não consegue consultar outro aluno trocando o ID.

---

## 6. Etapa 4 — Portal do Aluno

**Arquivos principais:** `src/modules/Education/PublicPortal.tsx` (login), `src/modules/Education/StudentPortal.tsx` (1.031 linhas), `src/modules/Education/components/Student*.tsx`, funções em `src/lib/api/education.ts`.

### 6.1 Problemas encontrados
1. **Alunos reais não conseguem entrar num aparelho comum.** `loginStudent` consulta `education_students` direto pelo navegador como anônimo; a RLS bloqueia, e o login cai nos alunos de demonstração (`ART001` etc.).
2. **Senha opcional.** Se a senha vier em branco, a validação é pulada. Senha padrão `123`. A comparação é feita no navegador.
3. **Progresso não chega ao banco.** As RPCs `complete_education_lesson` e `submit_education_quiz` exigem usuário autenticado com instituição; o aluno não tem sessão, a chamada falha, o "fallback" tenta gravar direto (também negado) e a tela informa sucesso mesmo assim.
4. **XP e moedas calculados no navegador** (`awardStudent`, `spendCoins`) e gravados em `edu_students`, que está vazia — contraria a regra do `src/modules/Education/AGENTS.md` (pontuação só por RPC atômica).
5. **Sessão do aluno em `localStorage`** (`edu_student_id`), com ID padrão `'2'` quando não há sessão.
6. **Chat com professor** usa professores fictícios e `localStorage` (`gestao360_students`); a mensagem não chega a outro aparelho.
7. **Conteúdo mínimo:** 1 curso, sem instituição.

### 6.2 Implementação
1. **Login do aluno pelo servidor:** RPC ou endpoint em `api/` que valida código de matrícula + senha/PIN (hash com `pgcrypto`/`crypt`, nunca texto puro), com rate limit, e devolve uma sessão. Opção recomendada: conta Supabase Auth por aluno com e-mail sintético interno (ex.: `<codigo>@alunos.<instituicao>.local`), criada pelo backend, para que `auth.uid()` funcione nas RPCs já existentes.
2. **Primeiro acesso:** senha/PIN inicial gerado pela escola (impresso ou entregue ao responsável), troca obrigatória no primeiro login. Para crianças pequenas, considerar login por PIN de 4–6 dígitos + seleção de turma.
3. **Progresso e pontuação somente por RPC** (`complete_education_lesson`, `submit_education_quiz`, e uma nova `spend_student_coins` atômica). Remover `awardStudent`/`spendCoins` diretos e o "sucesso" falso quando a RPC falha.
4. **Conteúdo por turma:** filtrar trilhas por `target_classes` no servidor, não só no navegador.
5. **Chat com professor:** usar uma tabela real com RLS (aluno ↔ professor da turma) ou desligar a função até o lançamento. Lembrar que é comunicação com menor de idade: o responsável deve poder ver.
6. **Remover os IDs e dados de demonstração** listados na Etapa 2.

**Pronto quando:** um aluno real entra com as próprias credenciais, conclui uma aula, e o progresso/XP aparece em outro aparelho e no painel do professor.

---

## 7. Decisões pendentes do dono do projeto

Implemente o **padrão recomendado** enquanto não houver resposta, mas deixe a escolha isolada e fácil de trocar.

| # | Decisão | Padrão recomendado |
|---|---|---|
| D1 | Aplicar a Etapa 0 em produção | Gerar migrações + backup; o dono aplica após revisar |
| D2 | Como o responsável acessa o portal | Código de ativação entregue pela escola + PIN/senha do responsável. Alternativa mais simples (só CPF + nascimento da criança) não é recomendada para dados de menores |
| D3 | O que a sessão assistida de suporte permite | Para o lançamento: orientação + ações especiais auditadas (desbloqueio/reset). Acesso direto aos dados do município via `support_can()` fica para depois do piloto |

---

## 8. Etapa 5 — Piloto e lançamento

1. Escolher **1 escola e 1 ou 2 turmas**.
2. Cadastrar a equipe de suporte real (com MFA) e treinar a escola no "Preciso de ajuda".
3. Entregar códigos de ativação aos responsáveis e credenciais aos alunos das turmas piloto.
4. Acompanhar por **2 semanas**: chamados abertos, tempo de primeira resposta (SLA), erros no console/logs da Vercel e do Supabase.
5. Critério para expandir para toda a rede: 2 semanas sem incidente grave de segurança ou de dado incorreto exibido a família.

---

## 9. Ordem resumida

| Etapa | Entrega | Pronto quando |
|---|---|---|
| 0 | Backup; corrigir votação, storage e certificados | Acessos indevidos negados em teste |
| 1 | Commit pendente + correções S1–S11 + testes RLS | Ciclo real de atendimento completo; burlas negadas |
| 2 | Matrículas, cadastro único, conteúdo, login do professor, sem demos | Professor lança dados reais no banco |
| 3 | Portal dos Pais com vínculo, sessão e dados reais | Pai vê só o próprio filho, com dados reais |
| 4 | Portal do Aluno com login seguro e progresso no servidor | Progresso aparece em outro aparelho |
| 5 | Piloto de 1 escola | 2 semanas estáveis → expandir |

Recomendação: **Portal dos Pais antes do Portal do Aluno**. É quase só leitura e valida os mesmos dados que o aluno usa.
