import { around } from 'monkey-around';
import { TAbstractFile, TFile, TFolder, View } from 'obsidian';

import { t } from './lang/helpers';
import type KanbanPlugin from './main';

interface Explorer extends View {
  getSortedFolderItems(folder: TFolder): { file: TAbstractFile }[];
  requestSort(): void;
}

export function registerExplorerPins(plugin: KanbanPlugin) {
  const { workspace, vault } = plugin.app;
  const patches = new Map<Explorer, { remove: () => void; badges: HTMLStyleElement }>();
  const pins = plugin.pinnedNotes;
  const enabled = () => plugin.settings['pin-explorer-notes'] ?? true;

  function updateBadges(style: HTMLStyleElement) {
    // Match paths in CSS so newly rendered rows and collapsed folders pick up their badge.
    const selectors = Array.from(pins, (path) =>
      `.kanban-plugin__pinned-explorer .nav-file-title[data-path="${CSS.escape(path)}"]::after`
    );
    style.textContent = selectors.length
      ? `${selectors.join(',\n')} { content: ""; display: inline-block; }`
      : '';
  }

  function syncViews(refresh = false) {
    const views = new Set(workspace.getLeavesOfType('file-explorer').map((leaf) => leaf.view as Explorer));
    for (const [view, patch] of patches) {
      if (!views.has(view) || !enabled()) {
        patch.remove();
        patches.delete(view);
        if (views.has(view)) view.requestSort();
      }
    }
    if (!enabled()) return;
    for (const view of views) {
      if (!view.getSortedFolderItems || !view.requestSort) continue;
      if (!patches.has(view)) {
        const unpatch = around(view, {
          getSortedFolderItems(original) {
            return function (...args) {
              const rows: ReturnType<Explorer['getSortedFolderItems']> = original.apply(this, args);
              if (!pins.size) return rows;
              const pinned = rows.filter((row) => pins.has(row.file.path));
              return pinned.length ? pinned.concat(rows.filter((row) => !pins.has(row.file.path))) : rows;
            };
          },
        });
        const badges = view.containerEl.createEl('style');
        view.containerEl.addClass('kanban-plugin__pinned-explorer');
        updateBadges(badges);
        patches.set(view, {
          badges,
          remove() {
            unpatch();
            badges.remove();
            view.containerEl.removeClass('kanban-plugin__pinned-explorer');
          },
        });
        view.requestSort();
      } else if (refresh) {
        updateBadges(patches.get(view).badges);
        view.requestSort();
      }
    }
  }

  function savePins() {
    syncViews(true);
    return plugin.saveSettings();
  }

  function updatePaths(oldPath: string, newPath?: string) {
    let changed = false;
    for (const path of Array.from(pins)) {
      if (path !== oldPath && !path.startsWith(oldPath + '/')) continue;
      pins.delete(path);
      if (newPath) pins.add(newPath + path.slice(oldPath.length));
      changed = true;
    }
    if (changed) return savePins();
  }

  plugin.registerEvent(vault.on('rename', (file, oldPath) => updatePaths(oldPath, file.path)));
  plugin.registerEvent(vault.on('delete', (file) => updatePaths(file.path)));
  plugin.registerEvent(workspace.on('layout-change', () => syncViews()));
  plugin.registerEvent(workspace.on('file-menu', (menu, file, source, leaf) => {
    if (!enabled() || !(file instanceof TFile) || file.extension.toLowerCase() !== 'md') return;
    const fromExplorer = source === 'file-explorer-context-menu' || source === 'file-explorer' ||
      (source === 'sidebar-context-menu' && leaf?.view.getViewType() === 'file-explorer');
    if (!fromExplorer) return;
    syncViews();
    if (!patches.size) return;
    const pinned = pins.has(file.path);
    menu.addItem((entry) => entry.setTitle(pinned ? t('Unpin note') : t('Pin note to top'))
      .setIcon(pinned ? 'pin-off' : 'pin').onClick(() => {
        if (pinned) pins.delete(file.path);
        else pins.add(file.path);
        return savePins();
      }));
  }));
  workspace.onLayoutReady(() => syncViews());
  plugin.register(() => {
    for (const [view, patch] of patches) {
      patch.remove();
      view.requestSort();
    }
    patches.clear();
  });
  return () => syncViews(true);
}
