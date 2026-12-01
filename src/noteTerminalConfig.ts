export interface NoteTerminalCommand {
  id: string;
  name: string;
  command: string;
}

export const defaultNoteTerminalCommands: NoteTerminalCommand[] = [
  { id: 'claude', name: 'Claude Code', command: 'claude' },
  { id: 'codex', name: 'Codex', command: 'codex' },
  { id: 'opencode', name: 'OpenCode', command: 'opencode' },
];

export function getExecutableShell(executable: string) {
  if (/(?:^|[\\/])(?:powershell|pwsh)\.exe$/i.test(executable)) return 'powershell';
  if (/(?:^|[\\/])cmd\.exe$/i.test(executable)) return 'cmd';
}

export function isWindowsTerminal(executable: string) {
  return /(?:^|[\\/])(?:wt|wtd|windowsterminal)\.exe$/i.test(executable);
}

export function defaultTerminalArguments(executable: string) {
  return isWindowsTerminal(executable) ? 'new-tab {command}' : '{command}';
}
