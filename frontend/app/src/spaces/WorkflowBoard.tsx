import { t } from '../shared/i18n';
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Icon } from '../shared/Icon';
import { StageBadge, TransitionControls, WorkflowWarnings } from './WorkflowControls';
import { Toolbar } from '../shared/DirectoryToolbar';
import type { ConfigurationData, ConfigurationGroup } from './ConfigurationPage';
import { useWorkflowCamera } from './useWorkflowCamera';
import WorkflowConnections from './WorkflowConnections';
import WorkflowMinimap from './WorkflowMinimap';
import {
  connectWorkflow,
  moveWorkflowNode,
  NODE_HEIGHT,
  NODE_WIDTH,
  workflowEdges,
  arrangeWorkflow,
  workflowNodes,
  workflowIssues,
  type Position,
} from './workflow-board';

export default function WorkflowBoard({
  data,
  group,
  pending,
  onChange,
  onAdd,
  onEdit,
  actions,
  history,
}: {
  data: ConfigurationData;
  group: ConfigurationGroup;
  pending: boolean;
  onChange: (data: ConfigurationData) => void;
  onAdd: (position?: Position) => void;
  onEdit: (index: number) => void;
  actions: {
    dirty: boolean;
    statusText: string;
    saveDisabled?: boolean;
    cancelDisabled?: boolean;
    onSave: () => void;
    onCancel: () => void;
  };
  history: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
}) {
  const [selected, select] = useState('');
  const [connecting, connect] = useState('');
  const [selectedEdge, selectEdge] = useState<{ source: string; target: string } | null>(null);
  const [preview, setPreview] = useState<{ key: string; point: Position } | null>(null);
  const [link, setLink] = useState<{ key: string; point: Position; target?: string } | null>(null);
  const [notice, setNotice] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const nodeButtons = useRef(new Map<string, HTMLButtonElement>());
  const drag = useRef<{
    mode: 'move' | 'connect';
    key: string;
    start: Position;
    point: Position;
    origin: Position;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const savedNodes = useMemo(() => workflowNodes(group), [group]);
  const previousNodes = useRef(savedNodes);
  const nodes = useMemo(
    () =>
      preview
        ? savedNodes.map((node) =>
            preview.key === node.key ? { ...node, ...preview.point } : node,
          )
        : savedNodes,
    [savedNodes, preview],
  );
  const byKey = useMemo(() => new Map(nodes.map((node) => [node.key, node])), [nodes]);
  const source = byKey.get(link?.key || connecting);
  const initialKey = nodes.find((node) => node.stage === 'queue')?.key || nodes[0]?.key;
  const map = useWorkflowCamera(viewport, savedNodes, () => end(true));
  const zoom = map.camera.zoom;
  const edges = useMemo(() => workflowEdges(nodes), [nodes]);
  const edge =
    selectedEdge &&
    edges.find(
      (item) => item.source.key === selectedEdge.source && item.target.key === selectedEdge.target,
    );
  const transitionSource = source || edge?.source;
  const issues = useMemo(() => workflowIssues(savedNodes), [savedNodes]);
  const warnings = useMemo(
    () => new Map(issues.map((issue) => [issue.key, issue.message])),
    [issues],
  );
  const targets = source
    ? nodes.filter((node) => node.key !== source.key && !source.transitions.includes(node.key))
    : [];
  useLayoutEffect(() => {
    const oldKeys = new Set(previousNodes.current.map((node) => node.key));
    previousNodes.current = savedNodes;
    const added = savedNodes.find((node) => !oldKeys.has(node.key));
    if (added) focusNode(added.key);
  }, [savedNodes]);

  function resetSelection() {
    select('');
    selectEdge(null);
    connect('');
    viewport.current?.focus({ preventScroll: true });
  }
  function focusNode(key: string) {
    select(key);
    selectEdge(null);
    connect('');
    requestAnimationFrame(() => nodeButtons.current.get(key)?.focus({ preventScroll: true }));
    const node = byKey.get(key);
    if (node) {
      if (zoom < 0.65) map.zoomTo(1);
      map.centerOn(node);
    }
  }
  function addAtCenter() {
    const point = map.centerWorld();
    onAdd({ x: point.x - NODE_WIDTH / 2, y: point.y - NODE_HEIGHT / 2 });
  }

  function arrange() {
    if (pending) return;
    const next = arrangeWorkflow(data);
    resetSelection();
    if (next !== data) onChange(next);
    requestAnimationFrame(() => map.fit());
    setNotice(t('Dopasowano układ etapów.'));
  }

  function removeConnection() {
    if (!edge || pending) return;
    onChange(connectWorkflow(data, edge.source.key, edge.target.key, true));
    setNotice(
      t('Usunięto przejście: {label} → {label1}.', {
        label: edge.source.label,
        label1: edge.target.label,
      }),
    );
    resetSelection();
  }

  function addConnection(target: string, from = source) {
    if (!from || pending) return;
    if (from.key === target) {
      finishConnecting();
      return;
    }
    if (from.transitions.includes(target)) {
      setNotice(t('To przejście już istnieje. Wybierz inny etap.'));
      return;
    }
    onChange(connectWorkflow(data, from.key, target));
    setNotice(
      t('Dodano przejście: {label} → {label1}.', {
        label: from.label,
        label1: byKey.get(target)?.label,
      }),
    );
    finishConnecting();
  }
  function choose(key: string) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (pending) return;
    if (source) {
      addConnection(key);
      return;
    }
    select(key);
    selectEdge(null);
  }
  function beginConnection(key: string) {
    if (pending) return;
    if (connecting === key) {
      finishConnecting();
      return;
    }
    select(key);
    selectEdge(null);
    connect(key);
    setNotice('');
    viewport.current?.focus({ preventScroll: true });
  }
  function finishConnecting() {
    connect('');
    if (source)
      requestAnimationFrame(() =>
        nodeButtons.current.get(source.key)?.focus({ preventScroll: true }),
      );
  }
  function start(event: PointerEvent<HTMLButtonElement>, key: string, mode: 'move' | 'connect') {
    suppressClick.current = false;
    if (pending || source || event.button !== 0) return;
    const node = byKey.get(key)!;
    drag.current = {
      mode,
      key,
      start: node,
      point: node,
      origin: map.worldPoint(event),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    select(key);
    selectEdge(null);
  }
  function targetAt(event: PointerEvent<HTMLButtonElement>) {
    const card = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>('.work-flow-node');
    return card && viewport.current?.contains(card) ? card.dataset.stage : undefined;
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || pending) return;
    const location = map.worldPoint(event);
    const dx = location.x - active.origin.x,
      dy = location.y - active.origin.y;
    if (!active.moved && Math.hypot(dx, dy) * zoom < 4) return;
    active.moved = true;
    if (active.mode === 'connect') {
      setLink({ key: active.key, point: location, target: targetAt(event) });
      return;
    }
    active.point = {
      x: Math.max(-1000000, Math.min(1000000, active.start.x + dx)),
      y: Math.max(-1000000, Math.min(1000000, active.start.y + dy)),
    };
    setPreview({ key: active.key, point: active.point });
  }
  function end(cancelled = false, event?: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    drag.current = null;
    setPreview(null);
    setLink(null);
    if (active?.moved) {
      suppressClick.current = true;
      if (cancelled || pending) return;
      if (active.mode === 'move') onChange(moveWorkflowNode(data, active.key, active.point));
      else if (event) {
        const target = targetAt(event);
        if (target && target !== active.key) addConnection(target, byKey.get(active.key));
      }
    }
  }
  function dragHandlers(key: string, mode: 'move' | 'connect') {
    return {
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => start(event, key, mode),
      onPointerMove: move,
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => end(false, event),
      onPointerCancel: () => end(true),
      onLostPointerCapture: () => {
        if (drag.current) end(true);
      },
    };
  }
  function undo(redo = false) {
    if (pending || (redo ? !history.canRedo : !history.canUndo)) return;
    end(true);
    connect('');
    selectEdge(null);
    (redo ? history.onRedo : history.onUndo)();
    setNotice(redo ? t('Ponowiono zmianę.') : t('Cofnięto zmianę.'));
  }
  return (
    <div
      className="work-flow-shell"
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (event.key === 'Escape') {
          if (
            (event.target as Element).closest('.tasks-filter-dropdown.is-open, .tasks-filter-menu')
          )
            return;
          if (source) finishConnecting();
          else if (!drag.current && !map.panning) resetSelection();
          end(true);
        }
        if (
          edge &&
          (event.key === 'Delete' || event.key === 'Backspace') &&
          (event.target as Element).closest(
            '.work-flow-edge-hit[aria-pressed="true"], .work-flow-remove',
          )
        ) {
          event.preventDefault();
          removeConnection();
        }
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          !(event.target as HTMLElement).closest(
            'input, textarea, select, [contenteditable="true"]',
          )
        ) {
          if (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y') {
            event.preventDefault();
            undo(event.shiftKey || event.key.toLowerCase() === 'y');
          }
        }
      }}
    >
      <Toolbar
        className="workplace-edit-modal__team-toolbar member-access-toolbar work-flow-toolbar"
        listType={t('Etapy')}
        listCount={nodes.length}
        filters={
          nodes.length > 0 && (
            <>
              <button
                type="button"
                className="tasks-filter-button"
                aria-label={t('Ułóż etapy')}
                title={t('Ułóż etapy według przejść i dopasuj widok')}
                disabled={pending || nodes.length < 2}
                onClick={arrange}
              >
                <Icon name="workflow" />
                {t('Ułóż etapy')}
              </button>
              <WorkflowWarnings issues={issues} onFocus={focusNode} />
            </>
          )
        }
        context={
          <>
            <span className={`work-flow-save-state${actions.dirty ? ' is-dirty' : ''}`}>
              {actions.statusText}
            </span>
            {data.shared && (
              <span className="work-flow-shared">
                <Icon name="info" />
                <span>
                  {t('Wspólny proces · zapis zmieni konfigurację w {count} przestrzeniach.', {
                    count: data.spaces_count,
                  })}
                </span>
              </span>
            )}
          </>
        }
        actions={
          <>
            <div
              className="work-flow-history"
              role="group"
              aria-label={t('Historia zmian procesu')}
            >
              <button
                type="button"
                className="tasks-filter-button work-flow-icon-button"
                disabled={pending || !history.canUndo}
                onClick={() => undo()}
                title={t('Cofnij (Ctrl / ⌘ + Z)')}
                aria-label={t('Cofnij zmianę')}
              >
                <Icon name="rotate-ccw" />
              </button>
              <button
                type="button"
                className="tasks-filter-button work-flow-icon-button"
                disabled={pending || !history.canRedo}
                onClick={() => undo(true)}
                title={t('Ponów (Ctrl / ⌘ + Shift + Z)')}
                aria-label={t('Ponów zmianę')}
              >
                <Icon name="rotate-ccw" className="work-flow-redo" />
              </button>
            </div>
            <button
              type="button"
              className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill app-action-primary"
              disabled={pending || !actions.dirty || actions.saveDisabled}
              onClick={() => {
                setNotice('');
                resetSelection();
                actions.onSave();
              }}
            >
              <Icon name="check" />
              {t('Zapisz')}
            </button>
            <button
              type="button"
              className="tasks-filter-button app-action-pill"
              disabled={pending || actions.cancelDisabled || !actions.dirty}
              onClick={() => {
                resetSelection();
                setNotice('');
                actions.onCancel();
              }}
            >
              {t('Anuluj')}
            </button>
          </>
        }
      />
      <div className="u-sr-only" role="status">
        {notice ||
          (source
            ? t('Łączenie z „{label}”. Wybierz etap na mapie. Escape anuluje łączenie.', {
                label: source.label,
              })
            : '')}
      </div>
      <div className="work-flow-editor">
        <div className="work-flow-workspace">
          {!link && transitionSource && (
            <TransitionControls
              source={transitionSource}
              target={edge?.target}
              targets={targets}
              pending={pending}
              notice={notice}
              onConnect={addConnection}
              onRemove={removeConnection}
              onClose={source ? finishConnecting : resetSelection}
            />
          )}
          <div
            className={`work-flow-viewport${map.panning ? ' is-panning' : ''}${map.hand ? ' is-hand' : ''}`}
            {...map.handlers}
            onClick={(event) => {
              if (event.target === event.currentTarget) resetSelection();
            }}
            style={{
              backgroundPosition: `${map.camera.x}px ${map.camera.y}px`,
              backgroundSize: `${Math.max(8, 20 * zoom)}px ${Math.max(8, 20 * zoom)}px`,
            }}
            ref={viewport}
            role="region"
            aria-label={t('Tablica procesu pracy')}
            tabIndex={0}
          >
            {nodes.length ? (
              <div
                className="work-flow-canvas"
                style={{
                  transform: `translate(${map.camera.x}px, ${map.camera.y}px) scale(${zoom})`,
                }}
              >
                <WorkflowConnections
                  edges={edges}
                  chosen={edge}
                  selected={selected}
                  disabled={pending || !!source}
                  preview={
                    link && source
                      ? {
                          source,
                          point: link.point,
                          target: targets.find((node) => node.key === link.target),
                        }
                      : null
                  }
                  onReveal={map.reveal}
                  onSelect={(from, to) => {
                    selectEdge({ source: from.key, target: to.key });
                    select('');
                    setNotice(`${from.label} → ${to.label}`);
                  }}
                />
                {nodes.map((node) => {
                  const unavailable =
                    source && source.key !== node.key && source.transitions.includes(node.key);
                  const warning = warnings.get(node.key);
                  return (
                    <div
                      className="work-flow-node-wrap"
                      key={node.key}
                      style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
                      onFocusCapture={(event) => {
                        if (!drag.current && event.target.matches(':focus-visible'))
                          map.reveal(node);
                      }}
                    >
                      <button
                        type="button"
                        ref={(element) => {
                          if (element) nodeButtons.current.set(node.key, element);
                          else nodeButtons.current.delete(node.key);
                        }}
                        className={`work-flow-node${selected === node.key ? ' is-selected' : ''}${source && source.key !== node.key ? (unavailable ? ' is-unavailable' : ' is-target') : ''}${link?.target === node.key ? ' is-hovered' : ''}`}
                        data-stage={node.key}
                        aria-description={warning}
                        aria-label={t('Etap: {label}', { label: node.label })}
                        aria-pressed={selected === node.key}
                        disabled={pending}
                        onClick={() => choose(node.key)}
                        onDoubleClick={() => {
                          if (!pending && !source) onEdit(node.index);
                        }}
                        {...dragHandlers(node.key, 'move')}
                        onKeyDown={(event) => {
                          if (!pending && !source && event.key === 'Enter') {
                            event.preventDefault();
                            onEdit(node.index);
                            return;
                          }
                          if (
                            pending ||
                            source ||
                            !event.altKey ||
                            !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
                          )
                            return;
                          event.preventDefault();
                          const step = event.shiftKey ? 40 : 10;
                          const point = {
                            x:
                              node.x +
                              (event.key === 'ArrowRight'
                                ? step
                                : event.key === 'ArrowLeft'
                                  ? -step
                                  : 0),
                            y:
                              node.y +
                              (event.key === 'ArrowDown'
                                ? step
                                : event.key === 'ArrowUp'
                                  ? -step
                                  : 0),
                          };
                          onChange(moveWorkflowNode(data, node.key, point));
                          map.reveal(point);
                        }}
                        title={t(
                          '{label}. Przeciągnij lub użyj Alt + strzałek. Kliknij dwukrotnie lub naciśnij Enter, aby edytować.',
                          { label: node.label },
                        )}
                      >
                        <StageBadge node={node} />
                        <span className="work-flow-node-meta">
                          {node.stageLabel}
                          {node.limit ? ` · ${t('Limit WIP: {limit}', { limit: node.limit })}` : ''}
                        </span>
                        {node.key === initialKey ? (
                          <span className="work-flow-node-start">
                            <Icon name="flag" />
                            {t('Początek procesu')}
                          </span>
                        ) : null}
                        {warning ? (
                          <span className="work-flow-node-warning" title={warning}>
                            <Icon name="alert-triangle" />
                          </span>
                        ) : null}
                      </button>
                      {selected === node.key && !source && (
                        <button
                          type="button"
                          className="work-flow-edit"
                          onClick={() => onEdit(node.index)}
                          aria-label={t('Edytuj etap')}
                          title={t('Edytuj etap')}
                          disabled={pending}
                        >
                          <Icon name="pencil" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="work-flow-port"
                        hidden={!!source && source.key !== node.key}
                        disabled={pending || nodes.length < 2}
                        {...dragHandlers(node.key, 'connect')}
                        onClick={(event) => {
                          if (!event.detail || !suppressClick.current) beginConnection(node.key);
                          suppressClick.current = false;
                        }}
                        aria-label={`${connecting === node.key ? t('Anuluj łączenie z') : t('Dodaj przejście z')}: ${node.label}`}
                        aria-pressed={connecting === node.key}
                        title={
                          connecting === node.key
                            ? t('Anuluj łączenie')
                            : t('Kliknij lub przeciągnij do innego etapu')
                        }
                      >
                        <Icon name={connecting === node.key ? 'x' : 'plus'} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="work-flow-empty">
                <Icon name="workflow" />
                <p>{t('Dodaj pierwszy etap procesu')}</p>
                <p>{t('Potem połącz etapy w ścieżkę od kolejki do zakończenia.')}</p>
                <button
                  type="button"
                  className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill"
                  disabled={pending}
                  onClick={addAtCenter}
                >
                  <Icon name="plus" />
                  {t('Dodaj pierwszy etap')}
                </button>
              </div>
            )}
          </div>
          {nodes.length > 0 ? (
            <WorkflowMinimap
              nodes={nodes}
              edges={edges}
              selected={selected}
              camera={map.camera}
              viewportSize={map.viewportSize}
              onPanTo={(point) => {
                end(true);
                map.panTo(point);
              }}
              onZoom={map.zoomTo}
              onFit={map.fit}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
