import assert from 'node:assert/strict';
import test from 'node:test';

import { selectCardAlarm } from '../src/cardAlarm.ts';
import { getScheduleToken, replaceScheduleToken } from '../src/parsers/helpers/scheduleToken.ts';

const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).getTime();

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
