export interface ScheduleToken {
  token: string;
  occurrence: number;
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
