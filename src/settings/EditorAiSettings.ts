import { DropdownComponent, Notice, Setting } from 'obsidian';

import type { SettingsManager } from '../Settings';
import {
  ApiModel,
  aiProfileKey,
  defaultAiKeyEnv,
  defaultAiSystemPrompt,
  defaultAiUrl,
  defaultOllamaUrl,
  getAiHistoryTurns,
  listApiModels,
  streamAi,
} from '../editorAiConnection';
import { t } from '../lang/helpers';

export function renderEditorAiSettings(contentEl: HTMLElement, manager: SettingsManager) {
  contentEl.addClass('kanban-plugin__editor-ai-settings');
  new Setting(contentEl)
    .setName(t('Editor AI shortcuts'))
    .setDesc(
      t(
        'Use Ctrl+G for a new question and Ctrl+Shift+G to continue. Responses are inserted at the cursor.'
      )
    )
    .addToggle((toggle) =>
      toggle.setValue(manager.settings['editor-ai'] ?? true).onChange((enabled) => {
        manager.applySettingsUpdate({ 'editor-ai': { $set: enabled } });
      })
    );

  const historyLabel = t('Follow-up history limit');
  new Setting(contentEl)
    .setName(historyLabel)
    .setDesc(t('Maximum number of previous question-and-answer pairs sent with a follow-up.'))
    .addText((input) => {
      input.inputEl.type = 'number';
      input.inputEl.min = '1';
      input.inputEl.step = '1';
      input.inputEl.setAttribute('aria-label', historyLabel);
      input.setValue(String(getAiHistoryTurns(manager.settings))).onChange(() => {
        const turns = input.inputEl.valueAsNumber;
        if (Number.isSafeInteger(turns) && turns > 0) {
          manager.applySettingsUpdate({ 'ai-history-turns': { $set: turns } });
        }
      });
      input.inputEl.addEventListener('blur', () => {
        input.setValue(String(getAiHistoryTurns(manager.settings)));
      });
    });

  for (const [key, title, description, rows, placeholder] of [
    ['ai-system-prompt', 'System prompt', 'Instructions sent with every editor AI request.', 5, ''],
    [
      'ai-rule-paths',
      'Rules',
      'Enter one vault-relative Markdown file path per line.',
      3,
      'AI/RULES.md',
    ],
    [
      'ai-skill-paths',
      'Skills',
      'Enter one vault-relative Markdown file path per line.',
      3,
      'AI/skills/writing/SKILL.md',
    ],
  ] as const) {
    const label = t(title);
    const initialValue =
      manager.settings[key] ?? (key === 'ai-system-prompt' ? defaultAiSystemPrompt : '');
    new Setting(contentEl)
      .setClass('kanban-plugin__wide-setting')
      .setName(label)
      .setDesc(t(description))
      .addTextArea((input) => {
        input.inputEl.rows = rows;
        input.inputEl.setAttribute('aria-label', label);
        input
          .setPlaceholder(placeholder)
          .setValue(initialValue)
          .onChange((value) => {
            manager.applySettingsUpdate({ [key]: { $set: value } });
          });
      });
  }

  const controls = contentEl.createDiv();
  let cancelTest: (() => void) | undefined;
  manager.cleanupFns.push(() => cancelTest?.());
  function renderConnection() {
    cancelTest?.();
    controls.empty();
    const key = aiProfileKey(manager.settings);
    const ollama = key === 'ollama';
    const urlKey = ollama ? 'ai-ollama-url' : 'ai-api-url';
    const envKey = ollama ? 'ai-ollama-key-env' : 'ai-api-key-env';
    let models: ApiModel[] = [];
    let connectionVerified = false;
    const connection = new Setting(controls)
      .setName(t('Editor connection'))
      .setDesc(t('Send prompts to the API endpoint below.'))
      .addDropdown((d) =>
        d
          .addOption('ollama', 'Ollama API')
          .addOption('api', 'OpenAI-compatible API')
          .setValue(key)
          .onChange((value: 'ollama' | 'api') => {
            manager.applySettingsUpdate({ 'ai-connection': { $set: value } });
            renderConnection();
          })
      );
    new Setting(controls)
      .setClass('kanban-plugin__wide-setting')
      .setName(t(ollama ? 'Ollama chat endpoint' : 'Chat completions endpoint'))
      .addText((input) =>
        input
          .setPlaceholder(ollama ? defaultOllamaUrl : defaultAiUrl)
          .setValue(manager.settings[urlKey] ?? '')
          .onChange((value) => {
            manager.applySettingsUpdate({ [urlKey]: { $set: value.trim() } });
            resetSuggestions();
          })
      );
    new Setting(controls).setClass('kanban-plugin__wide-setting').setName(t('API key environment variable')).addText((input) =>
      input
        .setPlaceholder(ollama ? t('Optional') : defaultAiKeyEnv)
        .setValue(manager.settings[envKey] ?? '')
        .onChange((value) => {
          manager.applySettingsUpdate({ [envKey]: { $set: value.trim() } });
          resetSuggestions();
        })
    );

    new Setting(controls)
      .setClass('kanban-plugin__wide-setting')
      .setName(t('Request headers'))
      .setDesc(
        t(
          'Enter one header per line. Use ${VARIABLE} for an environment value. Leave a header value empty to omit it.'
        )
      )
      .addTextArea((input) => {
        input.inputEl.rows = 4;
        input.inputEl.spellcheck = false;
        input
          .setPlaceholder('Authorization:\nX-API-Key: ${INTERNAL_API_KEY}')
          .setValue(manager.settings['ai-request-headers']?.[key] ?? '')
          .onChange((value) => {
            manager.applySettingsUpdate({
              'ai-request-headers': {
                $set: { ...manager.settings['ai-request-headers'], [key]: value },
              },
            });
            resetSuggestions();
          });
      });

    const lists = new Map<'model' | 'effort', DropdownComponent>();
    const modelSetting = new Setting(controls)
      .setClass('kanban-plugin__editor-ai-models')
      .setName(t('Model'));
    function resetSuggestions() {
      cancelTest?.();
      models = [];
      connectionVerified = false;
      refreshSuggestions();
    }
    function refreshSuggestions() {
      let profile = manager.settings['ai-profiles']?.[key];
      const efforts = models.find((model) => model.id === profile?.model)?.efforts ?? [];
      if (
        connectionVerified &&
        profile?.effort &&
        efforts.length &&
        !efforts.includes(profile.effort)
      ) {
        profile = { ...profile, effort: undefined };
        manager.applySettingsUpdate({
          'ai-profiles': { $set: { ...manager.settings['ai-profiles'], [key]: profile } },
        });
      }
      for (const [field, list] of lists) {
        list.selectEl.empty();
        const isModel = field === 'model';
        const placeholder = connectionVerified
          ? 'Choose from list'
          : 'Test connection to load models';
        list.addOption('', t(isModel ? placeholder : 'Model default'));
        list.selectEl.options[0].disabled = isModel;
        const choices =
          field === 'model'
            ? models.map((model) => model.id)
            : efforts.length
              ? efforts
              : ['low', 'medium', 'high'];
        const options = new Set(choices);
        const current = profile?.[field] ?? '';
        if (current) options.add(current);
        for (const value of options) list.addOption(value, value);
        list.setValue(current).setDisabled(!connectionVerified);
        if (!isModel) {
          list.selectEl.title = t(
            efforts.length
              ? 'Values reported by the selected model.'
              : 'Common reasoning effort levels.'
          );
        }
      }
      modelSetting.setDesc(connectionVerified ? '' : t('Test connection to load models'));
    }
    for (const field of ['model', 'effort'] as const) {
      if (ollama && field === 'effort') continue;
      const label = t(field === 'model' ? 'Model' : 'Reasoning effort');
      if (field === 'effort') modelSetting.controlEl.createSpan({ text: label });
      modelSetting.addDropdown((dropdown) => {
        lists.set(field, dropdown);
        dropdown.selectEl.setAttribute('aria-label', label);
        dropdown.onChange((value) => {
          const profiles = manager.settings['ai-profiles'] ?? {};
          manager.applySettingsUpdate({
            'ai-profiles': {
              $set: { ...profiles, [key]: { ...profiles[key], [field]: value || undefined } },
            },
          });
          refreshSuggestions();
        });
      });
    }
    refreshSuggestions();
    connection.addButton((button) =>
      button
        .setButtonText(t('Test connection'))
        .setTooltip(t('Send a short prompt using these settings.'))
        .onClick(async () => {
          resetSuggestions();
          button.setDisabled(true);
          let textReceived = false;
          let stop: (() => void) | undefined;
          const controller = new AbortController();
          const cancel = () => {
            controller.abort();
            stop?.();
            window.clearTimeout(timer);
            button.setDisabled(false);
            cancelTest = undefined;
          };
          const timer = window.setTimeout(() => {
            cancel();
            new Notice(t('Connection timed out'));
          }, 60000);
          cancelTest = cancel;
          const done = (error?: Error) => {
            if (controller.signal.aborted) return;
            window.clearTimeout(timer);
            cancelTest = undefined;
            connectionVerified = !error && textReceived;
            refreshSuggestions();
            button.setDisabled(false);
            new Notice(
              error?.message ||
                t(textReceived ? 'Connection successful' : 'The AI returned no text.')
            );
          };
          try {
            const settings = manager.settings;
            const profiles = settings['ai-profiles'];
            const savedModel = profiles?.[key]?.model;
            try {
              const result = await listApiModels(settings, controller.signal);
              if (controller.signal.aborted) return;
              models = result;
            } catch (error) {
              if (controller.signal.aborted) return;
              const message = t('No models available from this endpoint.') + '\n' + error.message;
              if (!savedModel) {
                done(new Error(message));
                return;
              }
              new Notice(message);
            }
            const model =
              models.find((candidate) => candidate.id === savedModel)?.id ??
              models[0]?.id ??
              savedModel;
            if (!model) {
              done(new Error(t('No models available from this endpoint.')));
              return;
            }
            // Test chat with a model's default effort before enabling the selectors.
            stop = streamAi(
              { ...settings, 'ai-profiles': { ...profiles, [key]: { model } } },
              'Reply with OK.',
              (chunk) => {
                if (chunk.trim()) textReceived = true;
              },
              done
            );
          } catch (error) {
            done(error);
          }
        })
    );
  }
  renderConnection();
}
