import type { EditorView } from '@codemirror/view';
import {
  App,
  Editor,
  EditorPosition,
  EditorSuggest,
  EditorSuggestContext,
  EditorSuggestTriggerInfo,
  TFile,
  moment,
} from 'obsidian';

import KanbanPlugin from '../../main';
import { scheduleEdit } from '../../parsers/helpers/scheduleToken';
import { getNoteScheduleSettings } from '../../settingHelpers';
import { buildTimeArray } from '../Item/helpers';
import { c } from '../helpers';
import { constructDatePicker, toNextMonth, toPreviousMonth, wrapDate } from './datepicker';
import { Instance } from './flatpickr/types/instance';
import { isScheduleExcluded } from './noteSchedule';

function getEditorSettings(plugin: KanbanPlugin, file: TFile) {
  const board = plugin.getStateManager(file);
  if (board) return board;
  if (file?.extension === 'md') return getNoteScheduleSettings(plugin.app, plugin.settings);
}

function applySchedule(context: EditorSuggestContext, trigger: string, value: string) {
  const { editor, start, end } = context;
  const line = start.line;
  const edit = scheduleEdit(editor.getLine(line), start.ch, end.ch, trigger, value);
  if (!edit) return;
  editor.replaceRange(edit.text, { line, ch: edit.from }, { line, ch: edit.to });
  editor.setCursor({ line, ch: edit.from + edit.text.length });
  editor.focus();
}

function canSuggest(editor: Editor & { cm?: EditorView }, cursor: EditorPosition, ch: number) {
  if (ch < 0 || (ch > 0 && !/\s/.test(editor.getLine(cursor.line)[ch - 1]))) return false;
  const state = editor.cm?.state;
  return !state || !isScheduleExcluded(state, editor.posToOffset({ line: cursor.line, ch }));
}

export function matchTimeTrigger(timeTrigger: string, editor: Editor, cursor: EditorPosition) {
  const text = editor.getLine(cursor.line).slice(0, cursor.ch);
  const start = text.lastIndexOf(timeTrigger);
  if (start < 0) return null;
  const query = text.slice(start + timeTrigger.length).replace(/^\{/, '');
  if (/[{}]/.test(query) || !canSuggest(editor, cursor, start)) return null;
  return { start, query };
}

export function matchDateTrigger(dateTrigger: string, editor: Editor, cursor: EditorPosition) {
  const line = editor.getLine(cursor.line);
  const ch = cursor.ch - dateTrigger.length;
  return (
    line.startsWith(dateTrigger, ch) && line[cursor.ch] !== '[' && canSuggest(editor, cursor, ch)
  );
}

export class DateSuggest extends EditorSuggest<[]> {
  plugin: KanbanPlugin;
  app: App;

  get settings() {
    return this.context ? getEditorSettings(this.plugin, this.context.file) : null;
  }

  constructor(app: App, plugin: KanbanPlugin) {
    super(app);

    this.app = app;
    this.plugin = plugin;

    [...(this.scope as any).keys].forEach((k: any) => this.scope.unregister(k));

    this.suggestEl.addClass(c('date-suggest'));

    const move = (dir: 'up' | 'right' | 'down' | 'left') => {
      const { datepicker } = this;
      if (!datepicker) return;

      const currentDate = moment(datepicker.selectedDates[0] || new Date());
      let nextDate: Date;

      if (dir === 'right') {
        if (currentDate.weekday() === 6) {
          nextDate = toNextMonth(currentDate).toDate();
        } else {
          nextDate = currentDate.add(1, 'day').toDate();
        }
      } else if (dir === 'left') {
        if (currentDate.weekday() === 0) {
          nextDate = toPreviousMonth(currentDate).toDate();
        } else {
          nextDate = currentDate.subtract(1, 'day').toDate();
        }
      } else if (dir === 'up') {
        nextDate = currentDate.subtract(1, 'week').toDate();
      } else if (dir === 'down') {
        nextDate = currentDate.add(1, 'week').toDate();
      }

      if (nextDate) {
        datepicker.setDate(nextDate, false);
        return false;
      }
    };

    this.scope.register([], 'ArrowLeft', () => move('left'));
    this.scope.register([], 'ArrowRight', () => move('right'));
    this.scope.register([], 'ArrowDown', () => move('down'));
    this.scope.register([], 'ArrowUp', () => move('up'));

    this.scope.register([], 'Enter', () => {
      this.chooseDate(this.datepicker?.selectedDates[0] ?? new Date());
      return false;
    });

    this.scope.register([], 'Escape', () => {
      this.close();
      return false;
    });
  }

  private chooseDate(date: Date) {
    const { context, settings } = this;
    if (!context || !settings || !date) return;
    applySchedule(context, settings.getSetting('date-trigger'), wrapDate(settings, date));
    this.close();
  }

  getSuggestions(): [] {
    return [];
  }

  suggestEl: HTMLElement;
  renderSuggestion(): void {}
  selectSuggestion(): void {}

  datepicker: Instance = null;
  showSuggestions() {
    const { datepicker, suggestEl, settings } = this;
    if (!datepicker && settings) {
      suggestEl.empty();
      suggestEl.addClasses([c('date-picker'), c('ignore-click-outside')]);
      constructDatePicker(
        settings,
        suggestEl,
        (date) => this.chooseDate(date),
        (picker) => {
          this.datepicker = picker;
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore
          this.updatePosition(true);
        }
      );
    }
  }

  onTrigger(cursor: EditorPosition, editor: Editor, file: TFile): EditorSuggestTriggerInfo | null {
    const settings = getEditorSettings(this.plugin, file);
    if (!settings) return null;

    const dateTrigger = settings.getSetting('date-trigger');
    if (!matchDateTrigger(dateTrigger, editor, cursor)) return null;
    const start = cursor.ch - dateTrigger.length;
    const timeTrigger = settings.getSetting('time-trigger');
    if (
      timeTrigger.length > dateTrigger.length &&
      editor.getLine(cursor.line).startsWith(timeTrigger, start)
    ) {
      return null;
    }

    return {
      start: { line: cursor.line, ch: start },
      end: cursor,
      query: dateTrigger,
    };
  }

  close() {
    super.close();

    if (this.datepicker) {
      this.datepicker.destroy();
      this.datepicker = null;
    }
    this.suggestEl.empty();
  }
}

export class TimeSuggest extends EditorSuggest<string> {
  plugin: KanbanPlugin;
  private times: string[] = [];
  private format: string;
  private locale: string;

  constructor(app: App, plugin: KanbanPlugin) {
    super(app);
    this.app = app;
    this.plugin = plugin;
  }

  onTrigger(cursor: EditorPosition, editor: Editor, file: TFile): EditorSuggestTriggerInfo {
    const settings = getEditorSettings(this.plugin, file);
    if (!settings) return null;

    const timeTrigger = settings.getSetting('time-trigger');
    const match = matchTimeTrigger(timeTrigger, editor, cursor);
    if (!match) return null;

    const format = settings.getSetting('time-format');
    const locale = moment.locale();
    if (this.format !== format || this.locale !== locale) {
      this.times = buildTimeArray(settings);
      this.format = format;
      this.locale = locale;
    }
    if (!this.times.some((time) => this.matches(time, match.query))) return null;

    return {
      start: { line: cursor.line, ch: match.start },
      end: cursor,
      query: match.query,
    };
  }

  private matches(time: string, query: string) {
    return time.startsWith(query) || time.startsWith('0' + query);
  }

  getSuggestions(context: EditorSuggestContext) {
    return this.times.filter((time) => this.matches(time, context.query));
  }

  renderSuggestion(value: string, el: HTMLElement): void {
    if (value.endsWith('00')) {
      el.createEl('strong', { text: value });
    } else {
      el.setText(value);
    }
  }

  selectSuggestion(value: string): void {
    const { context, plugin } = this;
    if (!context) return;
    const settings = getEditorSettings(plugin, context.file);
    if (!settings) return;
    applySchedule(context, settings.getSetting('time-trigger'), `{${value}}`);
  }
}
