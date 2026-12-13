import { forceX, forceY } from 'd3-force';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-2d';
import type { GraphEdge, GraphNode } from '@core/graph';
import { ITEM_TYPES, type ItemType } from '@core/types';
import type { VaultState } from '@core/vault';
import { Guide } from '../components/Guide';
import { graphOf } from '../data/store';
import { TYPE_META } from '../lib/format';
import type { ThemeMode } from '../lib/theme';

interface GraphViewProps {
  state: VaultState;
  theme: ThemeMode;
  selectedItemId?: string | null;
  onSelectItem: (id: string) => void;
}

type FgNode = NodeObject<GraphNode>;
type FgLink = LinkObject<GraphNode, GraphEdge>;

interface ResolvedPalette {
  bg: string;
  ink: string;
  muted: string;
  faint: string;
  lineStrong: string;
  tally: string;
  panel: string;
  types: Record<ItemType, string>;
}

const GRAPH_GUIDE_STEPS = [
  'Items connect when they share a person (dashed lines to ring nodes), come from the same voice recording (small hub nodes), were linked by AI, or share similar words.',
  'Drag the background to pan, drag any node to move it, scroll or pinch to zoom, and click Fit in the Filters panel to frame the whole graph.',
  'Use the Filters panel to show or hide item types, completed items, and people, or adjust the Similarity slider to control word-overlap links.',
  'Hover a node to highlight its connections and preview its text. Click an item node to open and edit it, or click a person node to centre on them.',
] as const;

function readPalette(): ResolvedPalette {
  const cs = getComputedStyle(document.documentElement);
  const g = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: g('--bg', '#e6e3dc'),
    ink: g('--ink', '#141413'),
    muted: g('--muted', '#5f5e58'),
    faint: g('--faint', '#86847c'),
    lineStrong: g('--line-strong', '#c9c7bb'),
    tally: g('--tally', '#d4361e'),
    panel: g('--panel', '#ffffff'),
    types: {
      task: g('--t-task', '#3d3c37'),
      call: g('--t-call', '#3d3c37'),
      delegate: g('--t-delegate', '#3d3c37'),
      idea: g('--t-idea', '#3d3c37'),
      learn: g('--t-learn', '#3d3c37'),
      remember: g('--t-remember', '#3d3c37'),
    },
  };
}

function withAlpha(color: string, alpha: number): string {
  const c = color.trim();
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (hex.length === 3) {
      const r = parseInt((hex[0] ?? '0') + (hex[0] ?? '0'), 16);
      const g = parseInt((hex[1] ?? '0') + (hex[1] ?? '0'), 16);
      const b = parseInt((hex[2] ?? '0') + (hex[2] ?? '0'), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) {
    return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
  }
  return c;
}

function endpointId(ep: string | number | FgNode | undefined): string {
  if (typeof ep === 'object' && ep !== null) return String(ep.id ?? '');
  return ep !== undefined ? String(ep) : '';
}

function nodeRadius(weight: number): number {
  return 3 + 2 * Math.sqrt(Math.max(1, weight));
}

function truncateLabel(text: string, max = 38): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function GraphView({ state, theme, selectedItemId = null, onSelectItem }: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<FgNode, FgLink> | undefined>(undefined);
  const didInitialFitRef = useRef(false);

  const [size, setSize] = useState<{ width: number; height: number }>({ width: 800, height: 600 });
  const [enabledTypes, setEnabledTypes] = useState<Set<ItemType>>(() => new Set(ITEM_TYPES));
  const [showDone, setShowDone] = useState(true);
  const [includePeople, setIncludePeople] = useState(true);
  const [similarThreshold, setSimilarThreshold] = useState(0.22);
  const [panelOpen, setPanelOpen] = useState(true);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const palette = useMemo(() => {
    void theme;
    return readPalette();
  }, [theme]);

  // Measure canvas container on resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const rawGraph = useMemo(
    () =>
      graphOf(state, {
        includeDone: showDone,
        includePeople,
        similarThreshold,
      }),
    [state, showDone, includePeople, similarThreshold],
  );

  // Stable graphData reference for ForceGraph2D (never changes on hover/theme)
  const graphData = useMemo(() => {
    const allowedNodeIds = new Set<string>();
    const candidateNodes = rawGraph.nodes.filter((n) => {
      if (n.kind === 'item') {
        if (!n.type || !enabledTypes.has(n.type)) return false;
      }
      allowedNodeIds.add(n.id);
      return true;
    });

    const filteredLinks: FgLink[] = rawGraph.edges
      .filter((e) => allowedNodeIds.has(e.source) && allowedNodeIds.has(e.target))
      .map((e) => ({ ...e }));

    // If people are shown, hide orphan person nodes whose items were all filtered out by type
    const connectedIds = new Set<string>();
    for (const l of filteredLinks) {
      connectedIds.add(endpointId(l.source));
      connectedIds.add(endpointId(l.target));
    }

    const filteredNodes: FgNode[] = candidateNodes
      .filter((n) => n.kind === 'item' || connectedIds.has(n.id))
      .map((n) => ({ ...n }));

    return { nodes: filteredNodes, links: filteredLinks };
  }, [rawGraph, enabledTypes]);

  const neighboursById = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const l of graphData.links) {
      const s = endpointId(l.source);
      const t = endpointId(l.target);
      if (!s || !t) continue;
      let ss = map.get(s);
      if (!ss) {
        ss = new Set();
        map.set(s, ss);
      }
      ss.add(t);
      let ts = map.get(t);
      if (!ts) {
        ts = new Set();
        map.set(t, ts);
      }
      ts.add(s);
    }
    return map;
  }, [graphData]);

  // Configure d3 forces whenever graphData changes
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const charge = fg.d3Force('charge');
    if (charge && 'strength' in charge && typeof charge.strength === 'function') {
      (charge as unknown as { strength: (v: number) => void }).strength(-110);
    }
    const link = fg.d3Force('link');
    if (link && 'distance' in link && typeof link.distance === 'function') {
      (link as unknown as { distance: (fn: (l: FgLink) => number) => void }).distance((l) =>
        l.kind === 'together' ? 28 : l.kind === 'related' ? 45 : l.kind === 'person' ? 55 : 85,
      );
    }
    // gentle gravity keeps separate clusters on screen (Obsidian-style)
    const gx = forceX<FgNode>(0).strength(0.08);
    const gy = forceY<FgNode>(0).strength(0.08);
    (fg.d3Force as unknown as (name: string, f: unknown) => void)('x', gx);
    (fg.d3Force as unknown as (name: string, f: unknown) => void)('y', gy);
    fg.d3ReheatSimulation();
  }, [graphData]);

  // Reset initial fit flag when dataset was empty and becomes populated
  useEffect(() => {
    if (graphData.nodes.length === 0) {
      didInitialFitRef.current = false;
    }
  }, [graphData.nodes.length]);

  const toggleType = (t: ItemType) => {
    setEnabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  const isNodeHighlighted = useCallback(
    (id: string) => {
      if (!hoveredNodeId) return true;
      if (id === hoveredNodeId) return true;
      return neighboursById.get(hoveredNodeId)?.has(id) ?? false;
    },
    [hoveredNodeId, neighboursById],
  );

  const isLinkHighlighted = useCallback(
    (link: FgLink) => {
      if (!hoveredNodeId) return false;
      const s = endpointId(link.source);
      const t = endpointId(link.target);
      return s === hoveredNodeId || t === hoveredNodeId;
    },
    [hoveredNodeId],
  );

  const nodeCanvasObject = useCallback(
    (node: FgNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const id = String(node.id ?? '');
      const r = node.kind === 'capture' ? 2.5 : nodeRadius(node.weight);
      const highlighted = isNodeHighlighted(id);
      const isHovered = hoveredNodeId === id;
      const isSelected = selectedItemId === id;

      ctx.save();
      if (!highlighted) {
        ctx.globalAlpha = 0.14;
      } else if (node.done && !isHovered && !isSelected) {
        ctx.globalAlpha = 0.52;
      }

      if (node.kind === 'capture') {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = palette.faint;
        ctx.fill();
      } else if (node.kind === 'person') {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = palette.bg;
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, 1.8 / Math.max(globalScale, 0.7));
        ctx.strokeStyle = palette.ink;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? palette.tally : palette.ink;
        ctx.fill();
        if (isSelected || isHovered) {
          ctx.lineWidth = 2 / Math.max(globalScale, 0.8);
          ctx.strokeStyle = palette.ink;
          ctx.stroke();
        }
      }

      if (isHovered || isSelected || (globalScale > 1.6 && node.kind !== 'capture')) {
        const fontSize = 12 / globalScale;
        ctx.font = `400 ${fontSize}px "Source Serif 4", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = truncateLabel(node.label);
        const labelY = y + r + 3 / globalScale;
        ctx.fillStyle = withAlpha(palette.bg, 0.86);
        const metrics = ctx.measureText(label);
        const padX = 3 / globalScale;
        const padY = 1.5 / globalScale;
        ctx.fillRect(x - metrics.width / 2 - padX, labelY - padY, metrics.width + padX * 2, fontSize + padY * 2);
        ctx.fillStyle = palette.ink;
        ctx.fillText(label, x, labelY);
      }

      ctx.restore();
    },
    [hoveredNodeId, isNodeHighlighted, palette, selectedItemId],
  );

  const nodePointerAreaPaint = useCallback((node: FgNode, paintColor: string, ctx: CanvasRenderingContext2D) => {
    const x = node.x ?? 0;
    const y = node.y ?? 0;
    const r = (node.kind === 'capture' ? 2.5 : nodeRadius(node.weight)) + 4;
    ctx.fillStyle = paintColor;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const linkColor = useCallback(
    (link: FgLink) => {
      const active = isLinkHighlighted(link);
      const dimmed = hoveredNodeId !== null && !active;

      if (dimmed) return withAlpha(palette.faint, 0.12);
      if (active) return palette.ink;
      return palette.lineStrong;
    },
    [hoveredNodeId, isLinkHighlighted, palette],
  );

  const linkLineDash = useCallback((link: FgLink): number[] | null => (link.kind === 'person' ? [4, 4] : null), []);

  const linkDirectionalParticles = useCallback(
    (link: FgLink) => (isLinkHighlighted(link) ? 2 : 0),
    [isLinkHighlighted],
  );

  const linkDirectionalParticleColor = useCallback(() => palette.ink, [palette.ink]);

  const hoveredNode = useMemo(
    () => (hoveredNodeId ? (graphData.nodes.find((n) => n.id === hoveredNodeId) ?? null) : null),
    [graphData.nodes, hoveredNodeId],
  );

  return (
    <div className="ib-graph-page">
      <div className="ib-graph-header">
        <h1 className="ib-page-title">Graph</h1>
        <Guide view="graph" title="How this works" steps={GRAPH_GUIDE_STEPS} />
      </div>

      <div ref={containerRef} className="ib-graph-viewport">
        {graphData.nodes.length === 0 ? (
          <div className="ib-graph-empty">
            <div className="label">Graph is empty</div>
            <p className="ib-empty-copy">
              No items match the current graph filters. Enable more types or record items to see connections.
            </p>
          </div>
        ) : (
          <ForceGraph2D<GraphNode, GraphEdge>
            ref={fgRef}
            width={size.width}
            height={size.height}
            graphData={graphData}
            backgroundColor={palette.bg}
            nodeRelSize={1}
            nodeCanvasObject={nodeCanvasObject}
            nodePointerAreaPaint={nodePointerAreaPaint}
            linkColor={linkColor}
            linkWidth={(link) => (isLinkHighlighted(link) ? 1.6 : 1)}
            linkLineDash={linkLineDash}
            linkDirectionalParticles={linkDirectionalParticles}
            linkDirectionalParticleSpeed={0.006}
            linkDirectionalParticleWidth={2.2}
            linkDirectionalParticleColor={linkDirectionalParticleColor}
            d3AlphaDecay={0.028}
            d3VelocityDecay={0.32}
            cooldownTicks={180}
            onNodeHover={(node) => {
              setHoveredNodeId(node ? String(node.id ?? '') : null);
            }}
            onNodeClick={(node) => {
              if (node.kind === 'item' && node.id) {
                onSelectItem(String(node.id));
              } else if (node.kind === 'person' && typeof node.x === 'number' && typeof node.y === 'number') {
                fgRef.current?.centerAt(node.x, node.y, 350);
              }
            }}
            onEngineStop={() => {
              if (!didInitialFitRef.current && fgRef.current && graphData.nodes.length > 0) {
                didInitialFitRef.current = true;
                fgRef.current.zoomToFit(350, 48);
              }
            }}
          />
        )}

        <div className={`ib-graph-panel ${panelOpen ? 'is-open' : 'is-collapsed'}`}>
          <div className="ib-graph-panel-head">
            <div className="ib-graph-title">
              <span className="label">Graph</span>
              <span className="ib-muted-meta mono">{graphData.nodes.length}</span>
            </div>
            <div className="ib-graph-panel-actions">
              <button type="button" className="ib-text-link" onClick={() => fgRef.current?.zoomToFit(350, 48)}>
                Fit
              </button>
              <button
                type="button"
                className="ib-text-link"
                onClick={() => setPanelOpen((v) => !v)}
                aria-expanded={panelOpen}
              >
                {panelOpen ? 'Hide' : 'Filters'}
              </button>
            </div>
          </div>

          {panelOpen && (
            <div className="ib-graph-panel-body">
              <div className="ib-graph-types">
                {ITEM_TYPES.map((t) => {
                  const meta = TYPE_META[t];
                  const active = enabledTypes.has(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      className={`ib-chip ib-chip-xs ${active ? 'is-active' : ''}`}
                      style={{ '--chip-color': `var(${meta.cssVar})` } as React.CSSProperties}
                      onClick={() => toggleType(t)}
                    >
                      <span className="ib-chip-dot" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="ib-graph-toggles">
                <label className="ib-toggle-row">
                  <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
                  <span>Show done</span>
                </label>
                <label className="ib-toggle-row">
                  <input type="checkbox" checked={includePeople} onChange={(e) => setIncludePeople(e.target.checked)} />
                  <span>Show people</span>
                </label>
              </div>

              <label className="ib-slider-row">
                <span className="ib-slider-head">
                  <span>Similarity</span>
                  <span className="mono">{similarThreshold.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.15}
                  max={0.5}
                  step={0.01}
                  value={similarThreshold}
                  onChange={(e) => setSimilarThreshold(Number(e.target.value))}
                  className="ib-slider"
                />
              </label>

              <div className="ib-graph-legend">
                <span className="ib-legend-item">
                  <span className="ib-legend-line is-related" aria-hidden="true" />
                  Related
                </span>
                <span className="ib-legend-item">
                  <span className="ib-legend-line is-together" aria-hidden="true" />
                  Together
                </span>
                <span className="ib-legend-item">
                  <span className="ib-legend-line is-person" aria-hidden="true" />
                  Person
                </span>
                <span className="ib-legend-item">
                  <span className="ib-legend-line is-similar" aria-hidden="true" />
                  Similar
                </span>
                <span className="ib-legend-item">
                  <span className="ib-person-ring" aria-hidden="true" />
                  Person node
                </span>
              </div>
            </div>
          )}
        </div>

        {hoveredNode && (
          <div className="ib-graph-hover-bar" aria-live="polite">
            <span
              className="ib-linked-dot"
              style={{
                backgroundColor: hoveredNode.type ? `var(${TYPE_META[hoveredNode.type].cssVar})` : 'var(--ink)',
              }}
            />
            <span className="ib-graph-hover-text">{hoveredNode.label}</span>
            {hoveredNode.kind === 'item' && <span className="ib-graph-hover-hint">Click to edit</span>}
          </div>
        )}
      </div>
    </div>
  );
}
