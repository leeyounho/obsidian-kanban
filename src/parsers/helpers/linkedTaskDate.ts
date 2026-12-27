import { moment } from 'obsidian';
import type { StateManager } from 'src/StateManager';
import { getNoteScheduleSettings } from 'src/settingHelpers';

import { getTaskSchedules } from './scheduleToken';

export interface LinkedTaskSchedule {
  value: moment.Moment;
  hasDate: boolean;
  hasTime: boolean;
}

export function getNearestLinkedTaskDate(
  content: string,
  taskLines: number[],
  stateManager: StateManager
) {
  // Notes use global settings, but existing tasks may use the board's overrides.
  const note = getNoteScheduleSettings(stateManager.app, stateManager.getGlobalSettings());
  const dateTriggers = [note.getSetting('date-trigger'), stateManager.getSetting('date-trigger')];
  const timeTriggers = [note.getSetting('time-trigger'), stateManager.getSetting('time-trigger')];
  const formats = (key: 'date-format' | 'time-format') =>
    Array.from(new Set([note.getSetting(key), stateManager.getSetting(key)]));
  const dateFormats = formats('date-format');
  const timeFormats = formats('time-format');
  const lines = content.split(/\r?\n/);
  const now = moment();
  const today = now.clone().startOf('day');
  let nearest: LinkedTaskSchedule | undefined;
  let nearestDistance = Infinity;

  function consider(date: moment.Moment | undefined, time: moment.Moment | undefined) {
    if (!date && !time) return;
    const value = (date ?? today).clone();
    if (time) {
      value.set({
        hour: time.hour(),
        minute: time.minute(),
        second: time.second(),
        millisecond: time.millisecond(),
      });
    }

    const distance = Math.abs(value.clone().startOf('day').diff(today, 'days'));
    if (distance > nearestDistance) return;
    if (nearest && distance === nearestDistance) {
      // Break ties in favor of upcoming dates, then the closest time on the same day.
      if (value.isBefore(nearest.value, 'day')) return;
      if (
        value.isSame(nearest.value, 'day') &&
        Math.abs(value.diff(now)) >= Math.abs(nearest.value.diff(now))
      ) {
        return;
      }
    }
    nearest = { value, hasDate: !!date, hasTime: !!time };
    nearestDistance = distance;
  }

  for (const index of taskLines) {
    const line = lines[index];
    if (!line) continue;

    for (const group of getTaskSchedules(line, dateTriggers, timeTriggers)) {
      const date = group.date ? moment(group.date.value, dateFormats, true) : undefined;
      // An invalid explicit date must not turn into a time-only task for today.
      if (date && !date.isValid()) continue;
      const times = group.times
        .map((tag) => moment(tag.value, timeFormats, true))
        .filter((time) => time.isValid());
      if (times.length) {
        for (const time of times) consider(date, time);
      } else {
        consider(date, undefined);
      }
    }
  }

  return nearest;
}
