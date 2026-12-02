import classcat from 'classcat';
import { Menu } from 'obsidian';
import { render } from 'preact';
import {
  JSX,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/compat';
import { Droppable, useNestedEntityPath } from 'src/dnd/components/Droppable';
import { DndManagerContext } from 'src/dnd/components/context';
import { useDragHandle } from 'src/dnd/managers/DragManager';
import { frontmatterKey } from 'src/parsers/common';
import { t } from 'src/lang/helpers';

import { KanbanContext, SearchContext } from '../context';
import { c } from '../helpers';
import { EditState, EditingState, Item, ProgressIcon, isEditing } from '../types';
import { ItemCheckbox } from './ItemCheckbox';
import { ItemContent } from './ItemContent';
import { useItemMenu } from './ItemMenu';
import { ItemMenuButton } from './ItemMenuButton';
import { ItemMetadata } from './MetadataTable';
import { getCardColorStyle } from './cardColors';
import { getItemClassModifiers } from './helpers';

function ProgressGlyph({ icon, active }: { icon?: ProgressIcon; active: boolean }) {
  if (active && icon === 'braille') {
    return <span className={c('braille-spinner')} aria-hidden="true" />;
  }

  return (
    <svg className={c('progress-icon')} data-shape={active ? icon ?? 'circle' : undefined} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {icon === 'check' || icon === 'cross' ? (
        <path
          d={icon === 'check' ? 'M1 6l3.5 3.5L11 2.5' : 'M2 2l8 8M10 2l-8 8'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          {active && <path d="M6 0.75a5.25 5.25 0 0 1 0 10.5Z" fill="currentColor" />}
          <circle cx="6" cy="6" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

export interface DraggableItemProps {
  item: Item;
  itemIndex: number;
  isStatic?: boolean;
  shouldMarkItemsComplete?: boolean;
}

export interface ItemInnerProps {
  item: Item;
  isStatic?: boolean;
  shouldMarkItemsComplete?: boolean;
  isMatch?: boolean;
  searchQuery?: string;
}

const ItemInner = memo(function ItemInner({
  item,
  shouldMarkItemsComplete,
  isMatch,
  searchQuery,
  isStatic,
}: ItemInnerProps) {
  const { stateManager, boardModifiers } = useContext(KanbanContext);
  const hideIdleProgress = stateManager.useSetting('hide-idle-progress-icon') ?? true;
  const progressIcon = stateManager.useSetting('progress-icon');
  const activeIcon = item.data.inProgress ? item.data.progressIcon ?? progressIcon : undefined;
  const [editState, setEditState] = useState<EditState>(EditingState.cancel);

  const dndManager = useContext(DndManagerContext);

  useEffect(() => {
    const handler = () => {
      if (isEditing(editState)) setEditState(EditingState.cancel);
    };

    dndManager.dragManager.emitter.on('dragStart', handler);
    return () => {
      dndManager.dragManager.emitter.off('dragStart', handler);
    };
  }, [dndManager, editState]);

  useEffect(() => {
    if (item.data.forceEditMode) {
      setEditState({ x: 0, y: 0 });
    }
  }, [item.data.forceEditMode]);

  const path = useNestedEntityPath();

  const showItemMenu = useItemMenu({
    boardModifiers,
    item,
    setEditState: setEditState,
    stateManager,
    path,
  });

  const onContextMenu: JSX.MouseEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      if (isEditing(editState)) return;
      if (
        e.targetNode.instanceOf(HTMLAnchorElement) &&
        (e.targetNode.hasClass('internal-link') || e.targetNode.hasClass('external-link'))
      ) {
        return;
      }
      showItemMenu(e);
    },
    [showItemMenu, editState]
  );

  const onDoubleClick: JSX.MouseEventHandler<HTMLDivElement> = useCallback(
    (e) => setEditState({ x: e.clientX, y: e.clientY }),
    [setEditState]
  );

  const ignoreAttr = useMemo(() => {
    if (isEditing(editState)) {
      return {
        'data-ignore-drag': true,
      };
    }

    return {};
  }, [editState]);

  return (
    <div
      // eslint-disable-next-line react/no-unknown-property
      onDblClick={onDoubleClick}
      onContextMenu={onContextMenu}
      className={c('item-content-wrapper')}
      data-custom-background={item.data.backgroundColor ? true : undefined}
      style={getCardColorStyle(item.data.backgroundColor)}
      {...ignoreAttr}
    >
      <div className={c('item-title-wrapper')} {...ignoreAttr}>
        <ItemCheckbox
          boardModifiers={boardModifiers}
          item={item}
          path={path}
          shouldMarkItemsComplete={shouldMarkItemsComplete}
          stateManager={stateManager}
        />
        <ItemContent
          item={item}
          searchQuery={isMatch ? searchQuery : undefined}
          setEditState={setEditState}
          editState={editState}
          isStatic={isStatic}
        />
        {!item.data.checked && !isEditing(editState) && (
          <button
            type="button"
            className={`clickable-icon ${c('progress-toggle')}`}
            aria-label={t('In progress')}
            aria-pressed={!!item.data.inProgress}
            data-hide-idle={hideIdleProgress || undefined}
            title={t('Click to toggle progress. Right-click to choose an icon.')}
            data-ignore-drag
            disabled={isStatic}
            onDblClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const menu = new Menu();
              const addChoice = (label: string, icon?: ProgressIcon) => {
                const title = icon ? createFragment((fragment) => {
                  const glyph = fragment.createSpan({ attr: { role: 'img', 'aria-label': label } });
                  render(<ProgressGlyph icon={icon} active />, glyph);
                }) : label;
                menu.addItem((entry) =>
                  entry.setTitle(title).setChecked(item.data.progressIcon === icon).onClick(() => {
                    boardModifiers.updateItem(path, {
                      ...item,
                      data: { ...item.data, progressIcon: icon, inProgress: true },
                    });
                  })
                );
              };
              addChoice('default');
              menu.addSeparator();
              addChoice(t('Half-filled circle'), 'circle');
              addChoice(t('Green check'), 'check');
              addChoice(t('Red X'), 'cross');
              addChoice(t('Braille ASCII spinner'), 'braille');
              menu.showAtMouseEvent(e);
            }}
            onClick={(e) => {
              e.stopPropagation();
              boardModifiers.updateItem(path, {
                ...item,
                data: { ...item.data, inProgress: !item.data.inProgress },
              });
            }}
          >
            <ProgressGlyph icon={activeIcon} active={!!item.data.inProgress} />
          </button>
        )}
        <ItemMenuButton editState={editState} setEditState={setEditState} showMenu={showItemMenu} />
      </div>
      <ItemMetadata searchQuery={isMatch ? searchQuery : undefined} item={item} />
    </div>
  );
});

export const DraggableItem = memo(function DraggableItem(props: DraggableItemProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const search = useContext(SearchContext);

  const { itemIndex, ...innerProps } = props;

  const bindHandle = useDragHandle(measureRef, measureRef);

  const isMatch = search?.query ? innerProps.item.data.titleSearch.includes(search.query) : false;
  const classModifiers: string[] = getItemClassModifiers(innerProps.item);

  return (
    <div
      ref={(el) => {
        measureRef.current = el;
        bindHandle(el);
      }}
      className={c('item-wrapper')}
    >
      <div ref={elementRef} className={classcat([c('item'), ...classModifiers])}>
        {props.isStatic ? (
          <ItemInner
            {...innerProps}
            isMatch={isMatch}
            searchQuery={search?.query}
            isStatic={true}
          />
        ) : (
          <Droppable
            elementRef={elementRef}
            measureRef={measureRef}
            id={props.item.id}
            index={itemIndex}
            data={props.item}
          >
            <ItemInner {...innerProps} isMatch={isMatch} searchQuery={search?.query} />
          </Droppable>
        )}
      </div>
    </div>
  );
});

interface ItemsProps {
  isStatic?: boolean;
  items: Item[];
  shouldMarkItemsComplete: boolean;
}

export const Items = memo(function Items({ isStatic, items, shouldMarkItemsComplete }: ItemsProps) {
  const search = useContext(SearchContext);
  const { view } = useContext(KanbanContext);
  const boardView = view.useViewState(frontmatterKey);

  return (
    <>
      {items.map((item, i) => {
        return search?.query && !search.items.has(item) ? null : (
          <DraggableItem
            key={boardView + item.id}
            item={item}
            itemIndex={i}
            shouldMarkItemsComplete={shouldMarkItemsComplete}
            isStatic={isStatic}
          />
        );
      })}
    </>
  );
});
