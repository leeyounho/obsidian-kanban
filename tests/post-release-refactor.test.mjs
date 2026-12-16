import assert from 'node:assert/strict';
import test from 'node:test';

import { selectCardAlarm } from '../src/cardAlarm.ts';
import { prepareAiRequest } from '../src/components/Editor/aiRequest.ts';
import { getAiProfile } from '../src/editorAiProfile.ts';

const unexpectedRead = () => assert.fail('Unexpected editor read');

const localTime = (day, hour, minute) => new Date(2026, 0, day, hour, minute).valueOf();
const card = {
  boardPath: 'board.md',
  cardId: 'A',
  scheduledTime: localTime(2, 10, 0),
  leadTimes: [10, 5],
  pending: new Map(),
};

test('an interval includes only its end and an already visible reminder stays quiet', () => {
  const due = localTime(2, 9, 50);
  assert.equal(selectCardAlarm({ ...card, since: due - 2, now: due - 1 }), undefined);
  const alarm = selectCardAlarm({ ...card, since: due - 1, now: due });
  assert.equal(alarm.newlyDue, true);
  assert.equal(alarm.key, JSON.stringify(['board.md', 'A', card.scheduledTime, 10]));
  assert.equal(selectCardAlarm({ ...card, since: due, now: due + 1 }), undefined);
  const pending = new Map([[alarm.key, 'visible']]);
  assert.deepEqual(selectCardAlarm({ ...card, since: due, now: due + 1, pending }), {
    ...alarm,
    newlyDue: false,
  });
});

test('separate checks deliver both reminders, a combined check picks the latest', () => {
  const start = localTime(2, 9, 49);
  const middle = localTime(2, 9, 50);
  const end = localTime(2, 9, 55);
  const first = selectCardAlarm({ ...card, since: start, now: middle });
  assert.equal(first.minutes, 10);
  const pending = new Map([[first.key, 'visible']]);
  const second = selectCardAlarm({ ...card, since: middle, now: end, pending });
  assert.equal(second.minutes, 5);
  assert.equal(second.newlyDue, true);
  assert.deepEqual(selectCardAlarm({ ...card, since: start, now: end }), second);
});

test('a daily 00:05 card is due at 23:55 on the preceding local date', () => {
  const alarm = selectCardAlarm({
    ...card,
    dailyClock: [0, 5, 0, 0],
    since: localTime(1, 23, 54),
    now: localTime(1, 23, 55),
  });
  assert.equal(alarm.at, localTime(1, 23, 55));
  assert.equal(alarm.key, JSON.stringify(['board.md', 'A', localTime(2, 0, 5), 10]));
});

test('a note attachment is sent as reference and omitted from the history prompt', () => {
  const result = prepareAiRequest(' @note  summarize ', 'selected', unexpectedRead, () => 'body');
  assert.deepEqual(result, {
    kind: 'ready',
    prompt: 'summarize',
    request:
      "Use the following Obsidian Markdown note as reference for the user's request.\n\n<note>\nbody\n</note>\n\nUser request:\nsummarize",
  });
});

test('explicit and automatic attachments preserve the original selection', () => {
  for (const input of ['ask', '@selection ask']) {
    const result = prepareAiRequest(input, 'original', unexpectedRead, unexpectedRead);
    assert.match(result.request, /<selection>\noriginal\n<\/selection>/);
    assert.equal(result.prompt, 'ask');
  }
  const fallback = prepareAiRequest('@selection ask', '', () => 'current', unexpectedRead);
  assert.match(fallback.request, /<selection>\ncurrent\n<\/selection>/);
  assert.deepEqual(prepareAiRequest('ask', '', unexpectedRead, unexpectedRead), {
    kind: 'ready',
    prompt: 'ask',
    request: 'ask',
  });
});

test('missing prompt or explicitly requested selection is reported before transmission', () => {
  for (const input of [' ', '@note', '@selection ']) {
    assert.equal(prepareAiRequest(input, '', unexpectedRead, unexpectedRead).kind, 'empty');
  }
  assert.equal(
    prepareAiRequest('@selection ask', '', () => '', unexpectedRead).kind,
    'missing-selection'
  );
});

test('each provider uses its own saved keys and headers', () => {
  const settings = {
    'ai-api-url': 'https://example.com/chat',
    'ai-ollama-url': 'http://localhost:9999/chat',
    'ai-request-headers': { api: 'X-Profile: API', ollama: 'X-Profile: Ollama' },
  };
  for (const provider of ['api', 'ollama']) {
    const profile = getAiProfile({ ...settings, 'ai-connection': provider });
    assert.equal(profile.urlKey, `ai-${provider}-url`);
    assert.equal(profile.envKey, `ai-${provider}-key-env`);
    assert.equal(profile.url, settings[profile.urlKey]);
    assert.equal(profile.headerRules, settings['ai-request-headers'][provider]);
  }
});

test('custom environment names take precedence over provider defaults', () => {
  assert.equal(getAiProfile({ 'ai-api-key-env': ' CUSTOM_KEY ' }).envName, 'CUSTOM_KEY');
  assert.equal(getAiProfile({ 'ai-api-key-env': '' }).envName, 'OPENAI_API_KEY');
  assert.equal(getAiProfile({ 'ai-connection': 'ollama' }).envName, undefined);
  assert.equal(getAiProfile({}).url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(getAiProfile({ 'ai-connection': 'ollama' }).url, 'http://localhost:11434/api/chat');
});

test('malformed stored environment names leave the field editable and use provider defaults', () => {
  for (const provider of ['api', 'ollama']) {
    for (const value of [123, false, {}, null]) {
      const profile = getAiProfile({ 'ai-connection': provider, [`ai-${provider}-key-env`]: value });
      assert.equal(profile.savedEnvName, '');
      assert.equal(profile.envName, provider === 'api' ? 'OPENAI_API_KEY' : undefined);
    }
  }
});

test('connection identity tracks raw headers and URL but ignores model changes', () => {
  const initial = getAiProfile({});
  assert.notEqual(
    getAiProfile({ 'ai-request-headers': { api: '' } }).connection,
    initial.connection
  );
  assert.notEqual(getAiProfile({ 'ai-api-url': initial.url }).connection, initial.connection);
  assert.equal(
    getAiProfile({ 'ai-profiles': { api: { model: 'other' } } }).connection,
    initial.connection
  );
});
