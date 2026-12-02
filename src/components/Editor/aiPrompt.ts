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
import { Keymap, Notice, Platform, Scope, editorInfoField } from 'obsidian';
import type { KanbanSettings } from 'src/Settings';
import { streamAi } from 'src/editorAiConnection';
import { t } from 'src/lang/helpers';
import type KanbanPlugin from 'src/main';

import { c } from '../helpers';
import { stateManagerField } from './dateWidget';

function getFile(state: EditorState) {
  return state.field(stateManagerField, false)?.file ?? state.field(editorInfoField, false)?.file;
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
type AiSession = { pos: number; createPrompt?: Tooltip['create'] };
const setAiSession = StateEffect.define<AiSession | null>();
const aiSession = StateField.define<AiSession | null>({
  create: () => null,
  update(value, transaction) {
    if (
      getFile(transaction.startState) !== getFile(transaction.state) ||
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

  constructor(private view: EditorView) {
    view.dom.addEventListener('focusin', this.onFocusIn);
    view.dom.addEventListener('focusout', this.onFocusOut);
    if (view.hasFocus) this.onFocusIn();
  }

  // Obsidian resolves Ctrl+G before CodeMirror sees the event.
  private onFocusIn = () => {
    if (this.releaseScope) return;
    const [plugin] = this.view.state.facet(aiConfig);
    if (!plugin) return;
    const { app } = plugin;
    const keymap = app.keymap as Keymap & { getWindowStack?: (win: Window) => { scope: Scope } };
    const scope = new Scope(keymap.getWindowStack?.(this.view.dom.win)?.scope ?? app.scope);
    scope.register(null, null, (event) => {
      if (event.isComposing || event.altKey || event.metaKey || event.shiftKey) return;
      if (!event.ctrlKey && event.key === 'Escape' && this.closeAndFocus()) return false;
      if (
        event.ctrlKey &&
        event.key.toLowerCase() === 'g' &&
        plugin.settings['editor-ai'] !== false &&
        this.open(plugin.settings)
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

  private open(settings: KanbanSettings) {
    if (this.form) {
      if (!this.cancel) this.form.querySelector('textarea')?.focus();
      return true;
    }
    const file = getFile(this.view.state);
    if (!file?.parent || this.view.state.facet(EditorState.readOnly)) return false;

    const name = settings['ai-connection'] === 'ollama' ? 'Ollama' : 'API';
    const form = this.view.dom.ownerDocument.createElement('form');
    form.classList.add('kanban-ai-prompt', c('ignore-click-outside'));
    this.form = form;
    form.addEventListener('focusin', this.onFocusIn);
    form.addEventListener('focusout', this.onFocusOut);
    const input = form.createEl('textarea', {
      attr: { rows: '2', placeholder: t('Enter an AI prompt…'), 'aria-label': t('AI prompt') },
    });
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
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const prompt = input.value.trim();
      const session = this.view.state.field(aiSession);
      if (!prompt || !session?.createPrompt || this.cancel) return;
      try {
        let wroteText = false;
        this.cancel = streamAi(
          settings,
          prompt,
          (chunk) => {
            const { state } = this.view;
            const active = state.field(aiSession);
            if (!active) return;
            wroteText = true;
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
          (error) => {
            if (!error && wroteText) {
              this.close();
              return;
            }
            this.cancel = undefined;
            const active = this.view.state.field(aiSession);
            if (active) {
              this.view.dispatch({ effects: setAiSession.of({ pos: active.pos, createPrompt }) });
            }
            this.showError(name, error ?? new Error(t('The AI returned no text.')));
          }
        );
        this.view.focus();
        this.view.dispatch({ effects: setAiSession.of({ pos: session.pos }) });
      } catch (error) {
        this.showError(name, error);
      }
    });
    this.view.dispatch({
      effects: setAiSession.of({
        pos: this.view.state.selection.main.head,
        createPrompt,
      }),
    });
    input.focus({ preventScroll: true });
    return true;
  }

  update({ state }: ViewUpdate) {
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
