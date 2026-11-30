import { Menu, MenuItem, Modal, Platform, Setting } from 'obsidian';
import { StateManager } from 'src/StateManager';
import { BoardModifiers } from 'src/helpers/boardModifiers';
import { t } from 'src/lang/helpers';

import { Item } from '../types';

const palette = [
  ['Red', '#edaaaa'],
  ['Orange', '#efc197'],
  ['Yellow', '#ebdc9d'],
  ['Green', '#b3d6ac'],
  ['Blue', '#b5cee8'],
  ['Purple', '#cbb8e4'],
  ['Pink', '#e5b4d0'],
] as const;

export function addCardColorMenu(
  menu: Menu,
  stateManager: StateManager,
  item: Item,
  boardModifiers: BoardModifiers,
  coordinates: { x: number; y: number }
) {
  const current = item.data.backgroundColor?.toLowerCase();
  function save(backgroundColor?: string) {
    for (const [laneIndex, lane] of stateManager.state.children.entries()) {
      const index = lane.children.findIndex((card) => card.id === item.id);
      if (index < 0) continue;
      const card = lane.children[index];
      if (card.data.backgroundColor !== backgroundColor) {
        boardModifiers.updateItem([laneIndex, index], {
          ...card,
          data: { ...card.data, backgroundColor },
        });
      }
      return;
    }
  }

  function openPicker() {
    const modal = new Modal(stateManager.app);
    modal.titleEl.setText(t('Card background color'));
    let color = current ?? '#b5cee8';
    new Setting(modal.contentEl).setName(t('Card background color')).addColorPicker((picker) => {
      picker.setValue(color).onChange((value) => {
        color = value;
      });
    });
    new Setting(modal.contentEl).addButton((button) =>
      button.setButtonText(t('Save')).setCta().onClick(() => {
        save(color);
        modal.close();
      })
    );
    modal.open();
  }

  function populate(submenu: Menu) {
    submenu.addItem((entry) =>
      entry.setTitle(t('Reset to default')).setChecked(!current).onClick(() => save())
    );
    for (const [name, color] of palette) {
      const label = createFragment((fragment) => {
        const swatch = fragment.createSpan({ cls: 'kanban-plugin__color-swatch' });
        swatch.style.backgroundColor = color;
        fragment.createSpan({ text: t(name) });
      });
      submenu.addItem((entry) =>
        entry.setTitle(label).setChecked(current === color).onClick(() => save(color))
      );
    }
    submenu.addSeparator().addItem((entry) =>
      entry.setTitle(t('Others...')).setIcon('lucide-palette')
        .setChecked(!!current && !palette.some(([, color]) => color === current))
        .onClick(openPicker)
    );
  }

  menu.addItem((entry) => {
    entry.setIcon('lucide-palette').setTitle(t('Card background color'));
    const nested = entry as MenuItem & { setSubmenu?: () => Menu };
    if (!Platform.isPhone && nested.setSubmenu) {
      populate(nested.setSubmenu());
    } else {
      entry.onClick(() => {
        const submenu = new Menu();
        populate(submenu);
        submenu.showAtPosition(coordinates);
      });
    }
  });
}
