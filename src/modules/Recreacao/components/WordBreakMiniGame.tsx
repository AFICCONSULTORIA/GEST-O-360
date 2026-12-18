import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookA,
  Calendar,
  Check,
  Copy,
  Delete,
  Flame,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';

interface WordBreakMiniGameProps {
  onExit?: () => void;
  playerName?: string;
}

interface WordEntry {
  word: string; // 5 letras maiúsculas sem acento
  display: string; // Exibição com acento
  hint: string; // Dica temática opcional
}

type LetterState = 'correct' | 'present' | 'absent' | 'empty';
type GameMode = 'daily' | 'free';

interface DailySaveState {
  dateKey: string;
  guesses: string[];
  status: 'playing' | 'won' | 'lost';
}

interface WordStats {
  played: number;
  wins: number;
  streak: number;
  bestStreak: number;
}

const WORD_LENGTH = 5;
const MAX_ATTEMPTS = 6;
const DAILY_STORAGE_KEY = 'g360-word-break-daily-v1';
const STATS_STORAGE_KEY = 'g360-word-break-stats-v1';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
] as const;

export const SERVER_WORDS: WordEntry[] = [
  { word: 'VERBA', display: 'VERBA', hint: 'Recurso financeiro destinado a uma despesa pública.' },
  { word: 'CARGO', display: 'CARGO', hint: 'Posição ocupada pelo servidor na estrutura do órgão.' },
  { word: 'PAUTA', display: 'PAUTA', hint: 'Lista de assuntos de uma reunião ou sessão.' },
  { word: 'LAUDO', display: 'LAUDO', hint: 'Parecer técnico emitido por especialista.' },
  { word: 'PONTO', display: 'PONTO', hint: 'Registro diário de frequência do servidor.' },
  { word: 'SAUDE', display: 'SAÚDE', hint: 'Área essencial de atendimento à população.' },
  { word: 'ORGAO', display: 'ÓRGÃO', hint: 'Unidade administrativa do poder público.' },
  { word: 'PRAZO', display: 'PRAZO', hint: 'Data limite para cumprir uma obrigação ou entrega.' },
  { word: 'AVISO', display: 'AVISO', hint: 'Comunicado oficial publicado para ciência geral.' },
  { word: 'CONTA', display: 'CONTA', hint: 'Prestação financeira analisada pelo controle interno.' },
  { word: 'PLANO', display: 'PLANO', hint: 'Planejamento plurianual ou metas da gestão.' },
  { word: 'METAS', display: 'METAS', hint: 'Objetivos mensuráveis de um programa público.' },
  { word: 'FROTA', display: 'FROTA', hint: 'Conjunto de veículos a serviço do município.' },
  { word: 'OBRAS', display: 'OBRAS', hint: 'Construções e melhorias de infraestrutura urbana.' },
  { word: 'CAIXA', display: 'CAIXA', hint: 'Disponibilidade financeira imediata da tesouraria.' },
  { word: 'SALDO', display: 'SALDO', hint: 'Valor remanescente em dotação ou conta bancária.' },
  { word: 'LICAO', display: 'LIÇÃO', hint: 'Atividade pedagógica da rede municipal de ensino.' },
  { word: 'TURMA', display: 'TURMA', hint: 'Grupo de alunos matriculados na escola.' },
  { word: 'ALUNO', display: 'ALUNO', hint: 'Estudante atendido pela rede pública de ensino.' },
  { word: 'POSTO', display: 'POSTO', hint: 'Unidade básica de atendimento à saúde no bairro.' },
  { word: 'LEITO', display: 'LEITO', hint: 'Vaga hospitalar disponível para internação.' },
  { word: 'CHAPA', display: 'CHAPA', hint: 'Grupo candidato em eleição escolar ou conselho.' },
  { word: 'VOTOS', display: 'VOTOS', hint: 'Manifestação popular em consulta ou eleição.' },
  { word: 'NORMA', display: 'NORMA', hint: 'Regra interna ou instrução normativa do órgão.' },
  { word: 'REGRA', display: 'REGRA', hint: 'Diretriz que orienta procedimentos administrativos.' },
  { word: 'CHEFE', display: 'CHEFE', hint: 'Responsável imediato por um setor ou departamento.' },
  { word: 'SETOR', display: 'SETOR', hint: 'Divisão interna onde atuam equipes de servidores.' },
  { word: 'PASTA', display: 'PASTA', hint: 'Secretaria municipal ou arquivo de documentos.' },
  { word: 'ANEXO', display: 'ANEXO', hint: 'Documento complementar juntado a um processo.' },
  { word: 'TEXTO', display: 'TEXTO', hint: 'Redação oficial de lei, decreto ou ofício.' },
  { word: 'LIVRO', display: 'LIVRO', hint: 'Registro oficial ou material didático escolar.' },
  { word: 'PAPEL', display: 'PAPEL', hint: 'Suporte físico substituído pelo protocolo digital.' },
  { word: 'COPIA', display: 'CÓPIA', hint: 'Reprodução fiel de um documento oficial.' },
  { word: 'SELOS', display: 'SELOS', hint: 'Reconhecimentos de transparência e qualidade.' },
  { word: 'PORTA', display: 'PORTA', hint: 'Acesso de entrada aos serviços da repartição.' },
  { word: 'PRACA', display: 'PRAÇA', hint: 'Espaço público de convivência da cidade.' },
  { word: 'PONTE', display: 'PONTE', hint: 'Estrutura viária mantida pela secretaria de obras.' },
  { word: 'VIELA', display: 'VIELA', hint: 'Via urbana atendida por serviços públicos.' },
  { word: 'CALMA', display: 'CALMA', hint: 'Estado de espírito ideal durante a pausa do café.' },
  { word: 'PAUSA', display: 'PAUSA', hint: 'Intervalo rápido para descansar e recarregar.' },
  { word: 'CAFES', display: 'CAFÉS', hint: 'Combustível oficial das manhãs na repartição.' },
  { word: 'FOCAR', display: 'FOCAR', hint: 'Concentrar-se nas prioridades após o descanso.' },
  { word: 'RISCO', display: 'RISCO', hint: 'Fator monitorado pela matriz de controle interno.' },
  { word: 'TAXAS', display: 'TAXAS', hint: 'Tributos municipais vinculados a serviços específicos.' },
  { word: 'MULTA', display: 'MULTA', hint: 'Penalidade aplicada por descumprimento contratual.' },
  { word: 'LANCE', display: 'LANCE', hint: 'Oferta feita por fornecedor em pregão eletrônico.' },
  { word: 'PRECO', display: 'PREÇO', hint: 'Valor pesquisado na etapa de cotação de compras.' },
  { word: 'TOMBO', display: 'TOMBO', hint: 'Número de identificação de um bem patrimonial.' },
  { word: 'VALOR', display: 'VALOR', hint: 'Montante financeiro registrado em empenho ou nota.' },
  { word: 'NOTAS', display: 'NOTAS', hint: 'Documentos fiscais ou avaliações escolares.' },
  { word: 'FILAS', display: 'FILAS', hint: 'Ordem cronológica transparente na saúde ou creche.' },
  { word: 'VAGAS', display: 'VAGAS', hint: 'Oportunidades abertas em escolas, creches ou concursos.' },
  { word: 'EXAME', display: 'EXAME', hint: 'Procedimento diagnóstico regulado pelo SUS.' },
  { word: 'DOSES', display: 'DOSES', hint: 'Unidades de vacina ou medicamento dispensadas.' },
  { word: 'LOTES', display: 'LOTES', hint: 'Agrupamentos controlados por validade na farmácia.' },
  { word: 'DIETA', display: 'DIETA', hint: 'Cardápio balanceado da merenda escolar.' },
  { word: 'CLIMA', display: 'CLIMA', hint: 'Ambiente de trabalho saudável entre colegas.' },
  { word: 'ETICA', display: 'ÉTICA', hint: 'Princípio fundamental da conduta no serviço público.' },
  { word: 'HONRA', display: 'HONRA', hint: 'Compromisso íntegro com o cidadão.' },
  { word: 'APOIO', display: 'APOIO', hint: 'Suporte oferecido à equipe e à população.' },
];

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDailyWordInfo(dateKey: string): { entry: WordEntry; dayNumber: number } {
  const epoch = new Date('2026-01-01T00:00:00').getTime();
  const target = new Date(`${dateKey}T00:00:00`).getTime();
  const diffDays = Math.max(0, Math.floor((target - epoch) / 86_400_000));
  const idx = ((diffDays * 17 + 7) % SERVER_WORDS.length + SERVER_WORDS.length) % SERVER_WORDS.length;
  return { entry: SERVER_WORDS[idx], dayNumber: diffDays + 1 };
}

function pickRandomWord(excludeWord?: string): WordEntry {
  const pool = SERVER_WORDS.filter((w) => w.word !== excludeWord);
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || SERVER_WORDS[0];
}

export function evaluateWordGuess(guess: string, target: string): LetterState[] {
  const result: LetterState[] = Array(WORD_LENGTH).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      const ch = target[i];
      remaining[ch] = (remaining[ch] || 0) + 1;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }

  return result;
}

function readStats(): WordStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { played: 0, wins: 0, streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw);
    return {
      played: Number(parsed.played) || 0,
      wins: Number(parsed.wins) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
    };
  } catch {
    return { played: 0, wins: 0, streak: 0, bestStreak: 0 };
  }
}

function saveStats(stats: WordStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

function readDailySave(dateKey: string): DailySaveState | null {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailySaveState;
    if (parsed && parsed.dateKey === dateKey && Array.isArray(parsed.guesses)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeDailySave(state: DailySaveState): void {
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

const PRIORITY: Record<LetterState, number> = {
  empty: 0,
  absent: 1,
  present: 2,
  correct: 3,
};

export const WordBreakMiniGame: React.FC<WordBreakMiniGameProps> = ({ onExit }) => {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const dailyInfo = useMemo(() => getDailyWordInfo(todayKey), [todayKey]);

  const [mode, setMode] = useState<GameMode>('daily');
  const [targetEntry, setTargetEntry] = useState<WordEntry>(() => dailyInfo.entry);
  const [guesses, setGuesses] = useState<string[]>(() => readDailySave(todayKey)?.guesses ?? []);
  const [currentInput, setCurrentInput] = useState<string>('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>(
    () => readDailySave(todayKey)?.status ?? 'playing'
  );
  const [showHint, setShowHint] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [stats, setStats] = useState<WordStats>(() => readStats());

  const showToast = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const switchToDaily = useCallback(() => {
    const saved = readDailySave(todayKey);
    setMode('daily');
    setTargetEntry(dailyInfo.entry);
    setGuesses(saved?.guesses ?? []);
    setStatus(saved?.status ?? 'playing');
    setCurrentInput('');
    setShowHint(false);
    setCopied(false);
  }, [dailyInfo.entry, todayKey]);

  const startFreeGame = useCallback(() => {
    const nextWord = pickRandomWord(targetEntry.word);
    setMode('free');
    setTargetEntry(nextWord);
    setGuesses([]);
    setCurrentInput('');
    setStatus('playing');
    setShowHint(false);
    setCopied(false);
  }, [targetEntry.word]);

  const recordMatchOutcome = useCallback((won: boolean) => {
    setStats((prev) => {
      const nextStreak = won ? prev.streak + 1 : 0;
      const next: WordStats = {
        played: prev.played + 1,
        wins: prev.wins + (won ? 1 : 0),
        streak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
      };
      saveStats(next);
      return next;
    });
  }, []);

  const submitCurrentGuess = useCallback(() => {
    if (status !== 'playing') return;
    if (currentInput.length < WORD_LENGTH) {
      showToast('Digite 5 letras para enviar!');
      return;
    }

    const cleanGuess = currentInput.toUpperCase();
    const nextGuesses = [...guesses, cleanGuess];
    const won = cleanGuess === targetEntry.word;
    const lost = !won && nextGuesses.length >= MAX_ATTEMPTS;
    const nextStatus: 'playing' | 'won' | 'lost' = won ? 'won' : lost ? 'lost' : 'playing';

    setGuesses(nextGuesses);
    setCurrentInput('');
    setStatus(nextStatus);

    if (mode === 'daily') {
      writeDailySave({
        dateKey: todayKey,
        guesses: nextGuesses,
        status: nextStatus,
      });
    }

    if (won) {
      recordMatchOutcome(true);
      const praise = [
        'De primeira! Brilhante!',
        'Impressionante!',
        'Excelente raciocínio!',
        'Mandou muito bem!',
        'Na trave, mas foi!',
        'Ufa! No último segundo!',
      ];
      showToast(praise[nextGuesses.length - 1] || 'Parabéns!');
    } else if (lost) {
      recordMatchOutcome(false);
      showToast(`A palavra era ${targetEntry.display}`);
    }
  }, [currentInput, guesses, mode, recordMatchOutcome, showToast, status, targetEntry, todayKey]);

  const handleKey = useCallback(
    (key: string) => {
      if (status !== 'playing') return;
      if (key === 'ENTER') {
        submitCurrentGuess();
        return;
      }
      if (key === 'BACK') {
        setCurrentInput((prev) => prev.slice(0, -1));
        return;
      }
      if (/^[A-Z]$/.test(key) && currentInput.length < WORD_LENGTH) {
        setCurrentInput((prev) => prev + key);
      }
    },
    [currentInput.length, status, submitCurrentGuess]
  );

  // Teclado físico
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        handleKey('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKey('BACK');
      } else {
        const normalized = e.key
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase();
        if (/^[A-Z]$/.test(normalized)) {
          e.preventDefault();
          handleKey(normalized);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey]);

  // Mapa de cores das teclas
  const keyStates = useMemo(() => {
    const map: Record<string, LetterState> = {};
    for (const guess of guesses) {
      const evals = evaluateWordGuess(guess, targetEntry.word);
      for (let i = 0; i < WORD_LENGTH; i++) {
        const ch = guess[i];
        const nextState = evals[i];
        const prevState = map[ch] || 'empty';
        if (PRIORITY[nextState] > PRIORITY[prevState]) {
          map[ch] = nextState;
        }
      }
    }
    return map;
  }, [guesses, targetEntry.word]);

  const handleCopyShare = async () => {
    const gridLines = guesses.map((g) =>
      evaluateWordGuess(g, targetEntry.word)
        .map((st) => (st === 'correct' ? '🟩' : st === 'present' ? '🟨' : '⬛'))
        .join('')
    );
    const title =
      mode === 'daily'
        ? `Termo do Servidor #${dailyInfo.dayNumber} • ${status === 'won' ? `${guesses.length}/${MAX_ATTEMPTS}` : 'X/6'}`
        : `Termo do Servidor (Livre) • ${status === 'won' ? `${guesses.length}/${MAX_ATTEMPTS}` : 'X/6'}`;
    const text = `${title}\n${gridLines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const winRate = stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0;

  return (
    <div className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden">
      {/* Barra superior */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shadow-sm">
            <BookA size={19} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight">
              Termo do Servidor
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {mode === 'daily'
                ? `Desafio do dia #${dailyInfo.dayNumber} • 5 letras em 6 tentativas`
                : 'Modo Treino Livre • Jogue quantas palavras quiser'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-neutral-200/70 dark:bg-neutral-800 p-0.5">
            <button
              type="button"
              onClick={switchToDaily}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'daily'
                  ? 'bg-white dark:bg-neutral-900 text-violet-700 dark:text-violet-300 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Calendar size={13} />
              Do Dia
            </button>
            <button
              type="button"
              onClick={startFreeGame}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'free'
                  ? 'bg-white dark:bg-neutral-900 text-violet-700 dark:text-violet-300 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Shuffle size={13} />
              Treino Livre
            </button>
          </div>

          {mode === 'free' && (
            <button
              type="button"
              onClick={startFreeGame}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              <RotateCcw size={13} />
              Nova palavra
            </button>
          )}
        </div>
      </div>

      {/* Corpo do jogo */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Tabuleiro + Teclado */}
        <div className="lg:col-span-8 flex flex-col items-center gap-5">
          {/* Aviso flutuante */}
          <div className="h-7 flex items-center justify-center">
            {feedbackMsg ? (
              <span className="px-3.5 py-1 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold shadow-md">
                {feedbackMsg}
              </span>
            ) : (
              <span className="text-xs text-neutral-400 dark:text-neutral-500">
                Digite sem se preocupar com acentos (ex.: SAUDE, ORGAO, ETICA)
              </span>
            )}
          </div>

          {/* Grade 6x5 */}
          <div className="grid grid-rows-6 gap-2" role="grid" aria-label="Tabuleiro do Termo">
            {Array.from({ length: MAX_ATTEMPTS }).map((_, rowIdx) => {
              const isSubmitted = rowIdx < guesses.length;
              const isCurrent = rowIdx === guesses.length && status === 'playing';
              const rowWord = isSubmitted
                ? guesses[rowIdx]
                : isCurrent
                  ? currentInput
                  : '';
              const evals = isSubmitted ? evaluateWordGuess(rowWord, targetEntry.word) : null;

              return (
                <div key={rowIdx} className="grid grid-cols-5 gap-2" role="row">
                  {Array.from({ length: WORD_LENGTH }).map((__, colIdx) => {
                    const ch = rowWord[colIdx] || '';
                    const state: LetterState = evals ? evals[colIdx] : 'empty';

                    let tileStyle =
                      'border-2 border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white';
                    if (isCurrent && ch) {
                      tileStyle =
                        'border-2 border-violet-500 dark:border-violet-400 bg-violet-50/40 dark:bg-violet-500/10 text-neutral-900 dark:text-white scale-[1.03]';
                    } else if (state === 'correct') {
                      tileStyle = 'border-2 border-emerald-600 bg-emerald-600 text-white shadow-sm';
                    } else if (state === 'present') {
                      tileStyle = 'border-2 border-amber-500 bg-amber-500 text-white shadow-sm';
                    } else if (state === 'absent') {
                      tileStyle =
                        'border-2 border-neutral-500 dark:border-neutral-700 bg-neutral-500 dark:bg-neutral-800 text-white dark:text-neutral-400';
                    }

                    return (
                      <div
                        key={colIdx}
                        role="gridcell"
                        className={`w-13 h-13 sm:w-15 sm:h-15 rounded-xl flex items-center justify-center text-2xl sm:text-3xl font-black uppercase select-none transition-all duration-150 ${tileStyle}`}
                      >
                        {ch}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Banner de Fim de Partida */}
          {status !== 'playing' && (
            <div
              className={`w-full max-w-lg rounded-2xl border p-4 text-center space-y-3 ${
                status === 'won'
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10'
                  : 'border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10'
              }`}
            >
              <div>
                <p
                  className={`text-sm font-extrabold ${
                    status === 'won'
                      ? 'text-emerald-800 dark:text-emerald-300'
                      : 'text-rose-800 dark:text-rose-300'
                  }`}
                >
                  {status === 'won'
                    ? `Você acertou em ${guesses.length}/${MAX_ATTEMPTS} tentativas!`
                    : 'Não foi dessa vez!'}
                </p>
                <p className="mt-1 text-lg font-black tracking-widest text-neutral-900 dark:text-white">
                  {targetEntry.display}
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
                  {targetEntry.hint}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition cursor-pointer"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Resultado copiado!' : 'Copiar resultado'}
                </button>
                <button
                  type="button"
                  onClick={startFreeGame}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Shuffle size={14} />
                  {mode === 'daily' ? 'Jogar Treino Livre' : 'Próxima palavra'}
                </button>
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white/70 dark:hover:bg-neutral-800 transition cursor-pointer"
                  >
                    Catálogo
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Teclado Virtual */}
          <div className="w-full max-w-lg space-y-1.5 pt-1">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5">
                {row.map((key) => {
                  const isSpecial = key === 'ENTER' || key === 'BACK';
                  const st = !isSpecial ? keyStates[key] || 'empty' : 'empty';

                  let keyClass =
                    'bg-neutral-200/90 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-300 dark:hover:bg-neutral-700';
                  if (key === 'ENTER') {
                    keyClass = 'bg-violet-600 hover:bg-violet-700 text-white px-2.5 sm:px-3.5';
                  } else if (st === 'correct') {
                    keyClass = 'bg-emerald-600 text-white';
                  } else if (st === 'present') {
                    keyClass = 'bg-amber-500 text-white';
                  } else if (st === 'absent') {
                    keyClass =
                      'bg-neutral-400/80 dark:bg-neutral-900 text-white dark:text-neutral-500 border border-neutral-400/50 dark:border-neutral-800';
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKey(key)}
                      disabled={status !== 'playing'}
                      className={`h-11 sm:h-12 rounded-xl text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer disabled:opacity-60 flex items-center justify-center ${
                        isSpecial ? 'min-w-[46px] sm:min-w-[60px]' : 'flex-1 max-w-[44px]'
                      } ${keyClass}`}
                    >
                      {key === 'BACK' ? <Delete size={17} /> : key === 'ENTER' ? 'Enviar' : key}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Coluna Direita: Estatísticas, Dica e Legenda */}
        <div className="lg:col-span-4 space-y-4">
          {/* Estatísticas */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
              <Trophy size={14} className="text-amber-500" />
              Suas Estatísticas
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-neutral-900 dark:text-white tabular-nums">
                  {stats.played}
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Partidas
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {winRate}%
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Vitórias
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-amber-500 tabular-nums flex items-center justify-center gap-1">
                  <Flame size={18} />
                  {stats.streak}
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Sequência
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-violet-600 dark:text-violet-400 tabular-nums">
                  {stats.bestStreak}
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Melhor seq.
                </p>
              </div>
            </div>
          </div>

          {/* Dica Opcional */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <Lightbulb size={14} className="text-amber-500" />
                Dica do Tema
              </span>
              {!showHint && status === 'playing' && (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="text-xs font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                >
                  Revelar dica
                </button>
              )}
            </div>
            {showHint || status !== 'playing' ? (
              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {targetEntry.hint}
              </p>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Travou na palavra? Clique em <strong>Revelar dica</strong> para receber uma pista
                sobre o tema.
              </p>
            )}
          </div>

          {/* Como Jogar (Legenda das Cores) */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40 p-4 space-y-2.5 text-xs text-neutral-600 dark:text-neutral-300">
            <p className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
              <Sparkles size={14} className="text-violet-500" />
              Como funciona
            </p>
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-black flex items-center justify-center shrink-0">
                V
              </span>
              <span>Letra existe e está na posição certa.</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-md bg-amber-500 text-white font-black flex items-center justify-center shrink-0">
                E
              </span>
              <span>Letra existe, mas em outra posição.</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-md bg-neutral-500 dark:bg-neutral-700 text-white font-black flex items-center justify-center shrink-0">
                X
              </span>
              <span>Letra não faz parte da palavra.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WordBreakMiniGame;
