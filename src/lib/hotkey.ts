// Turn a keydown into a Tauri accelerator string such as "Alt+Shift+C".

const NAMED: Record<string, string> = {
  Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/', Insert: 'Insert', Delete: 'Delete', Home: 'Home',
  End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', PrintScreen: 'PrintScreen',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
};

export function keyFromEvent(e: KeyboardEvent): string | null {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^F\d{1,2}$/.test(c)) return c;
  if (/^Numpad\d$/.test(c)) return 'Num' + c.slice(6);
  return NAMED[c] ?? null;
}

/** Returns the accelerator, or null while only modifiers are held. */
export function acceleratorFromEvent(e: KeyboardEvent): string | null {
  const key = keyFromEvent(e);
  if (!key) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
  // A bare letter would fire while typing everywhere, so require a modifier (F-keys excepted).
  if (!mods.length && !/^F\d/.test(key)) return null;
  return [...mods, key].join('+');
}

export const prettyHotkey = (acc: string) => acc.replace('Super', 'Win').split('+').join(' + ');
