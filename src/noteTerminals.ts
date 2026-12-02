import {
  FileSystemAdapter,
  FuzzySuggestModal,
  Menu,
  MenuItem,
  Notice,
  Platform,
  TFile,
} from 'obsidian';

import { t } from './lang/helpers';
import type KanbanPlugin from './main';
import {
  NoteTerminalCommand,
  defaultTerminalArguments,
  getAiProvider,
  getExecutableShell,
  isAiProviderCommand,
  isDefaultAiCommand,
  isWindowsTerminal,
} from './noteTerminalConfig';

const directCommands = [
  { command: 'claude', title: 'Run Claude Code in note folder' },
  { command: 'codex', title: 'Run Codex in note folder' },
  { command: 'opencode', title: 'Run OpenCode in note folder' },
] as const;

function quoteWindowsPath(path: string) {
  return `"${path.replace(/\\+$/, (tail) => tail + tail)}"`;
}

function launchNoteCommand(plugin: KanbanPlugin, cwd: string, command: string) {
  try {
    const { execFile }: typeof import('child_process') = window.require('child_process');
    const { Buffer }: typeof import('buffer') = window.require('buffer');
    const { env }: typeof import('process') = window.require('process');
    const systemDirectory = `${env.SystemRoot}\\System32`;
    const powershell = `${systemDirectory}\\WindowsPowerShell\\v1.0\\powershell.exe`;
    const configuredExecutable = plugin.settings['note-terminal-executable']?.trim() ?? '';
    if (
      configuredExecutable &&
      (!/\.exe$/i.test(configuredExecutable) ||
        /"/.test(configuredExecutable) ||
        (!/^(?:[a-z]:[\\/]|\\\\)/i.test(configuredExecutable) &&
          /[\\/:]/.test(configuredExecutable)))
    ) {
      new Notice(t('Enter an absolute executable path or an .exe name on PATH.'));
      return;
    }

    const executableShell = getExecutableShell(configuredExecutable);
    const terminal = executableShell ? '' : configuredExecutable;
    const useCmd = (executableShell ?? plugin.settings['note-terminal-shell']) === 'cmd';

    if (useCmd && cwd.startsWith('\\\\')) {
      new Notice(t('Choose PowerShell to run note commands from a network folder.'));
      return;
    }

    const encode = (script: string) => Buffer.from(script, 'utf16le').toString('base64');
    // The terminal host may reuse an existing process. Embed the path as data in
    // the payload so the session does not depend on inheriting Obsidian's environment.
    const literal = (value: string) =>
      `[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${encode(value)}'))`;
    const cmdArgs = `/d /s /v:off /k "${command}"`;
    let executable = executableShell
      ? configuredExecutable
      : useCmd
        ? `${systemDirectory}\\cmd.exe`
        : powershell;
    let args = useCmd
      ? cmdArgs
      : `-NoProfile -NoExit -EncodedCommand ${encode(`Set-Location -LiteralPath (${literal(cwd)}) -ErrorAction Stop\n${command}`)}`;

    if (terminal) {
      const template =
        plugin.settings['note-terminal-arguments']?.trim() || defaultTerminalArguments(terminal);
      if (!template.includes('{command}')) {
        new Notice(t('Terminal arguments must include {command}.'));
        return;
      }

      let shellCommandLine = `${quoteWindowsPath(executable)} ${args}`;
      if (useCmd) {
        // Carry the CMD command line intact through terminal apps that parse their arguments.
        const cmdScript = [
          `$env:NoDefaultCurrentDirectoryInExePath = '1'`,
          '$start = New-Object System.Diagnostics.ProcessStartInfo',
          `$start.FileName = ${literal(executable)}`,
          `$start.Arguments = ${literal(cmdArgs)}`,
          `$start.WorkingDirectory = ${literal(cwd)}`,
          '$start.UseShellExecute = $false',
          '[Diagnostics.Process]::Start($start).WaitForExit()',
        ].join('\n');
        shellCommandLine = `${quoteWindowsPath(powershell)} -NoProfile -EncodedCommand ${encode(cmdScript)}`;
      }
      const hostPath = isWindowsTerminal(terminal) ? cwd.replace(/;/g, '\\;') : cwd;
      args = template.replace(/\{command\}|\{cwd\}/g, (token) =>
        token === '{command}' ? shellCommandLine : quoteWindowsPath(hostPath)
      );
      executable = terminal;
    }

    // Start-Process creates the interactive console separately from Obsidian.
    const launcher = [
      `$ErrorActionPreference = 'Stop'`,
      '$exe = $env:KANBAN_TERMINAL_EXECUTABLE',
      `if ($exe -notmatch '[\\\\/]') { $exe = (Get-Command -Name ([WildcardPattern]::Escape($exe)) -CommandType Application | Select-Object -First 1).Source }`,
      'Start-Process -FilePath $exe -ArgumentList $env:KANBAN_TERMINAL_ARGUMENTS -WorkingDirectory ([WildcardPattern]::Escape($env:KANBAN_NOTE_DIRECTORY))',
    ].join('\n');

    execFile(
      powershell,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encode(launcher)],
      {
        cwd: systemDirectory,
        windowsHide: true,
        // CMD normally looks in the note folder before searching PATH.
        env: {
          ...env,
          KANBAN_NOTE_DIRECTORY: cwd,
          KANBAN_TERMINAL_EXECUTABLE: executable,
          KANBAN_TERMINAL_ARGUMENTS: args,
          ...(useCmd ? { NoDefaultCurrentDirectoryInExePath: '1' } : {}),
        },
      },
      (error) => {
        if (error) showLaunchError(error);
      }
    );
  } catch (error) {
    showLaunchError(error);
  }
}

function showLaunchError(error: unknown) {
  console.error('Kanban could not open the note terminal', error);
  new Notice(t('Could not open a terminal in the note folder.'));
}

export function registerNoteTerminals(plugin: KanbanPlugin) {
  const { adapter } = plugin.app.vault;
  if (!Platform.isDesktopApp || !Platform.isWin || !(adapter instanceof FileSystemAdapter)) return;

  const { workspace } = plugin.app;
  const isNote = (file: unknown): file is TFile => file instanceof TFile && file.extension === 'md';
  const launch = (file: TFile, command: string) => {
    if (file.parent) launchNoteCommand(plugin, adapter.getFullPath(file.parent.path), command);
  };
  const getCommands = () => {
    const selected = getAiProvider(plugin.settings['ai-provider']);
    const commands = (plugin.settings['note-terminal-commands'] ?? []).filter(
      (entry) => entry.name.trim() && entry.command.trim() && !isDefaultAiCommand(entry)
    );
    const active = commands.find(({ id }) => id === selected.id) ?? selected;
    return [active, ...commands.filter(({ id }) => !isAiProviderCommand(id))];
  };

  const chooseCommand = (file: TFile, commands: NoteTerminalCommand[]) => {
    const picker = new (class extends FuzzySuggestModal<NoteTerminalCommand> {
      getItems() {
        return commands;
      }
      getItemText(item: NoteTerminalCommand) {
        return `${item.name.trim()} (${item.command.trim()})`;
      }
      onChooseItem(item: NoteTerminalCommand) {
        launch(file, item.command.trim());
      }
    })(plugin.app);
    picker.setPlaceholder(t('Choose a note folder command'));
    picker.open();
  };

  plugin.addCommand({
    id: 'run-command-in-note-folder',
    name: t('Run command in note folder'),
    checkCallback: (checking) => {
      const file = workspace.getActiveFile();
      const commands = getCommands();
      if (!isNote(file)) return false;
      if (!checking) {
        if (commands.length === 1) launch(file, commands[0].command.trim());
        else chooseCommand(file, commands);
      }
      return true;
    },
  });

  for (const { command, title } of directCommands) {
    plugin.addCommand({
      id: `run-${command}-in-note-folder`,
      name: t(title),
      checkCallback: (checking) => {
        const file = workspace.getActiveFile();
        const entry = getCommands().find(({ id }) => id === command);
        if (!isNote(file) || !entry) return false;
        if (!checking) launch(file, entry.command.trim());
        return true;
      },
    });
  }

  plugin.registerEvent(
    workspace.on('file-menu', (menu, file, source) => {
      if (!isNote(file) || source === 'link-context-menu') return;
      const commands = getCommands();

      menu.addItem((item: MenuItem & { setSubmenu?: () => Menu }) => {
        item.setTitle(t('Run command in note folder')).setIcon('terminal');
        if (commands.length === 1) {
          const [entry] = commands;
          item.setTitle(entry.name.trim()).onClick(() => launch(file, entry.command.trim()));
        } else if (item.setSubmenu) {
          const submenu = item.setSubmenu();
          for (const entry of commands) {
            submenu.addItem((choice) => {
              choice.setTitle(entry.name.trim()).onClick(() => launch(file, entry.command.trim()));
            });
          }
        } else {
          item.onClick(() => chooseCommand(file, commands));
        }
      });
    })
  );
}
