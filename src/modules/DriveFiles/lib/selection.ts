/**
 * Seleção múltipla estilo explorador de arquivos.
 * Chaves de item: `folder:<uuid>` ou `file:<uuid>`.
 */

export type ItemKey = `folder:${string}` | `file:${string}`;

export const folderKey = (id: string): ItemKey => `folder:${id}`;
export const fileKey = (id: string): ItemKey => `file:${id}`;

export function parseItemKey(key: ItemKey): { kind: 'folder' | 'file'; id: string } {
  const idx = key.indexOf(':');
  return { kind: key.slice(0, idx) as 'folder' | 'file', id: key.slice(idx + 1) };
}

export interface SelectionModifiers {
  shift: boolean;
  toggle: boolean; // Ctrl (Windows/Linux) ou Cmd (macOS)
}

export interface SelectionState {
  selected: Set<ItemKey>;
  anchor: ItemKey | null;
}

/**
 * Calcula a nova seleção após um clique:
 * - simples: seleciona apenas o item;
 * - Ctrl/Cmd: alterna o item mantendo os demais;
 * - Shift: seleciona o intervalo entre a âncora e o item (na ordem exibida);
 * - Ctrl+Shift: soma o intervalo à seleção atual.
 */
export function computeSelection(
  state: SelectionState,
  key: ItemKey,
  orderedKeys: ItemKey[],
  mods: SelectionModifiers
): SelectionState {
  if (mods.shift && state.anchor && orderedKeys.includes(state.anchor)) {
    const a = orderedKeys.indexOf(state.anchor);
    const b = orderedKeys.indexOf(key);
    if (b >= 0) {
      const [start, end] = a <= b ? [a, b] : [b, a];
      const range = orderedKeys.slice(start, end + 1);
      const base = mods.toggle ? new Set(state.selected) : new Set<ItemKey>();
      for (const k of range) base.add(k);
      return { selected: base, anchor: state.anchor };
    }
  }
  if (mods.toggle) {
    const next = new Set(state.selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return { selected: next, anchor: key };
  }
  return { selected: new Set([key]), anchor: key };
}
