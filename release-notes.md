Custom Kanban 2.0.58

- Add, edit, or remove a time from the card menu without selecting a date. On Windows, unfinished time-only cards on open boards use the current local date and repeat daily.
- Fixed reminders that could fire for completed `[X]` cards, future dates linked to daily notes with Markdown links, or invalid times interpreted as midnight.
- Fixed AM/PM handling across English and Korean time formats and removed extra characters left by time autocomplete.
- Date and time edits now target the scheduled entry even when a card has multiple times or the daily-note link setting has changed.

On Windows, extract `Kanban-local-windows.zip` and run `Install-Kanban.cmd`.
