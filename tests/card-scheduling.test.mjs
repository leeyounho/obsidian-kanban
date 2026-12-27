import assert from 'node:assert/strict';
import test from 'node:test';

import { selectCardAlarm } from '../src/cardAlarm.ts';
import {
  getScheduleToken,
  getTaskSchedules,
  replaceScheduleToken,
  scheduleEdit,
  scheduleGroups,
  scheduleTags,
} from '../src/parsers/helpers/scheduleToken.ts';

const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).getTime();

function read(line, dates = ['@'], times = ['@@']) {
  return Array.from(getTaskSchedules(line, dates, times), (group) => ({
    date: group.date?.value,
    times: group.times.map((time) => time.value),
  }));
}

test('editing a tag replaces one complete value and preserves the rest of the line', () => {
  const edit = (line, trigger, query, value) => {
    const start = line.indexOf(trigger);
    const result = scheduleEdit(line, start, start + trigger.length + query.length, trigger, value);
    return line.slice(0, result.from) + result.text + line.slice(result.to);
  };
  assert.equal(edit('회의 @{2027-01-24} 예정', '@', '', '{2027-02-01}'), '회의 @{2027-02-01} 예정');
  assert.equal(edit('@@{12:00} 예정', '@@', '', '{15:00}'), '@@{15:00} 예정');
  assert.equal(edit('@@{12:00}, 다음', '@@', '', '{15:00}'), '@@{15:00}, 다음');
  assert.equal(edit('@@{12:00 PM} @@{09:00}', '@@', '{1', '{3:00 PM}'), '@@{3:00 PM} @@{09:00}');
  assert.equal(edit('회의 @@15', '@@', '15', '{15:00}'), '회의 @@{15:00} ');
  assert.equal(edit('회의 @ 예정', '@', '', '[[2027-01-24]]'), '회의 @[[2027-01-24]] 예정');
  assert.equal(scheduleEdit('changed', 0, 1, '@', '{2027-01-24}'), undefined);
});

test('note preview replaces only the tag ranges and retains daily-note destinations', () => {
  const text = '📌 @{2027-01-24} @@{18:15}\n@[[2027-01-25]] @[2027-01-26](Daily%20Notes/26.md)';
  const tags = Array.from(scheduleTags(text, ['@'], ['@@']));
  assert.deepEqual(
    tags.map(({ from, to, type, link }) => [text.slice(from, to), type, link]),
    [
      ['@{2027-01-24}', 'date', undefined],
      ['@@{18:15}', 'time', undefined],
      ['@[[2027-01-25]]', 'date', '2027-01-25'],
      ['@[2027-01-26](Daily%20Notes/26.md)', 'date', 'Daily Notes/26.md'],
    ]
  );
});

test('note preview leaves unrelated text, external links and broken tags untouched', () => {
  const text =
    'user@{2027-01-24} @{2027-\n01-24} @[2027-01-24](https://example.org/24.md) @[x](%ZZ.md)';
  assert.deepEqual(Array.from(scheduleTags(text, ['@'], ['@@'])), []);
});

test('a time on another line does not change the preceding date badge', () => {
  const text = '@{2027-01-24}\n@@{15:00}';
  const groups = Array.from(scheduleGroups(text, scheduleTags(text, ['@'], ['@@'])));
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].times, []);
  assert.equal(groups[1].date, undefined);
});

test('linked tasks use only explicit Kanban dates and times', () => {
  assert.deepEqual(
    read('- [ ] 2026-12-27 📅 2026-12-28 ⏳2026-12-29 [due:: 2026-12-30] [[2026-12-31]] 12:30'),
    []
  );
  assert.deepEqual(read('- [ ] user@{2026-12-27} `@{2026-12-28} @@{14:00}`'), []);
  assert.deepEqual(read('- [ ] Review @@{15:05}'), [{ date: undefined, times: ['15:05'] }]);
  assert.deepEqual(read('- [ ] Review 📅 2026-12-27 @{2026-12-28} @@{15:05}'), [
    { date: '2026-12-28', times: ['15:05'] },
  ]);
});

test('linked tasks recognize daily-note links, time before date and custom triggers', () => {
  assert.deepEqual(
    read('- [ ] @@{오후 3:05} @[[2026-12-28]] @[2026-12-29](Daily%20Notes/2026-12-29.md)'),
    [
      { date: '2026-12-28', times: ['오후 3:05'] },
      { date: '2026-12-29', times: [] },
    ]
  );
  assert.deepEqual(read('- [ ] +{28.12.2026} ++{09:00}', ['@', '+'], ['@@', '++']), [
    { date: '28.12.2026', times: ['09:00'] },
  ]);
});

test('each task date keeps its own times, even after a broken tag', () => {
  const line = '- [ ] @{broken @{2026-12-28} @@{10:00} @@{13:30} then @{2027-01-24} @@{23:45}';
  assert.deepEqual(read(line), [
    { date: '2026-12-28', times: ['10:00', '13:30'] },
    { date: '2027-01-24', times: ['23:45'] },
  ]);
});

test('hidden comments and code examples cannot supply a linked task schedule', () => {
  const line =
    '- [ ] %% @{2026-12-27} %% `` sample ` @{2026-12-27} ` `` <!-- @@{02:00} --> @{2027-01-24}';
  assert.deepEqual(read(line), [{ date: '2027-01-24', times: [] }]);
});

test('an open time-only card follows local dates across the year boundary', () => {
  const card = {
    boardPath: 'Daily.md',
    cardId: 'A',
    scheduledTime: at(30, 15, 0),
    dailyClock: [15, 0, 0, 0],
    leadTimes: [0],
    pending: new Map(),
  };
  for (const day of [31, 32]) {
    const due = at(day, 15, 0);
    const check = { ...card, since: due - 3000, now: due + 2000 };
    const alarm = selectCardAlarm(check);
    assert.equal(alarm.at, due);
    assert.equal(alarm.newlyDue, true);
    assert.equal(selectCardAlarm({ ...check, dailyClock: undefined }), undefined);
    assert.equal(selectCardAlarm({ ...check, since: check.now, now: due + 7000 }), undefined);
    card.pending = new Map([[alarm.key, 'still visible']]);
  }
});

test('removing any supported date syntax leaves the time and unrelated links intact', () => {
  for (const date of [
    '@{2099-10-20}',
    '@[[2099-10-20]]',
    '@[2099-10-20](Daily%20Notes/2099-10-20.md)',
  ]) {
    const title = `Review [notes](notes.md) ${date} @@{15:00}`;
    const start = title.indexOf(date);
    const target = getScheduleToken(title, start, start + date.length);
    assert.equal(replaceScheduleToken(title, target, ''), 'Review [notes](notes.md) @@{15:00}');
    assert.equal(
      replaceScheduleToken(title, target, '@{2027-01-01}'),
      'Review [notes](notes.md) @{2027-01-01} @@{15:00}'
    );
  }
});

test('time edits target the parsed occurrence after indentation and block IDs are removed', () => {
  const content = 'Start @@{09:00} ^card-id\n    End @@{09:00}';
  const target = getScheduleToken(content, content.lastIndexOf('@@'), content.length);
  const title = 'Start @@{09:00}\nEnd @@{09:00}';
  assert.equal(replaceScheduleToken(title, target, '@@{10:00}'), 'Start @@{09:00}\nEnd @@{10:00}');
  assert.equal(replaceScheduleToken(title, target, ''), 'Start @@{09:00}\nEnd');
  assert.equal(replaceScheduleToken('Start @@{09:00}', target, ''), 'Start @@{09:00}');
});
