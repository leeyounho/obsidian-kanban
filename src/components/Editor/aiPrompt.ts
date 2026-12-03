import { EditorSelection, EditorState, Facet, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  Tooltip,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
  showTooltip,
} from '@codemirror/view';
import { Keymap, Notice, Platform, Scope, TFile, editorInfoField } from 'obsidian';
import type { KanbanSettings } from 'src/Settings';
import {
  type AiMessage,
  aiProfileKey,
  getAiHistoryTurns,
  getAiSystemPrompt,
  streamAi,
} from 'src/editorAiConnection';
import { t } from 'src/lang/helpers';
import type KanbanPlugin from 'src/main';

import { c } from '../helpers';
import { stateManagerField } from './dateWidget';

function getFile(state: EditorState) {
  return state.field(stateManagerField, false)?.file ?? state.field(editorInfoField, false)?.file;
}

function getSelectedText(state: EditorState) {
  return state.selection.ranges
    .filter((range) => !range.empty)
    .map(({ from, to }) => state.sliceDoc(from, to))
    .join('\n\n');
}

function conversationConnection(settings: KanbanSettings) {
  const key = aiProfileKey(settings);
  return JSON.stringify([
    key,
    key === 'ollama' ? settings['ai-ollama-url'] : settings['ai-api-url'],
    key === 'ollama' ? settings['ai-ollama-key-env'] : settings['ai-api-key-env'],
    settings['ai-request-headers']?.[key],
  ]);
}

const aiConfig = Facet.define<KanbanPlugin>();
const spinnerFrames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

class AiSpinner extends WidgetType {
  private stopTimers = new WeakMap<HTMLElement, () => void>();

  toDOM(view: EditorView) {
    const win = view.dom.win;
    const spinner = view.dom.ownerDocument.createElement('span');
    spinner.className = 'kanban-ai-spinner';
    spinner.setAttribute('role', 'img');
    spinner.setAttribute('aria-label', t('Generating…'));
    let frame = 0;
    spinner.dataset.frame = spinnerFrames[frame];
    const timer = win.setInterval(() => {
      frame = (frame + 1) % spinnerFrames.length;
      spinner.dataset.frame = spinnerFrames[frame];
    }, 80);
    this.stopTimers.set(spinner, () => win.clearInterval(timer));
    return spinner;
  }

  destroy(spinner: HTMLElement) {
    this.stopTimers.get(spinner)?.();
    this.stopTimers.delete(spinner);
  }
}

const spinner = Decoration.widget({ widget: new AiSpinner(), side: 1 });
type AiSession = { file: TFile; pos: number; createPrompt?: Tooltip['create'] };
const setAiSession = StateEffect.define<AiSession | null>();
const aiSession = StateField.define<AiSession | null>({
  create: () => null,
  update(value, transaction) {
    if (
      (value && value.file !== getFile(transaction.state)) ||
      transaction.state.facet(EditorState.readOnly)
    )
      return null;
    for (const effect of transaction.effects) {
      if (effect.is(setAiSession)) return effect.value;
    }
    return value && transaction.docChanged
      ? { ...value, pos: transaction.changes.mapPos(value.pos, 1) }
      : value;
  },
  provide: (field) => [
    showTooltip.from(field, (session) =>
      session?.createPrompt ? { pos: session.pos, create: session.createPrompt } : null
    ),
    EditorView.decorations.from(field, (session) =>
      session && !session.createPrompt
        ? Decoration.set([spinner.range(session.pos)])
        : Decoration.none
    ),
  ],
});

class AiPrompt {
  private form?: HTMLFormElement;
  private cancel?: () => void;
  private releaseScope?: () => void;
  private followUp = false;
  private selectedText = '';
  private conversation?: { file: TFile; connection: string; messages: AiMessage[] };

  constructor(private view: EditorView) {
    view.dom.addEventListener('focusin', this.onFocusIn);
    view.dom.addEventListener('focusout', this.onFocusOut);
    if (view.hasFocus) this.onFocusIn();
  }

  // Obsidian resolves the shortcut before CodeMirror sees the event.
  private onFocusIn = () => {
    if (this.releaseScope) return;
    const [plugin] = this.view.state.facet(aiConfig);
    if (!plugin) return;
    const { app } = plugin;
    const keymap = app.keymap as Keymap & { getWindowStack?: (win: Window) => { scope: Scope } };
    const scope = new Scope(keymap.getWindowStack?.(this.view.dom.win)?.scope ?? app.scope);
    scope.register(null, null, (event) => {
      if (event.isComposing || event.altKey || event.metaKey) return;
      if (!event.ctrlKey && !event.shiftKey && event.key === 'Escape' && this.closeAndFocus())
        return false;
      if (
        event.ctrlKey &&
        event.key.toLowerCase() === 'g' &&
        plugin.settings['editor-ai'] !== false &&
        this.open(plugin, event.shiftKey)
      )
        return false;
    });
    keymap.pushScope(scope);
    this.releaseScope = () => keymap.popScope(scope);
  };

  private onFocusOut = (event: FocusEvent) => {
    const target = event.relatedTarget as Node;
    if (!this.view.dom.contains(target) && !this.form?.contains(target)) this.popScope();
  };

  private popScope() {
    this.releaseScope?.();
    this.releaseScope = undefined;
  }

  private setPromptMode(form: HTMLFormElement, followUp: boolean) {
    this.followUp = followUp;
    this.selectedText = getSelectedText(this.view.state);
    const input = form.querySelector('textarea');
    const selectionHint = form.querySelector('small');
    if (!input || !selectionHint) return;
    const hint = t(followUp ? 'Ask a follow-up…' : 'Enter an AI prompt…');
    input.placeholder = `${hint}\n${t('Start with @note to attach the full note.')}`;
    input.setAttribute('aria-label', followUp ? t('Ask a follow-up…') : t('AI prompt'));
    selectionHint.hidden = !this.selectedText;
    return input;
  }

  private open(plugin: KanbanPlugin, followUp: boolean) {
    const file = getFile(this.view.state);
    if (!file?.parent || this.view.state.facet(EditorState.readOnly)) return false;
    if (this.cancel) return true;
    if (
      followUp &&
      (this.conversation?.file !== file ||
        this.conversation.connection !== conversationConnection(plugin.settings))
    ) {
      new Notice(t('There is no previous AI answer in this editor. Start with Ctrl+G.'));
      return true;
    }
    if (this.form) {
      this.setPromptMode(this.form, followUp)?.focus();
      return true;
    }

    const form = this.view.dom.ownerDocument.createElement('form');
    form.classList.add('kanban-ai-prompt', c('ignore-click-outside'));
    this.form = form;
    form.addEventListener('focusin', this.onFocusIn);
    form.addEventListener('focusout', this.onFocusOut);
    const input = form.createEl('textarea', { attr: { rows: '2' } });
    form.createEl('small', { text: t('Selected text will be attached.') });
    this.setPromptMode(form, followUp);
    const createPrompt: Tooltip['create'] = () => ({
      dom: form,
      offset: { x: 0, y: 6 },
      overlap: true,
    });
    form.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeAndFocus();
      } else if (event.target === input && event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        form.requestSubmit();
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const text = input.value.trim();
      const attachment = text.match(/^@(note|selection)(?:\s|$)/);
      const prompt = attachment ? text.slice(attachment[0].length).trimStart() : text;
      const { state } = this.view;
      const session = state.field(aiSession);
      if (!prompt || !session?.createPrompt || session.file !== getFile(state) || this.cancel)
        return;
      let request = prompt;
      const kind = attachment?.[1] ?? (this.selectedText ? 'selection' : undefined);
      if (kind) {
        const note = kind === 'note';
        const reference = note ? state.doc.toString() : this.selectedText || getSelectedText(state);
        if (!note && !reference) {
          new Notice(t('Select text in the editor before using @selection.'));
          return;
        }
        const source = note ? 'Obsidian Markdown note' : 'selected Obsidian Markdown text';
        request = `Use the following ${source} as reference for the user's request.\n\n<${kind}>\n${reference}\n</${kind}>\n\nUser request:\n${prompt}`;
      }
      const { settings } = plugin;
      const key = aiProfileKey(settings);
      const name = key === 'ollama' ? 'Ollama' : 'API';
      const connection = conversationConnection(settings);
      const previous = this.conversation;
      if (this.followUp && (previous?.file !== file || previous.connection !== connection)) {
        new Notice(t('There is no previous AI answer in this editor. Start with Ctrl+G.'));
        return;
      }
      const history = this.followUp ? previous?.messages ?? [] : [];
      const chunks: string[] = [];
      let stopped = false;
      let stopStream: (() => void) | undefined;
      this.cancel = () => {
        stopped = true;
        stopStream?.();
      };
      const finish = (error?: Error) => {
        if (stopped) return;
        if (file !== getFile(this.view.state)) {
          this.close();
          return;
        }
        if (!error && chunks.length) {
          // Store the typed request without its attachment.
          history.push(
            { role: 'user', content: prompt },
            { role: 'assistant', content: chunks.join('') }
          );
          this.conversation = { file, connection, messages: history };
          this.close();
          return;
        }
        this.cancel = undefined;
        const active = this.view.state.field(aiSession);
        if (active) {
          this.view.dispatch({ effects: setAiSession.of({ ...active, createPrompt }) });
        }
        this.showError(name, error ?? new Error(t('The AI returned no text.')));
      };
      try {
        this.view.focus();
        this.view.dispatch({ effects: setAiSession.of({ file, pos: session.pos }) });
        const systemPrompt = await getAiSystemPrompt(plugin.app.vault, settings);
        if (stopped) return;
        if (file !== getFile(this.view.state)) {
          this.close();
          return;
        }
        stopStream = streamAi(
          settings,
          request,
          (chunk) => {
            const { state } = this.view;
            const active = state.field(aiSession);
            if (!active || active.file !== getFile(state)) return;
            if (chunk) chunks.push(chunk);
            const { pos } = active;
            const changes = state.changes({ from: pos, insert: chunk });
            const follow = state.selection.main.empty && state.selection.main.head === pos;
            this.view.dispatch({
              changes,
              selection: follow
                ? state.selection
                    .map(changes)
                    .replaceRange(EditorSelection.cursor(changes.mapPos(pos, 1)))
                : undefined,
              scrollIntoView: follow && this.view.hasFocus,
              userEvent: 'input.ai',
            });
          },
          finish,
          { history: history.slice(-2 * getAiHistoryTurns(settings)), systemPrompt }
        );
      } catch (error) {
        finish(error);
      }
    });
    this.view.dispatch({
      effects: setAiSession.of({
        file,
        pos: this.view.state.selection.main.head,
        createPrompt,
      }),
    });
    input.focus({ preventScroll: true });
    return true;
  }

  update({ state }: ViewUpdate) {
    if (this.conversation && this.conversation.file !== getFile(state)) {
      this.conversation = undefined;
    }
    if (this.form && !state.field(aiSession, false)) this.reset();
  }

  private showError(name: string, error: Error) {
    new Notice(`${name} · ${error.message}`);
  }

  private close() {
    if (!this.form) return false;
    this.reset();
    this.view.dispatch({ effects: setAiSession.of(null) });
    return true;
  }

  private reset() {
    this.cancel?.();
    this.cancel = undefined;
    this.form = undefined;
    this.selectedText = '';
  }

  closeAndFocus() {
    if (!this.close()) return false;
    this.view.focus();
    return true;
  }

  destroy() {
    this.view.dom.removeEventListener('focusin', this.onFocusIn);
    this.view.dom.removeEventListener('focusout', this.onFocusOut);
    this.popScope();
    this.reset();
  }
}

const aiPromptPlugin = ViewPlugin.fromClass(AiPrompt);

export function stopEditorAi(view: EditorView) {
  view.plugin(aiPromptPlugin)?.closeAndFocus();
}

export function createAiEditorExtension(plugin: KanbanPlugin) {
  if (!Platform.isDesktopApp) return [];
  return [aiSession, aiPromptPlugin, aiConfig.of(plugin)];
}
