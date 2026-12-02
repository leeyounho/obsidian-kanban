export interface NoteTerminalCommand {
  id: string;
  name: string;
  command: string;
}

export const aiProviders = [
  { id: 'claude', name: 'Claude Code', command: 'claude' },
  { id: 'codex', name: 'Codex', command: 'codex' },
  { id: 'opencode', name: 'OpenCode', command: 'opencode' },
] as const;

export type AiProvider = (typeof aiProviders)[number]['id'];

export function getAiProvider(id?: AiProvider) {
  return aiProviders.find((provider) => provider.id === id) ?? aiProviders[0];
}

export function isAiProviderCommand(id: string) {
  return aiProviders.some((provider) => provider.id === id);
}

export function isDefaultAiCommand({ name, command }: NoteTerminalCommand) {
  return aiProviders.some(
    (provider) => provider.name === name.trim() && provider.command === command.trim()
  );
}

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
