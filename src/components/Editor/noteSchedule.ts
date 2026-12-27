import { syntaxTree } from '@codemirror/language';
import { EditorState, Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { Keymap, MarkdownView, editorInfoField, editorLivePreviewField, moment } from 'obsidian';
import type KanbanPlugin from 'src/main';
import { frontmatterKey } from 'src/parsers/common';
import { ScheduleTag, scheduleGroups, scheduleTags } from 'src/parsers/helpers/scheduleToken';
import { defaultDateColors, getNoteScheduleSettings } from 'src/settingHelpers';

import { c, getDateColorFn } from '../helpers';
import { DateColor } from '../types';
import { stateManagerField } from './dateWidget';

interface Badge extends ScheduleTag {
  when: moment.Moment;
  label: string;
  color: DateColor | null;
}

function noteSchedules(plugin: KanbanPlugin) {
  const { getSetting } = getNoteScheduleSettings(plugin.app, plugin.settings);
  const dateTrigger = getSetting('date-trigger');
  const timeTrigger = getSetting('time-trigger');
  const dateFormat = getSetting('date-format');
  const timeFormat = getSetting('time-format');
  const displayFormat = getSetting('date-display-format') || dateFormat;
  const getColor = getDateColorFn(getSetting('date-colors') ?? defaultDateColors);

  function badges(text: string, skip?: (offset: number) => boolean, preceding?: Badge) {
    const result: Badge[] = [];
    if (!text.includes(dateTrigger) && !text.includes(timeTrigger)) return result;

    for (const tag of scheduleTags(text, [dateTrigger], [timeTrigger])) {
      if (skip?.(tag.from)) continue;
      const isDate = tag.type === 'date';
      const value = moment(tag.value, isDate ? dateFormat : timeFormat, true);
      if (!value.isValid()) continue;

      result.push({
        ...tag,
        when: value,
        label: value.format(isDate ? displayFormat : timeFormat),
        color: getColor(value),
      });
    }
    for (const { date, times } of scheduleGroups(text, result, preceding)) {
      if (!date || !times.length) continue;
      const day = date.when;
      for (const time of times) {
        time.when.set({ year: day.year(), month: day.month(), date: day.date() });
        time.color = getColor(time.when);
      }
      date.color = times[0].color;
    }
    return result;
  }

  return { badges, dateTrigger, timeTrigger };
}

type NoteSchedules = ReturnType<typeof noteSchedules>;

function renderBadge(doc: Document, badge: Badge, link?: HTMLAnchorElement) {
  const span = doc.createElement('span');
  span.classList.add(c('date'), c('note-schedule'));
  if (badge.color?.color) span.style.setProperty('--date-color', badge.color.color);
  if (badge.color?.backgroundColor) {
    span.classList.add('has-background');
    span.style.setProperty('--date-background-color', badge.color.backgroundColor);
  }
  const label = link ?? doc.createElement('span');
  label.textContent = badge.label;
  span.appendChild(label);
  return span;
}

class NoteScheduleWidget extends WidgetType {
  constructor(private badge: Badge) {
    super();
  }

  eq(other: NoteScheduleWidget) {
    const a = this.badge;
    const b = other.badge;
    return a.label === b.label && a.link === b.link && a.color === b.color;
  }

  toDOM(view: EditorView) {
    const doc = view.dom.ownerDocument;
    const info = view.state.field(editorInfoField, false);
    const path = this.badge.link;
    if (path && info?.file) {
      const link = doc.createElement('a');
      link.className = 'internal-link';
      link.dataset.href = path;
      link.setAttribute('href', '#');
      link.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        info.app.workspace.openLinkText(path, info.file.path, Keymap.isModEvent(event));
      };
      return renderBadge(doc, this.badge, link);
    }
    const span = renderBadge(doc, this.badge);
    span.onclick = () => {
      view.dispatch({ selection: { anchor: view.posAtDOM(span) + 1 } });
      view.focus();
    };
    return span;
  }
}

export function isScheduleExcluded(state: EditorState, offset: number) {
  const node = syntaxTree(state).resolveInner(offset, 1);
  return /code|frontmatter|comment|math|url|link/i.test(node.name);
}

function livePreview(view: EditorView, schedules: NoteSchedules) {
  const { state } = view;
  if (!state.field(editorLivePreviewField, false) || state.field(stateManagerField, false)) {
    return Decoration.none;
  }

  const ranges = [];
  let lastLine = 0;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = state.doc.lineAt(pos);
      pos = line.to + 1;
      if (line.number === lastLine) continue;
      lastLine = line.number;
      const badges = schedules.badges(line.text, (offset) =>
        isScheduleExcluded(state, line.from + offset)
      );
      for (const badge of badges) {
        const start = line.from + badge.from;
        const end = line.from + badge.to;
        if (state.selection.ranges.some((r) => r.from < end && r.to > start)) continue;
        const widget = new NoteScheduleWidget(badge);
        ranges.push(Decoration.replace({ widget }).range(start, end));
      }
    }
  }
  return Decoration.set(ranges);
}

function noteExtension(schedules: NoteSchedules) {
  return ViewPlugin.define(
    (view) => ({
      decorations: livePreview(view, schedules),
      update(update) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          syntaxTree(update.startState) !== syntaxTree(update.state) ||
          update.startState.field(editorLivePreviewField, false) !==
            update.state.field(editorLivePreviewField, false)
        ) {
          this.decorations = livePreview(update.view, schedules);
        }
      },
    }),
    { decorations: (plugin) => plugin.decorations }
  );
}

function readingView(el: HTMLElement, schedules: NoteSchedules) {
  const doc = el.ownerDocument;
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const replacements: { node: Text; badges: Badge[]; link?: HTMLAnchorElement }[] = [];
  let linkedDate: { anchor: HTMLAnchorElement; badge: Badge } | undefined;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.data.includes(schedules.dateTrigger) && !node.data.includes(schedules.timeTrigger)) {
      continue;
    }
    if (
      node.parentElement?.closest(
        'code, pre, a, script, style, textarea, .math, .frontmatter, .kanban-plugin__date'
      )
    ) {
      continue;
    }
    const next = node.nextSibling;
    // Obsidian has already rendered daily-note links. Reuse the anchor and its original target.
    const link =
      node.data.endsWith(schedules.dateTrigger) &&
      next?.instanceOf(HTMLAnchorElement) &&
      next.hasClass('internal-link')
        ? next
        : undefined;
    const text = link ? node.data + '[[' + link.textContent + ']]' : node.data;
    const preceding = linkedDate?.anchor.nextSibling === node ? linkedDate.badge : undefined;
    const badges = schedules.badges(text, undefined, preceding);
    if (!badges.length) continue;
    replacements.push({ node, badges, link });
    const last = badges[badges.length - 1];
    if (link && last.to > node.length) {
      linkedDate = { anchor: link, badge: last };
    }
  }
  // Finish pairing dates and times before replacing nodes or moving anchors.
  for (const { node, badges, link } of replacements) {
    const fragment = doc.createDocumentFragment();
    let offset = 0;
    for (const badge of badges) {
      fragment.append(node.data.slice(offset, badge.from));
      fragment.append(renderBadge(doc, badge, badge.to > node.length ? link : undefined));
      offset = badge.to;
    }
    fragment.append(node.data.slice(offset));
    node.replaceWith(fragment);
  }
}

export function registerNoteSchedules(plugin: KanbanPlugin) {
  let schedules = noteSchedules(plugin);
  const extensions: Extension[] = [noteExtension(schedules)];
  plugin.registerEditorExtension(extensions);
  plugin.registerMarkdownPostProcessor((el, ctx) => {
    if (ctx.frontmatter?.[frontmatterKey] || el.closest('.kanban-plugin__markdown-preview-view')) {
      return;
    }
    readingView(el, schedules);
  });

  return () => {
    schedules = noteSchedules(plugin);
    extensions[0] = noteExtension(schedules);
    plugin.app.workspace.updateOptions();
    for (const leaf of plugin.app.workspace.getLeavesOfType('markdown')) {
      if (leaf.view instanceof MarkdownView && leaf.view.getMode() === 'preview') {
        leaf.view.previewMode.rerender(true);
      }
    }
  };
}
