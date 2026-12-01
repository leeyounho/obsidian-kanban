import { colord, extend } from 'colord';
import a11yPlugin from 'colord/plugins/a11y';

extend([a11yPlugin]);

export function getCardColorStyle(background?: string) {
  if (!background) return undefined;

  const color = colord(background);
  const foreground = color.contrast('#000') >= color.contrast('#fff') ? '#000' : '#fff';
  return {
    '--kanban-card-background': background,
    '--kanban-card-foreground': foreground,
  };
}
