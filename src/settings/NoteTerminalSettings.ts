import { DropdownComponent, Notice, Setting } from 'obsidian';

import type { SettingsManager } from '../Settings';
import { c, generateInstanceId } from '../components/helpers';
import { t } from '../lang/helpers';
import {
  defaultNoteTerminalCommands,
  defaultTerminalArguments,
  getExecutableShell,
} from '../noteTerminalConfig';

export function renderNoteTerminalSettings(contentEl: HTMLElement, manager: SettingsManager) {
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
  let commands = manager.settings['note-terminal-commands'] ?? defaultNoteTerminalCommands;
  const saveCommands = (next: typeof commands) => {
    commands = next;
    manager.applySettingsUpdate({ 'note-terminal-commands': { $set: next } });
  };

  function renderCommands() {
    rows.empty();
    commands.forEach((entry, index) => {
      const update = (key: 'name' | 'command', value: string) => {
        saveCommands(commands.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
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
        })
        .addExtraButton((button) => {
          button
            .setIcon('trash-2')
            .setTooltip(t('Remove command'))
            .onClick(() => {
              saveCommands(commands.filter((_, i) => i !== index));
              renderCommands();
            });
        });
    });
  }

  renderCommands();
}
