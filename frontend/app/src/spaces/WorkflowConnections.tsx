import { useId } from 'react';
import { t } from '../shared/i18n';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  transitionPath,
  type Position,
  type WorkflowNode,
  type WorkflowEdge,
} from './workflow-board';

export default function WorkflowConnections({
  edges,
  chosen,
  selected,
  disabled,
  preview,
  onReveal,
  onSelect,
}: {
  edges: readonly WorkflowEdge[];
  chosen?: WorkflowEdge | null;
  selected: string;
  disabled: boolean;
  preview: { source: Position; point: Position; target?: Position } | null;
  onReveal: (point: Position) => void;
  onSelect: (from: WorkflowNode, to: WorkflowNode) => void;
}) {
  const marker = useId().replace(/:/g, '');
  return (
    <svg
      className="work-flow-connections"
      width={1}
      height={1}
      role="group"
      aria-label={t('Dozwolone przejścia')}
    >
      <defs>
        {['arrow', 'active-arrow'].map((name) => (
          <marker
            key={name}
            id={`${marker}-${name}`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        ))}
      </defs>
      {edges.map((edge) => {
        const { source: from, target: to, path } = edge;
        const active = chosen ? chosen === edge : from.key === selected || to.key === selected;
        const label = `${from.label} → ${to.label}`;
        function pick() {
          if (!disabled) onSelect(from, to);
        }
        return (
          <g key={`${from.key}:${to.key}`}>
            <path
              className={`work-flow-edge${active ? ' is-selected' : selected || chosen ? ' is-muted' : ''}`}
              d={path}
              markerEnd={`url(#${marker}-${active ? 'active-arrow' : 'arrow'})`}
            />
            <path
              className="work-flow-edge-hit"
              d={path}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-disabled={disabled}
              aria-pressed={edge === chosen}
              aria-label={label}
              onClick={pick}
              onFocus={(event) => {
                const line = event.currentTarget;
                if (!line.matches(':focus-visible')) return;
                const middle = line.getPointAtLength(line.getTotalLength() / 2);
                onReveal({
                  x: middle.x - NODE_WIDTH / 2,
                  y: middle.y - NODE_HEIGHT / 2,
                });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  pick();
                }
              }}
            >
              <title>{label}</title>
            </path>
          </g>
        );
      })}
      {preview && (
        <path
          className="work-flow-edge is-selected work-flow-link"
          d={transitionPreview(preview.source, preview.point, preview.target)}
          markerEnd={`url(#${marker}-active-arrow)`}
        />
      )}
    </svg>
  );
}

function transitionPreview(source: Position, point: Position, target?: Position) {
  if (target) return transitionPath(source, target, Math.abs(source.x - target.x) / NODE_WIDTH);
  const x = source.x + NODE_WIDTH,
    y = source.y + NODE_HEIGHT / 2;
  const offset = Math.max(48, Math.abs(point.x - x) / 2);
  return `M ${x} ${y} C ${x + offset} ${y}, ${point.x - offset} ${point.y}, ${point.x} ${point.y}`;
}
