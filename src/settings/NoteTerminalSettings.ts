import { DropdownComponent, FileSystemAdapter, Notice, Platform, Setting } from 'obsidian';

import type { SettingsManager } from '../Settings';
import { c, generateInstanceId } from '../components/helpers';
import { aiProfileKey, defaultAiUrl, streamAi } from '../editorAiConnection';
import { t } from '../lang/helpers';
import {
  AiProvider,
  aiProviders,
  defaultTerminalArguments,
  getAiProvider,
  getExecutableShell,
  isAiProviderCommand,
  isDefaultAiCommand,
} from '../noteTerminalConfig';

export function renderNoteTerminalSettings(contentEl: HTMLElement, manager: SettingsManager) {
  let selected = getAiProvider(manager.settings['ai-provider']);
  new Setting(contentEl)
    .setName(t('AI provider'))
    .setDesc(Platform.isWin ? t('Use the same AI provider in the editor and note terminal.') : '')
    .addDropdown((dropdown) => {
      for (const { id, name } of aiProviders) dropdown.addOption(id, name);
      dropdown.selectEl.setAttribute('aria-label', t('AI provider'));
      dropdown.setValue(selected.id).onChange((value: AiProvider) => {
        selected = getAiProvider(value);
        manager.applySettingsUpdate({ 'ai-provider': { $set: selected.id } });
        refreshCommands?.();
        renderConnection();
      });
    });

  new Setting(contentEl)
    .setName(t('Open the AI prompt with Ctrl+G'))
    .setDesc(
      t(
        'Stream the selected AI provider’s response into the editor. Its CLI must be on Obsidian’s PATH.'
      )
    )
    .addToggle((toggle) =>
      toggle.setValue(manager.settings['editor-ai'] ?? true).onChange((enabled) => {
        manager.applySettingsUpdate({ 'editor-ai': { $set: enabled } });
      })
    );

  const controls = contentEl.createDiv();
  let cancelTest: (() => void) | undefined;
  manager.cleanupFns.push(() => cancelTest?.());
  function renderConnection() {
    cancelTest?.();
    controls.empty();
    const api = manager.settings['ai-connection'] === 'api';
    new Setting(controls).setName(t('Editor connection')).addDropdown((d) =>
      d
        .addOption('cli', 'CLI')
        .addOption('api', 'OpenAI-compatible API')
        .setValue(api ? 'api' : 'cli')
        .onChange((value: 'cli' | 'api') => {
          manager.applySettingsUpdate({ 'ai-connection': { $set: value } });
          renderConnection();
        })
    );
    if (api) {
      new Setting(controls).setName(t('Chat completions endpoint')).addText((input) =>
        input
          .setPlaceholder(defaultAiUrl)
          .setValue(manager.settings['ai-api-url'] ?? '')
          .onChange((value) =>
            manager.applySettingsUpdate({ 'ai-api-url': { $set: value.trim() } })
          )
      );
      new Setting(controls).setName(t('API key environment variable')).addText((input) =>
        input
          .setPlaceholder('OPENAI_API_KEY')
          .setValue(manager.settings['ai-api-key-env'] ?? '')
          .onChange((value) =>
            manager.applySettingsUpdate({ 'ai-api-key-env': { $set: value.trim() } })
          )
      );
    }
    const key = aiProfileKey(manager.settings);
    for (const field of ['model', 'effort'] as const) {
      new Setting(controls)
        .setName(t(field === 'model' ? 'Model' : 'Reasoning effort'))
        .addText((input) =>
          input
            .setPlaceholder(
              field === 'effort' ? 'low / medium / high' : api ? 'Model ID' : t('Provider default')
            )
            .setValue(manager.settings['ai-profiles']?.[key]?.[field] ?? '')
            .onChange((value) => {
              const profiles = manager.settings['ai-profiles'] ?? {};
              manager.applySettingsUpdate({
                'ai-profiles': {
                  $set: {
                    ...profiles,
                    [key]: { ...profiles[key], [field]: value.trim() || undefined },
                  },
                },
              });
            })
        );
    }
    new Setting(controls)
      .setName(t('Test connection'))
      .setDesc(t('Send a short prompt using these settings.'))
      .addButton((button) =>
        button.setButtonText(t('Test connection')).onClick(() => {
          const adapter = manager.plugin.app.vault.adapter;
          if (!(adapter instanceof FileSystemAdapter)) return;
          button.setDisabled(true);
          let textReceived = false;
          let stop: () => void;
          const timer = window.setTimeout(() => {
            stop?.();
            done(new Error(t('Connection timed out')));
          }, 60000);
          const done = (error?: Error) => {
            window.clearTimeout(timer);
            cancelTest = undefined;
            button.setDisabled(false);
            new Notice(
              error?.message ||
                t(textReceived ? 'Connection successful' : 'The AI returned no text.')
            );
          };
          try {
            stop = streamAi(
              manager.settings,
              adapter.getBasePath(),
              'Reply with OK.',
              (chunk) => {
                if (chunk.trim()) textReceived = true;
              },
              done
            );
            cancelTest = () => {
              window.clearTimeout(timer);
              stop();
              cancelTest = undefined;
            };
          } catch (error) {
            done(error);
          }
        })
      );
  }
  renderConnection();
  const refreshCommands = Platform.isWin
    ? renderTerminalLaunchSettings(contentEl, manager, () => selected)
    : undefined;
}

function renderTerminalLaunchSettings(
  contentEl: HTMLElement,
  manager: SettingsManager,
  getSelectedProvider: () => ReturnType<typeof getAiProvider>
) {
  let shellControl: DropdownComponent;
  const terminalSetting = new Setting(contentEl)
    .setName(t('Terminal launch'))
    .setDesc(
      t(
        'Choose a shell and optionally select a terminal executable. A shell executable overrides the dropdown.'
      )
    )
    .setClass(c('note-terminal-launch'))
    .addDropdown((dropdown) => {
      shellControl = dropdown;
      dropdown
        .addOption('powershell', t('PowerShell'))
        .addOption('cmd', t('Command Prompt (CMD)'))
        .onChange((value: 'powershell' | 'cmd') => {
          manager.applySettingsUpdate({ 'note-terminal-shell': { $set: value } });
        });
      dropdown.selectEl.setAttribute('aria-label', t('Shell for note commands'));
    });

  const argsSetting = new Setting(contentEl)
    .setName(t('Terminal arguments'))
    .setDesc(t('Use {command} for the shell command line and {cwd} for the note folder.'));

  argsSetting.addText((args) => {
    const updateControls = (executable: string) => {
      const directShell = getExecutableShell(executable);
      shellControl
        .setValue(directShell ?? manager.settings['note-terminal-shell'] ?? 'powershell')
        .setDisabled(!!directShell);
      args.setPlaceholder(defaultTerminalArguments(executable));
      args.setDisabled(!executable || !!directShell);
    };

    const setExecutable = (value: string) => {
      const executable = value.trim();
      manager.applySettingsUpdate({ 'note-terminal-executable': { $set: executable } });
      updateControls(executable);
    };

    terminalSetting.addText((executable) => {
      const initial = manager.settings['note-terminal-executable'] ?? '';
      executable
        .setValue(initial)
        .setPlaceholder(t('System default terminal'))
        .onChange(setExecutable);
      executable.inputEl.setAttribute('aria-label', t('Terminal executable'));
      const select = (value: string) => {
        executable.setValue(value);
        setExecutable(value);
      };

      terminalSetting.addButton((button) => {
        button.setButtonText('Windows Terminal').onClick(() => {
          select('wt.exe');
          args.setValue('');
          manager.applySettingsUpdate({ $unset: ['note-terminal-arguments'] });
        });
      });
      const picker = terminalSetting.controlEl.createEl('input', {
        attr: { type: 'file', accept: '.exe', hidden: '' },
      });
      picker.addEventListener('change', () => {
        const file = picker.files?.[0] as (File & { path?: string }) | undefined;
        if (!file) return;
        try {
          const { webUtils } = window.require('electron');
          const path = webUtils?.getPathForFile(file) || file.path;
          if (path) {
            select(path);
            return;
          }
        } catch (error) {
          console.error('Kanban could not read the selected executable path', error);
        }
        new Notice(t('Could not read the selected path. Enter the executable path directly.'));
      });
      terminalSetting.addExtraButton((button) => {
        button
          .setIcon('folder-open')
          .setTooltip(t('Browse for executable'))
          .onClick(() => {
            picker.value = '';
            picker.click();
          });
      });
      updateControls(initial.trim());
    });

    args.setValue(manager.settings['note-terminal-arguments'] ?? '').onChange((value) => {
      manager.applySettingsUpdate({ 'note-terminal-arguments': { $set: value.trim() } });
    });
  });

  new Setting(contentEl)
    .setName(t('Note folder commands'))
    .setDesc(t('Add commands as you would type them in the selected shell.'))
    .addButton((button) => {
      button.setButtonText(t('Add command')).onClick(() => {
        saveCommands([...commands, { id: generateInstanceId(), name: '', command: '' }]);
        renderCommands();
        rows.querySelector<HTMLInputElement>('.setting-item:last-child input')?.focus();
      });
    });

  const rows = contentEl.createDiv();
  let commands = manager.settings['note-terminal-commands'] ?? [];
  const saveCommands = (next: typeof commands) => {
    commands = next;
    manager.applySettingsUpdate({ 'note-terminal-commands': { $set: next } });
  };

  function renderCommands() {
    rows.empty();
    const selected = getSelectedProvider();
    const visibleCommands = commands.filter(
      (entry) =>
        !isDefaultAiCommand(entry) && (entry.id === selected.id || !isAiProviderCommand(entry.id))
    );
    visibleCommands.forEach((entry) => {
      const update = (key: 'name' | 'command', value: string) => {
        saveCommands(commands.map((row) => (row.id === entry.id ? { ...row, [key]: value } : row)));
      };
      const row = new Setting(rows);
      row
        .addText((name) => {
          name
            .setPlaceholder(t('Display name'))
            .setValue(entry.name)
            .onChange((value) => update('name', value));
          name.inputEl.setAttribute('aria-label', t('Display name'));
        })
        .addText((command) => {
          command
            .setPlaceholder(t('Shell command'))
            .setValue(entry.command)
            .onChange((value) => update('command', value));
          command.inputEl.setAttribute('aria-label', t('Shell command'));
        });
      if (!isAiProviderCommand(entry.id)) {
        row.addExtraButton((button) => {
          button
            .setIcon('trash-2')
            .setTooltip(t('Remove command'))
            .onClick(() => {
              saveCommands(commands.filter(({ id }) => id !== entry.id));
              renderCommands();
            });
        });
      }
    });
  }

  renderCommands();
  return renderCommands;
}
