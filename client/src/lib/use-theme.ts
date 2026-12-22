import { useSyncExternalStore } from 'react';
import { applyTheme, readTheme, saveTheme, type Theme } from './theme';

let current: Theme | undefined;
const listeners = new Set<() => void>();

const getTheme = (): Theme => (current ??= readTheme());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setTheme(theme: Theme) {
  current = theme;
  saveTheme(theme);
  listeners.forEach((listener) => listener());
}

/** Call once before the first render, so the page never flashes the wrong theme. */
export function startTheme() {
  applyTheme(getTheme());
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, getTheme), setTheme] as const;
}
