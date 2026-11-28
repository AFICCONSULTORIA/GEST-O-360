-- Atualiza o título e descrição de eleições com período 2027/2029 para 2027/2028
-- mantendo o ID original para preservar todos os votos e candidatos já registrados.

UPDATE public.edu_voting_elections
SET
  title = REPLACE(title, '2027/2029', '2027/2028'),
  description = REPLACE(COALESCE(description, ''), '2027/2029', '2027/2028'),
  updated_at = timezone('utc'::text, now())
WHERE title LIKE '%2027/2029%'
   OR description LIKE '%2027/2029%';
