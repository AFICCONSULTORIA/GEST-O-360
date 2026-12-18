import { describe, expect, it } from 'vitest';
import { evaluateWordGuess, SERVER_WORDS } from '../components/WordBreakMiniGame';

describe('Termo do Servidor', () => {
  it('mantém todas as palavras do banco com exatamente 5 letras A-Z sem acento', () => {
    expect(SERVER_WORDS.length).toBeGreaterThanOrEqual(50);
    for (const entry of SERVER_WORDS) {
      expect(entry.word).toMatch(/^[A-Z]{5}$/);
      expect(entry.display.length).toBe(5);
      expect(entry.hint.trim().length).toBeGreaterThan(5);
    }
  });

  it('avalia corretamente letras certas, deslocadas e repetidas', () => {
    expect(evaluateWordGuess('VERBA', 'VERBA')).toEqual([
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);

    // Palavra alvo PAUTA tem dois 'A' (posições 1 e 4).
    // Tentativa AAAAA: posições 1 e 4 correct, demais absent.
    expect(evaluateWordGuess('AAAAA', 'PAUTA')).toEqual([
      'absent',
      'correct',
      'absent',
      'absent',
      'correct',
    ]);

    // Tentativa CALMA contra VERBA: A na posição 1 é present (há um A na pos 4),
    // mas o segundo A na pos 4 é correct, então o primeiro A vira absent!
    expect(evaluateWordGuess('CALMA', 'VERBA')).toEqual([
      'absent',
      'absent',
      'absent',
      'absent',
      'correct',
    ]);
  });
});
