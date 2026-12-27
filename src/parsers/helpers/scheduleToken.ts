export interface ScheduleToken {
  token: string;
  occurrence: number;
}

export interface ScheduleTag {
  from: number;
  to: number;
  type: 'date' | 'time';
  value: string;
  link?: string;
}

// A suggestion can be selected with the cursor before or inside an existing value.
export function scheduleEdit(
  line: string,
  from: number,
  to: number,
  trigger: string,
  value: string
) {
  const start = from + trigger.length;
  if (!line.startsWith(trigger, from) || to < start || to > line.length) return;
  const existing = line.slice(start).match(/^\{[^{}]*\}/);
  if (existing) to = start + existing[0].length;
  const space = /\s/.test(line.charAt(to)) || (existing && to < line.length) ? '' : ' ';
  return { from: start, to, text: value + space };
}

export function* scheduleTags(
  text: string,
  dateTriggers: string[],
  timeTriggers: string[]
): IterableIterator<ScheduleTag> {
  const tags =
    /(^|\s)([^\s{[]+)(?:\{([^{}\r\n]+)\}|\[\[([^[\]\r\n]+)\]\]|\[([^[\]\r\n]+)\]\(([^)\r\n]+\.md)\))/g;
  let match: RegExpExecArray;
  while ((match = tags.exec(text))) {
    const [, space, trigger, plain, wiki, label, path] = match;
    const range = { from: match.index + space.length, to: tags.lastIndex };
    if (dateTriggers.includes(trigger)) {
      let link = wiki;
      if (path) {
        try {
          link = decodeURIComponent(path);
        } catch {
          continue;
        }
        if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(link)) continue;
      }
      yield { ...range, type: 'date', value: plain || wiki || label, link };
    } else if (timeTriggers.includes(trigger) && plain) {
      yield { ...range, type: 'time', value: plain };
    }
  }
}

// Leading times belong to the first date on their line. Later dates start new groups.
export function* scheduleGroups<T extends ScheduleTag>(
  text: string,
  tags: Iterable<T>,
  preceding?: T
) {
  let date = preceding;
  let times: T[] = [];
  let end = 0;
  for (const tag of tags) {
    if ((date && tag.type === 'date') || text.slice(end, tag.from).includes('\n')) {
      if (date || times.length) yield { date, times };
      date = undefined;
      times = [];
    }
    if (tag.type === 'date') date = tag;
    else times.push(tag);
    end = tag.to;
  }
  if (date || times.length) yield { date, times };
}

export function getTaskSchedules(line: string, dateTriggers: string[], timeTriggers: string[]) {
  // Ignore comments and inline code, including code delimited by multiple backticks.
  const text = line.replace(/(`+)(?!`).*?[^`]\1(?!`)|%%.*?(?:%%|$)|<!--.*?(?:-->|$)/g, ' ');
  return scheduleGroups(text, scheduleTags(text, dateTriggers, timeTriggers));
}

// Line indentation and block IDs can change when converting Markdown to the editable title.
export function getScheduleToken(content: string, start: number, end: number): ScheduleToken {
  const token = content.slice(start, end);
  return { token, occurrence: content.slice(0, start).split(token).length - 1 };
}

export function replaceScheduleToken(title: string, target: ScheduleToken, replacement: string) {
  let start = -1;
  for (let i = 0; i <= target.occurrence; i++) {
    start = title.indexOf(target.token, start + 1);
    if (start < 0) return title;
  }
  const end = start + target.token.length;
  if (!replacement && title[start - 1] === ' ') start--;
  return (title.slice(0, start) + replacement + title.slice(end)).trim();
}
