import { describe, expect, it } from 'vitest';
import { computeSelection, ItemKey, SelectionState } from '../lib/selection';

const keys: ItemKey[] = ['folder:a', 'folder:b', 'file:1', 'file:2', 'file:3'];
const none = { shift: false, toggle: false };
const empty: SelectionState = { selected: new Set(), anchor: null };

describe('Seleção múltipla com Shift/Ctrl', () => {
  it('clique simples seleciona apenas o item', () => {
    const s1 = computeSelection(empty, 'file:1', keys, none);
    const s2 = computeSelection(s1, 'file:2', keys, none);
    expect([...s2.selected]).toEqual(['file:2']);
  });

  it('Ctrl alterna o item mantendo os demais', () => {
    const s1 = computeSelection(empty, 'file:1', keys, none);
    const s2 = computeSelection(s1, 'folder:a', keys, { shift: false, toggle: true });
    expect([...s2.selected].sort()).toEqual(['file:1', 'folder:a']);
    const s3 = computeSelection(s2, 'file:1', keys, { shift: false, toggle: true });
    expect([...s3.selected]).toEqual(['folder:a']);
  });

  it('Shift seleciona o intervalo na ordem exibida (pastas e arquivos)', () => {
    const s1 = computeSelection(empty, 'folder:b', keys, none);
    const s2 = computeSelection(s1, 'file:3', keys, { shift: true, toggle: false });
    expect([...s2.selected]).toEqual(['folder:b', 'file:1', 'file:2', 'file:3']);
    // Intervalo inverso substitui a seleção anterior mantendo a âncora
    const s3 = computeSelection(s2, 'folder:a', keys, { shift: true, toggle: false });
    expect([...s3.selected]).toEqual(['folder:a', 'folder:b']);
  });

  it('Ctrl+Shift soma o intervalo à seleção existente', () => {
    const s1 = computeSelection(empty, 'folder:a', keys, none);
    const s2 = computeSelection(s1, 'file:2', keys, { shift: false, toggle: true });
    const s3 = computeSelection(s2, 'file:3', keys, { shift: true, toggle: true });
    expect([...s3.selected].sort()).toEqual(['file:2', 'file:3', 'folder:a']);
  });
});
