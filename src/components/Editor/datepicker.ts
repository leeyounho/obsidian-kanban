import { moment } from 'obsidian';
import { StateManager } from 'src/StateManager';
import { buildLinkToDailyNote } from 'src/helpers';

import { getDefaultLocale } from './datePickerLocale';
import flatpickr from './flatpickr';
import { Instance } from './flatpickr/types/instance';

type DatePickerSettings = Pick<StateManager, 'app' | 'getSetting'>;

export function wrapDate(stateManager: DatePickerSettings, date: Date) {
  const dateFormat = stateManager.getSetting('date-format');
  const shouldLinkDates = stateManager.getSetting('link-date-to-daily-note');

  const formattedDate = moment(date).format(dateFormat);
  return shouldLinkDates
    ? buildLinkToDailyNote(stateManager.app, formattedDate)
    : `{${formattedDate}}`;
}

export function constructDatePicker(
  stateManager: DatePickerSettings,
  div: HTMLElement,
  select: (date: Date) => void,
  cb: (picker: Instance) => void
) {
  div.createEl('input', { type: 'text' }, (input) => {
    div.win.setTimeout(() => {
      // Obsidian attaches the popup after layout. Closing it first removes this input.
      if (input.parentElement !== div) return;
      cb(
        flatpickr(input, {
          win: input.win,
          now: new Date(),
          inline: true,
          locale: getDefaultLocale(stateManager),
          // Focusing the hidden input or an adjacent month's day dismisses
          // Obsidian's editor suggestion before Flatpickr fires onChange.
          closeOnSelect: false,
          onDayCreate: (_dates, _value, _picker, day: HTMLElement) =>
            day.removeAttribute('tabindex'),
          onChange: ([date]) => select(date),
        })
      );
    });
  });
}

export function toPreviousMonth(date: moment.Moment) {
  const initialMonth = date.month();
  const first = date.clone().startOf('month').weekday(0);
  const diff = date.diff(first, 'week');

  date.subtract(1, 'month').startOf('month').weekday(6).add(diff, 'week');

  let nextMonth = date.month();

  while (initialMonth === nextMonth) {
    date.subtract(1, 'week');
    nextMonth = date.month();
  }

  return date;
}

export function toNextMonth(date: moment.Moment) {
  const initialMonth = date.month();
  const first = date.clone().startOf('month').weekday(6);
  const diff = date.diff(first, 'week');

  date.add(1, 'month').startOf('month').weekday(0).add(diff, 'week');

  let nextMonth = date.month();

  while (initialMonth === nextMonth) {
    date.add(1, 'week');
    nextMonth = date.month();
  }

  return date;
}
