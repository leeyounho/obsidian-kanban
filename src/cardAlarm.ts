interface CardAlarmInput {
  boardPath: string;
  cardId: string;
  scheduledTime: number;
  dailyClock?: readonly [number, number, number, number];
  leadTimes: readonly number[];
  since: number;
  now: number;
  pending: ReadonlyMap<string, string>;
}

export function selectCardAlarm({
  boardPath,
  cardId,
  scheduledTime,
  dailyClock,
  leadTimes,
  since,
  now,
  pending,
}: CardAlarmInput) {
  let alarm: { at: number; minutes: number; key: string; newlyDue: boolean } | undefined;
  for (const minutes of leadTimes) {
    const lead = minutes * 60_000;
    let scheduled = scheduledTime;
    if (dailyClock) {
      // A reminder before midnight can belong to tomorrow's card time.
      const cutoff = now + lead;
      const localDate = new Date(cutoff);
      scheduled = localDate.setHours(...dailyClock);
      if (scheduled > cutoff) {
        localDate.setDate(localDate.getDate() - 1);
        scheduled = localDate.setHours(...dailyClock);
      }
    }

    const at = scheduled - lead;
    if (at > now || (alarm && at <= alarm.at)) continue;
    const key = JSON.stringify([boardPath, cardId, scheduled, minutes]);
    const newlyDue = at > since;
    if (newlyDue || pending.has(key)) alarm = { at, minutes, key, newlyDue };
  }
  return alarm;
}
