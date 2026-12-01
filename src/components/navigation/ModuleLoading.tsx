/** Esqueleto exibido enquanto um módulo carrega; o menu continua visível. */
export const ModuleLoading = () => (
  <div role="status" className="space-y-4 animate-pulse motion-reduce:animate-none">
    <span className="sr-only">Carregando...</span>
    <div className="h-8 w-64 max-w-full rounded-lg bg-neutral-200 dark:bg-neutral-800" />
    <div className="h-24 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
    <div className="h-72 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
  </div>
);
