# Etapa 0 — Script de Backup, Proposta de Sigilo do Voto e Roteiro de Verificação Manual

> **IMPORTANTE:** Execute o script de backup abaixo **ANTES** de aplicar qualquer migração da Etapa 0 em produção no Supabase SQL Editor.

---

## 1. Script de Backup das Tabelas de Votação (Executar antes da migração `20261203010000`)

```sql
-- Backup preventivo das 4 tabelas de votação escolar antes do hardening de RLS
CREATE TABLE IF NOT EXISTS public.backup_edu_voting_votes_20261203 AS
  SELECT * FROM public.edu_voting_votes;

CREATE TABLE IF NOT EXISTS public.backup_edu_voting_elections_20261203 AS
  SELECT * FROM public.edu_voting_elections;

CREATE TABLE IF NOT EXISTS public.backup_edu_voting_candidates_20261203 AS
  SELECT * FROM public.edu_voting_candidates;

CREATE TABLE IF NOT EXISTS public.backup_edu_voting_schools_20261203 AS
  SELECT * FROM public.edu_voting_schools;

-- Conferência rápida de contagem após o backup
SELECT 'votes' AS tabela, count(*) FROM public.backup_edu_voting_votes_20261203
UNION ALL
SELECT 'elections', count(*) FROM public.backup_edu_voting_elections_20261203
UNION ALL
SELECT 'candidates', count(*) FROM public.backup_edu_voting_candidates_20261203
UNION ALL
SELECT 'schools', count(*) FROM public.backup_edu_voting_schools_20261203;
```

---

## 2. Proposta de Sigilo do Voto (Apenas para Eleições Futuras — NÃO aplicar na eleição encerrada)

Hoje cada linha de `edu_voting_votes` armazena `voter_cpf_clean`, `voter_name` e `candidate_id` juntos. Para preservar integralmente a eleição já encerrada (199 votos), a separação deve ser aplicada apenas em pleitos futuros:

- **`public.edu_voting_turnout`** (quem votou — controle anti-duplicidade):
  - `id`, `election_id`, `school_id`, `institution_id`, `voter_cpf_clean`, `voter_cpf_masked`, `voter_name`, `receipt_code`, `voted_at` (`UNIQUE (election_id, voter_cpf_clean)`).
- **`public.edu_voting_ballots`** (em quem votou — sem identificação do eleitor):
  - `id`, `election_id`, `school_id`, `institution_id`, `candidate_id`, `director_vote`, `coordinator_candidate_id`, `coordinator_vote`, `created_at` (sem CPF, nome ou `receipt_code`, gravado via RPC atômica `cast_school_ballot`).

### Impacto mapeado no código (para implementação futura)
- `src/modules/Education/services/votingService.ts`: substituir `insert` direto em `edu_voting_votes` por RPC atômica; `getSchoolStats()` passa a apurar exclusivamente de `edu_voting_ballots`.
- `src/modules/Education/components/VotingBulletinModal.tsx`: **sem quebra** — consome apenas `SchoolElectionStats`.
- `src/modules/Education/components/VotingAuditBulletinModal.tsx`: passa a ler a relação cronológica de comparecimento/recibos de `edu_voting_turnout` **sem exibir colunas de escolha (`Diretor(a)` / `Coordenador(a)`)**, garantindo sigilo absoluto do voto.

---

## 3. Buckets com Leitura Pública Mantida (Justificativa Legal)

| Bucket | Leitura pública (`anon`) | Escrita | Justificativa |
|---|---|---|---|
| `leis` | Sim | Apenas autenticados da própria instituição | Legislação municipal (transparência ativa — PNTP/ATRICON). |
| `diario_oficial` | Sim | Apenas autenticados da própria instituição | Atos oficiais publicados (publicidade constitucional). |
| `certidoes` | Sim | Apenas autenticados da própria instituição | Certidões/CNDs públicas e documentos institucionais. |
| `fleet-fuel-receipts` | Não (somente autenticados) | Upload público restrito a `pumps/` e `odometers/` (imagens) | Fluxo de abastecimento em campo pelo motorista sem login. |
| `creche_documents` | **Não (privado)** | Apenas autenticados da própria instituição | Documentos de menores de idade (LGPD sensível) — servidos por URL assinada. |
| `document_attachments`, `protocolos`, `education-certificates`, `support_attachments` | **Não (privado/autenticado)** | Apenas autenticados da própria instituição | Documentos administrativos internos. |

---

## 4. Roteiro de Verificação Manual (Staging / Produção após aplicar as migrações)

### 4.1 Como `anon` (sem token de login)
```sql
SET LOCAL ROLE anon;

-- 1. Deve retornar 0 linhas (eleição encerrada / votos sigilosos)
SELECT count(*) FROM public.edu_voting_votes;

-- 2. Deve FALHAR com violação de RLS (eleição encerrada)
INSERT INTO public.edu_voting_votes (id, election_id, school_id, candidate_id, voter_cpf_masked, voter_cpf_clean, voter_segment, receipt_code)
VALUES ('test-anon', 'eleicao-2027-2029', 'escola-1', 'cand-1', '***.111.222-**', '11122233344', 'aluno', 'TEST-0001');

-- 3. Deve retornar 0 linhas (leitura anônima direta removida)
SELECT count(*) FROM public.education_issued_certificates;

-- 4. Deve FALHAR (bucket creche_documents privado)
SELECT count(*) FROM storage.objects WHERE bucket_id = 'creche_documents';
```

### 4.2 Validação pública de certificado (via endpoint `/api/verify-certificate`)
- `GET /api/verify-certificate?codigo=CERT-2026-XXXXXX` → retorna `200` com `recipient_document_masked` (`***.456.789-**`) e **sem** `recipient_email`.
- `GET /api/verify-certificate?codigo=INVALIDO` → retorna `404`.

### 4.3 Como usuário autenticado de outra instituição (`inst_2`)
- Tentativa de `UPDATE` ou `DELETE` em `edu_voting_votes` da `inst_1` → 0 linhas afetadas / negado por RLS.
- Tentativa de `INSERT` em `storage.objects` com caminho `inst_1/teste.pdf` nos buckets `certidoes`, `protocolos`, `document_attachments`, `creche_documents` → negado por RLS.
