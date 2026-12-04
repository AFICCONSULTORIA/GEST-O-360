-- ==============================================================================
-- FIX: `verify_issued_certificate` declarada como STABLE mas chama
-- `check_public_rpc_rate_limit` (que executa SELECT FOR UPDATE / INSERT / UPDATE).
-- No PostgreSQL, funções STABLE não podem executar escrita (ERROR 0A000).
-- ==============================================================================

ALTER FUNCTION public.verify_issued_certificate(TEXT) VOLATILE;

NOTIFY pgrst, 'reload schema';
