import update from 'immutability-helper';
import { Content, Link, List, Parent, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { ListItem } from 'mdast-util-from-markdown/lib';
import { toString } from 'mdast-util-to-string';
import { moment, stringifyYaml } from 'obsidian';
import { KanbanSettings } from 'src/Settings';
import { StateManager } from 'src/StateManager';
import { generateInstanceId } from 'src/components/helpers';
import {
  Board,
  BoardTemplate,
  Item,
  ItemData,
  ItemTemplate,
  Lane,
  LaneTemplate,
} from 'src/components/types';
import { laneTitleWithMaxItems } from 'src/helpers';
import { defaultSort } from 'src/helpers/util';
import { archiveHeadings, t } from 'src/lang/helpers';
import { visit } from 'unist-util-visit';

import { archiveString, completeString, settingsToCodeblock } from '../common';
import { gfmTaskListItem, gfmTaskListItemFromMarkdown } from '../extensions/taskList';
import { DateNode, FileNode, TimeNode, ValueNode } from '../extensions/types';
import {
  ContentBoundary,
  getNextOfType,
  getNodeContentBoundary,
  getPrevSibling,
  getStringFromBoundary,
} from '../helpers/ast';
import { hydrateItem, preprocessTitle } from '../helpers/hydrateBoard';
import {
  extractInlineFields,
  getTaskStatusDone,
  isDoneStatus,
  taskFields,
} from '../helpers/inlineMetadata';
import {
  addBlockId,
  dedentNewLines,
  executeDeletion,
  indentNewLines,
  markRangeForDeletion,
  parseLaneTitle,
  removeBlockId,
  replaceBrs,
  replaceNewLines,
} from '../helpers/parser';
import { getScheduleToken } from '../helpers/scheduleToken';
import { parseFragment } from '../parseMarkdown';

interface TaskItem extends ListItem {
  checkChar?: string;
}

function getLinkedDate(stateManager: StateManager, node: Link, content: string, offset: number) {
  // In @[date](path.md) the trigger belongs to the preceding text node.
  const trigger = stateManager.getSetting('date-trigger');
  const start = node.position.start.offset - offset - trigger.length;
  if (
    start < 0 ||
    (start > 0 && !/\s/.test(content[start - 1])) ||
    !content.startsWith(trigger, start) ||
    !node.url.endsWith('.md') ||
    node.url.includes('://')
  ) {
    return;
  }

  const label = toString(node);
  const parsed = moment(label, stateManager.getSetting('date-format'));
  const { unusedTokens, charsLeftOver } = parsed.parsingFlags();
  // Keep out-of-range dates explicit so they cannot become daily alarms.
  if (!unusedTokens.length && !charsLeftOver) return { start, label };
}

function getCardTaskProgress(stateManager: StateManager, data: ItemData) {
  const { fileAccessor } = data.metadata;
  const cache = stateManager.app.metadataCache;
  const file =
    fileAccessor && cache.getFirstLinkpathDest(fileAccessor.target, stateManager.file.path);
  const linkedItems = file && cache.getFileCache(file)?.listItems;
  const hasCardTasks = /\[[^\]\r\n]\]/.test(data.titleRaw);
  if (!linkedItems?.length && !hasCardTasks) return undefined;

  const done = getTaskStatusDone();
  const lines: number[] = [];
  let completed = 0;
  let total = 0;
  for (const { task, position } of linkedItems || []) {
    if (task === undefined) continue;
    total++;
    if (isDoneStatus(task, done)) completed++;
    else lines.push(position.start.line);
  }

  if (hasCardTasks) {
    const content = fromMarkdown(data.titleRaw, {
      extensions: [gfmTaskListItem],
      mdastExtensions: [gfmTaskListItemFromMarkdown],
    });
    visit(content, 'listItem', (node: TaskItem) => {
      if (node.checkChar === undefined) return;
      total++;
      if (isDoneStatus(node.checkChar, done)) completed++;
    });
  }

  if (!total) return undefined;
  return {
    completed,
    total,
    // A date-only edit needs to update the card even when counts and line numbers match.
    pendingLinkedTasks: lines.length
      ? { path: file.path, mtime: file.stat.mtime, lines }
      : undefined,
  };
}

export function listItemToItemData(stateManager: StateManager, md: string, item: TaskItem) {
  const moveTags = stateManager.getSetting('move-tags');
  const moveDates = stateManager.getSetting('move-dates');

  const startNode = item.children.first();
  const endNode = item.children.last();

  const start =
    startNode.type === 'paragraph'
      ? getNodeContentBoundary(startNode).start
      : startNode.position.start.offset;
  const end =
    endNode.type === 'paragraph'
      ? getNodeContentBoundary(endNode).end
      : endNode.position.end.offset;
  const itemBoundary: ContentBoundary = { start, end };

  let itemContent = getStringFromBoundary(md, itemBoundary);
  const colorMarker = /^%%kanban-color:(#[\da-f]{6})%%(?: |$)/i.exec(itemContent);
  if (colorMarker) {
    itemContent = itemContent.slice(colorMarker[0].length);
    itemBoundary.start += colorMarker[0].length;
  }

  const progressMarker = /^%%kanban-in-(progress|idle)(?::(circle|check|cross|braille))?%%(?: |$)/.exec(itemContent);
  if (progressMarker) {
    itemContent = itemContent.slice(progressMarker[0].length);
    itemBoundary.start += progressMarker[0].length;
  }

  if (itemContent === '[' + (item.checked ? item.checkChar : ' ') + ']') {
    itemContent = '';
  }

  let title = itemContent;
  let titleSearch = '';

  visit(
    item,
    ['text', 'wikilink', 'embedWikilink', 'image', 'inlineCode', 'code', 'hashtag'],
    (node: any, i, parent) => {
      if (node.type === 'hashtag') {
        if (!parent.children.first()?.value?.startsWith('```')) {
          titleSearch += ' #' + node.value;
        }
      } else {
        titleSearch += node.value || node.alt || '';
      }
    }
  );

  const itemData: ItemData = {
    backgroundColor: colorMarker?.[1],
    inProgress: progressMarker?.[1] === 'progress' && !item.checked,
    progressIcon: progressMarker?.[2] as ItemData['progressIcon'],
    titleRaw: removeBlockId(dedentNewLines(replaceBrs(itemContent))),
    blockId: undefined,
    title: '',
    titleSearch,
    titleSearchRaw: titleSearch,
    metadata: {
      dateStr: undefined,
      date: undefined,
      time: undefined,
      timeStr: undefined,
      tags: [],
      fileAccessor: undefined,
      file: undefined,
      fileMetadata: undefined,
      fileMetadataOrder: undefined,
    },
    checked: item.checked,
    checkChar: item.checked ? item.checkChar || ' ' : ' ',
  };

  visit(
    item,
    (node) => {
      return node.type !== 'paragraph';
    },
    (node, i, parent) => {
      const genericNode = node as ValueNode;

      if (genericNode.type === 'blockid') {
        itemData.blockId = genericNode.value;
        return true;
      }

      if (
        genericNode.type === 'hashtag' &&
        !(parent.children.first() as any)?.value?.startsWith('```')
      ) {
        if (!itemData.metadata.tags) {
          itemData.metadata.tags = [];
        }

        itemData.metadata.tags.push('#' + genericNode.value);

        if (moveTags) {
          title = markRangeForDeletion(title, {
            start: node.position.start.offset - itemBoundary.start,
            end: node.position.end.offset - itemBoundary.start,
          });
        }
        return true;
      }

      const isDate = genericNode.type === 'date' || genericNode.type === 'dateLink';
      const isTime = genericNode.type === 'time';
      const linkedDate =
        node.type === 'link' && getLinkedDate(stateManager, node, itemContent, itemBoundary.start);
      if (isDate || isTime || linkedDate) {
        const start = linkedDate ? linkedDate.start : node.position.start.offset - itemBoundary.start;
        const end = node.position.end.offset - itemBoundary.start;
        const token = getScheduleToken(itemContent, start, end);
        if (isTime) {
          itemData.metadata.timeStr = (genericNode as TimeNode).time;
          itemData.metadata.timeToken = token;
        } else {
          itemData.metadata.dateStr = linkedDate ? linkedDate.label : (genericNode as DateNode).date;
          itemData.metadata.dateToken = token;
        }
        if (moveDates) title = markRangeForDeletion(title, { start, end });
        return true;
      }

      if (genericNode.type === 'embedWikilink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        return true;
      }

      if (genericNode.type === 'wikilink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        itemData.metadata.fileMetadata = (genericNode as FileNode).fileMetadata;
        itemData.metadata.fileMetadataOrder = (genericNode as FileNode).fileMetadataOrder;
        return true;
      }

      if (genericNode.type === 'link' && (genericNode as FileNode).fileAccessor) {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        itemData.metadata.fileMetadata = (genericNode as FileNode).fileMetadata;
        itemData.metadata.fileMetadataOrder = (genericNode as FileNode).fileMetadataOrder;
        return true;
      }

      if (genericNode.type === 'embedLink') {
        itemData.metadata.fileAccessor = (genericNode as FileNode).fileAccessor;
        return true;
      }
    }
  );

  itemData.title = preprocessTitle(stateManager, dedentNewLines(executeDeletion(title)));

  const firstLineEnd = itemData.title.indexOf('\n');
  const inlineFields = extractInlineFields(itemData.title, true);

  if (inlineFields?.length) {
    const inlineMetadata = (itemData.metadata.inlineMetadata = inlineFields.reduce((acc, curr) => {
      if (!taskFields.has(curr.key)) acc.push(curr);
      else if (firstLineEnd <= 0 || curr.end < firstLineEnd) acc.push(curr);

      return acc;
    }, []));

    const moveTaskData = stateManager.getSetting('move-task-metadata');
    const moveMetadata = stateManager.getSetting('inline-metadata-position') !== 'body';

    if (moveTaskData || moveMetadata) {
      let title = itemData.title;
      for (const item of [...inlineMetadata].reverse()) {
        const isTask = taskFields.has(item.key);

        if (isTask && !moveTaskData) continue;
        if (!isTask && !moveMetadata) continue;

        title = title.slice(0, item.start) + title.slice(item.end);
      }

      itemData.title = title;
    }
  }

  itemData.metadata.tags?.sort(defaultSort);
  itemData.metadata.taskProgress = getCardTaskProgress(stateManager, itemData);

  return itemData;
}

function isArchiveLane(child: Content, children: Content[], currentIndex: number) {
  if (child.type !== 'heading' || !archiveHeadings.has(toString(child, { includeImageAlt: false }))) {
    return false;
  }

  const prev = getPrevSibling(children, currentIndex);

  return prev && prev.type === 'thematicBreak';
}

export function astToUnhydratedBoard(
  stateManager: StateManager,
  settings: KanbanSettings,
  frontmatter: Record<string, any>,
  root: Root,
  md: string
): Board {
  const lanes: Lane[] = [];
  const archive: Item[] = [];
  root.children.forEach((child, index) => {
    if (child.type === 'heading') {
      const isArchive = isArchiveLane(child, root.children, index);
      const headingBoundary = getNodeContentBoundary(child as Parent);
      const title = getStringFromBoundary(md, headingBoundary);

      let shouldMarkItemsComplete = false;

      const list = getNextOfType(root.children, index, 'list', (child) => {
        if (child.type === 'heading') return false;

        if (child.type === 'paragraph') {
          const childStr = toString(child);

          if (childStr.startsWith('%% kanban:settings')) {
            return false;
          }

          if (childStr === t('Complete')) {
            shouldMarkItemsComplete = true;
            return true;
          }
        }

        return true;
      });

      if (isArchive) {
        if (!list) return;
        archive.push(
          ...(list as List).children.map((listItem) => {
            return {
              ...ItemTemplate,
              id: generateInstanceId(),
              data: listItemToItemData(stateManager, md, listItem),
            };
          })
        );

        return;
      }

      if (!list) {
        lanes.push({
          ...LaneTemplate,
          children: [],
          id: generateInstanceId(),
          data: {
            ...parseLaneTitle(title),
            shouldMarkItemsComplete,
          },
        });
      } else {
        lanes.push({
          ...LaneTemplate,
          children: (list as List).children.map((listItem) => {
            const data = listItemToItemData(stateManager, md, listItem);
            return {
              ...ItemTemplate,
              id: generateInstanceId(),
              data,
            };
          }),
          id: generateInstanceId(),
          data: {
            ...parseLaneTitle(title),
            shouldMarkItemsComplete,
          },
        });
      }
    }
  });

  return {
    ...BoardTemplate,
    id: stateManager.file.path,
    children: lanes,
    data: {
      settings,
      frontmatter,
      archive,
      isSearching: false,
      errors: [],
    },
  };
}

export function updateItemContent(stateManager: StateManager, oldItem: Item, newContent: string) {
  const md = `- [${oldItem.data.checkChar}] ${addBlockId(indentNewLines(newContent), oldItem)}`;

  const ast = parseFragment(stateManager, md);
  const itemData = listItemToItemData(stateManager, md, (ast.children[0] as List).children[0]);
  itemData.backgroundColor = oldItem.data.backgroundColor;
  itemData.inProgress = oldItem.data.inProgress;
  itemData.progressIcon = oldItem.data.progressIcon;
  const newItem = update(oldItem, {
    data: {
      $set: itemData,
    },
  });

  try {
    hydrateItem(stateManager, newItem);
  } catch (e) {
    console.error(e);
  }

  return newItem;
}

export function newItem(
  stateManager: StateManager,
  newContent: string,
  checkChar: string,
  forceEdit?: boolean
) {
  const md = `- [${checkChar}] ${indentNewLines(newContent)}`;
  const ast = parseFragment(stateManager, md);
  const itemData = listItemToItemData(stateManager, md, (ast.children[0] as List).children[0]);

  itemData.forceEditMode = !!forceEdit;

  const newItem: Item = {
    ...ItemTemplate,
    id: generateInstanceId(),
    data: itemData,
  };

  try {
    hydrateItem(stateManager, newItem);
  } catch (e) {
    console.error(e);
  }

  return newItem;
}

export function reparseBoard(stateManager: StateManager, board: Board) {
  try {
    return update(board, {
      children: {
        $set: board.children.map((lane) => {
          return update(lane, {
            children: {
              $set: lane.children.map((item) => {
                return updateItemContent(stateManager, item, item.data.titleRaw);
              }),
            },
          });
        }),
      },
    });
  } catch (e) {
    stateManager.setError(e);
    throw e;
  }
}

function itemToMd(item: Item) {
  const color = item.data.backgroundColor;
  const marker = color ? `%%kanban-color:${color}%% ` : '';
  const active = item.data.inProgress && !item.data.checked;
  const icon = item.data.progressIcon;
  const progress = active || icon
    ? `%%kanban-in-${active ? 'progress' : 'idle'}${icon ? ':' + icon : ''}%% `
    : '';
  return `- [${item.data.checkChar}] ${marker}${progress}${addBlockId(indentNewLines(item.data.titleRaw), item)}`;
}

function laneToMd(lane: Lane) {
  const lines: string[] = [];

  lines.push(`## ${replaceNewLines(laneTitleWithMaxItems(lane.data.title, lane.data.maxItems))}`);

  lines.push('');

  if (lane.data.shouldMarkItemsComplete) {
    lines.push(completeString);
  }

  lane.children.forEach((item) => {
    lines.push(itemToMd(item));
  });

  lines.push('');
  lines.push('');
  lines.push('');

  return lines.join('\n');
}

function archiveToMd(archive: Item[]) {
  if (archive.length) {
    const lines: string[] = [archiveString, '', `## ${t('Archive')}`, ''];

    archive.forEach((item) => {
      lines.push(itemToMd(item));
    });

    return lines.join('\n');
  }

  return '';
}

export function boardToMd(board: Board) {
  const lanes = board.children.reduce((md, lane) => {
    return md + laneToMd(lane);
  }, '');

  const frontmatter = ['---', '', stringifyYaml(board.data.frontmatter), '---', '', ''].join('\n');

  return frontmatter + lanes + archiveToMd(board.data.archive) + settingsToCodeblock(board);
}
