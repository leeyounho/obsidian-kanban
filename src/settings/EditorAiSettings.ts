import { DropdownComponent, Notice, Setting } from 'obsidian';

import type { SettingsManager } from '../Settings';
import {
  ApiModel,
  aiProfileKey,
  defaultAiKeyEnv,
  defaultAiUrl,
  defaultOllamaUrl,
  listApiModels,
  streamAi,
} from '../editorAiConnection';
import { t } from '../lang/helpers';

export function renderEditorAiSettings(contentEl: HTMLElement, manager: SettingsManager) {
  contentEl.addClass('kanban-plugin__editor-ai-settings');
  new Setting(contentEl)
    .setName(t('Open the AI prompt with Ctrl+G'))
    .setDesc(t('Insert the AI response at the cursor.'))
    .addToggle((toggle) =>
      toggle.setValue(manager.settings['editor-ai'] ?? true).onChange((enabled) => {
        manager.applySettingsUpdate({ 'editor-ai': { $set: enabled } });
      })
    );

  const controls = contentEl.createDiv();
  let models: ApiModel[] = [];
  let cancelTest: (() => void) | undefined;
  manager.cleanupFns.push(() => cancelTest?.());
  function renderConnection() {
    cancelTest?.();
    controls.empty();
    const key = aiProfileKey(manager.settings);
    const ollama = key === 'ollama';
    const urlKey = ollama ? 'ai-ollama-url' : 'ai-api-url';
    const envKey = ollama ? 'ai-ollama-key-env' : 'ai-api-key-env';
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
            models = [];
            renderConnection();
          })
      );
    new Setting(controls)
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
    new Setting(controls).setName(t('API key environment variable')).addText((input) =>
      input
        .setPlaceholder(ollama ? t('Optional') : defaultAiKeyEnv)
        .setValue(manager.settings[envKey] ?? '')
        .onChange((value) => {
          manager.applySettingsUpdate({ [envKey]: { $set: value.trim() } });
          resetSuggestions();
        })
    );

    new Setting(controls)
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
    let effortSetting: Setting;
    function resetSuggestions() {
      cancelTest?.();
      models = [];
      refreshSuggestions();
    }
    function refreshSuggestions() {
      let profile = manager.settings['ai-profiles']?.[key];
      const efforts = models.find((model) => model.id === profile?.model)?.efforts ?? [];
      if (profile?.effort && efforts.length && !efforts.includes(profile.effort)) {
        profile = { ...profile, effort: undefined };
        manager.applySettingsUpdate({
          'ai-profiles': { $set: { ...manager.settings['ai-profiles'], [key]: profile } },
        });
      }
      for (const [field, list] of lists) {
        list.selectEl.empty();
        const isModel = field === 'model';
        const placeholder = models.length ? 'Choose from list' : 'Test connection to load models';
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
        list.setValue(current).setDisabled(isModel && !options.size);
      }
      effortSetting?.setDesc(
        efforts.length
          ? t('Values reported by the selected model.')
          : t('Common reasoning effort levels.')
      );
    }
    for (const field of ['model', 'effort'] as const) {
      if (ollama && field === 'effort') continue;
      const setting = new Setting(controls);
      if (field === 'effort') effortSetting = setting;
      const label = t(field === 'model' ? 'Model' : 'Reasoning effort');
      setting.setName(label).addDropdown((dropdown) => {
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
            button.setDisabled(false);
            new Notice(
              error?.message ||
                t(textReceived ? 'Connection successful' : 'The AI returned no text.')
            );
          };
          try {
            try {
              const result = await listApiModels(manager.settings, controller.signal);
              if (controller.signal.aborted) return;
              models = result;
              refreshSuggestions();
              if (!models.length)
                new Notice(t('No models available from this endpoint.'));
            } catch (error) {
              if (controller.signal.aborted) return;
              models = [];
              refreshSuggestions();
              new Notice(
                t('No models available from this endpoint.') + '\n' + error.message
              );
            }
            if (!manager.settings['ai-profiles']?.[key]?.model) {
              cancel();
              if (models.length)
                new Notice(t('Models loaded. Select a model and test again to verify chat.'));
              return;
            }
            stop = streamAi(
              manager.settings,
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
