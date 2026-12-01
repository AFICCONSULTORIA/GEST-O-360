import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { computeSelection, ItemKey, SelectionState } from '../lib/selection';

const EMPTY: SelectionState = { selected: new Set(), anchor: null };

/** Seleção múltipla com Shift (intervalo) e Ctrl/Cmd (alternar) sobre a lista exibida. */
export function useDriveSelection(orderedKeys: ItemKey[], resetToken: string) {
  const [state, setState] = useState<SelectionState>(EMPTY);

  useEffect(() => {
    setState(EMPTY);
  }, [resetToken]);

  // Remove da seleção itens que deixaram de ser exibidos
  useEffect(() => {
    setState((prev) => {
      const visible = new Set(orderedKeys);
      const kept = [...prev.selected].filter((k) => visible.has(k));
      if (kept.length === prev.selected.size) return prev;
      return { selected: new Set(kept), anchor: prev.anchor && visible.has(prev.anchor) ? prev.anchor : null };
    });
  }, [orderedKeys]);

  const handleItemClick = useCallback(
    (key: ItemKey, e: React.MouseEvent | React.KeyboardEvent) => {
      setState((prev) =>
        computeSelection(prev, key, orderedKeys, { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey })
      );
    },
    [orderedKeys]
  );

  const toggle = useCallback(
    (key: ItemKey) => setState((prev) => computeSelection(prev, key, orderedKeys, { shift: false, toggle: true })),
    [orderedKeys]
  );

  /** Garante que o item esteja selecionado (ex.: botão direito em item fora da seleção). */
  const ensureSelected = useCallback((key: ItemKey) => {
    setState((prev) => (prev.selected.has(key) ? prev : { selected: new Set([key]), anchor: key }));
  }, []);

  const selectAll = useCallback(() => setState({ selected: new Set(orderedKeys), anchor: orderedKeys[0] || null }), [
    orderedKeys
  ]);
  const clear = useCallback(() => setState(EMPTY), []);

  const selectedKeys = useMemo(() => [...state.selected], [state.selected]);

  return {
    selected: state.selected,
    selectedKeys,
    handleItemClick,
    toggle,
    ensureSelected,
    selectAll,
    clear
  };
}
