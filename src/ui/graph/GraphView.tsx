import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  clamp,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Text as SvgText, type CircleProps, type LineProps, type TextProps } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import type { EdgeKind, Graph, GraphNode } from '../../core/graph';
import { FONTS, MOTION, usePalette, useTypeColor } from '../theme';

const CANVAS = 2400;
const HALF = CANVAS / 2;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedSvgText = Animated.createAnimatedComponent(SvgText);

interface SimNode extends GraphNode, SimulationNodeDatum {}
interface SimEdge extends SimulationLinkDatum<SimNode> {
  kind: EdgeKind;
  strength: number;
}

export function nodeRadius(weight: number): number {
  return 4 + 2 * Math.sqrt(Math.max(1, weight));
}

function edgeOpacity(kind: EdgeKind): number {
  switch (kind) {
    case 'related':
      return 0.55;
    case 'person':
      return 0.38;
    case 'together':
      return 0.28;
    case 'similar':
      return 0.16;
  }
}

function shortLabel(s: string, max = 22): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const GraphEdgeView = React.memo(function GraphEdgeView({
  srcIdx,
  tgtIdx,
  posSv,
  stroke,
  opacity,
  strokeWidth,
}: {
  srcIdx: number;
  tgtIdx: number;
  posSv: SharedValue<number[]>;
  stroke: string;
  opacity: number;
  strokeWidth: number;
}) {
  const animatedProps = useAnimatedProps<LineProps>(() => {
    const arr = posSv.value;
    return {
      x1: arr[srcIdx * 2] ?? 0,
      y1: arr[srcIdx * 2 + 1] ?? 0,
      x2: arr[tgtIdx * 2] ?? 0,
      y2: arr[tgtIdx * 2 + 1] ?? 0,
    };
  }, [srcIdx, tgtIdx]);

  return (
    <AnimatedLine
      animatedProps={animatedProps}
      stroke={stroke}
      strokeOpacity={opacity}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  );
});

const GraphNodeView = React.memo(function GraphNodeView({
  index,
  node,
  posSv,
  fill,
  stroke,
  strokeWidth,
  opacity,
  selected,
  showLabel,
  labelColor,
  ringColor,
}: {
  index: number;
  node: GraphNode;
  posSv: SharedValue<number[]>;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  selected: boolean;
  showLabel: boolean;
  labelColor: string;
  ringColor: string;
}) {
  const r = node.kind === 'capture' ? 3 : nodeRadius(node.weight);

  const circleProps = useAnimatedProps<CircleProps>(() => {
    const arr = posSv.value;
    return {
      cx: arr[index * 2] ?? 0,
      cy: arr[index * 2 + 1] ?? 0,
    };
  }, [index]);

  const ringProps = useAnimatedProps<CircleProps>(() => {
    const arr = posSv.value;
    return {
      cx: arr[index * 2] ?? 0,
      cy: arr[index * 2 + 1] ?? 0,
    };
  }, [index]);

  const textProps = useAnimatedProps<TextProps>(() => {
    const arr = posSv.value;
    return {
      x: arr[index * 2] ?? 0,
      y: (arr[index * 2 + 1] ?? 0) + r + 11,
    };
  }, [index, r]);

  return (
    <>
      {selected ? (
        <AnimatedCircle
          animatedProps={ringProps}
          r={r + 5}
          fill="none"
          stroke={ringColor}
          strokeWidth={1.5}
          strokeOpacity={0.9}
        />
      ) : null}
      <AnimatedCircle
        animatedProps={circleProps}
        r={r}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
      />
      {showLabel ? (
        <AnimatedSvgText
          animatedProps={textProps}
          fill={labelColor}
          opacity={opacity}
          fontSize={10}
          fontFamily={node.kind === 'person' ? FONTS.monoBold : FONTS.medium}
          textAnchor="middle"
        >
          {node.kind === 'person' ? `@${shortLabel(node.label, 16)}` : shortLabel(node.label, 22)}
        </AnimatedSvgText>
      ) : null}
    </>
  );
});

export interface GraphViewProps {
  graph: Graph;
  selectedId: string | null;
  onSelectNode: (id: string | null) => void;
  onOpenItem: (id: string) => void;
  recenterSignal?: number;
}

export function GraphView({
  graph,
  selectedId,
  onSelectNode,
  onOpenItem,
  recenterSignal = 0,
}: GraphViewProps) {
  const p = usePalette();
  const typeColor = useTypeColor();
  const reducedMotion = useReducedMotion();

  const [viewport, setViewport] = useState({ width: 360, height: 500 });
  const vpW = useSharedValue(360);
  const vpH = useSharedValue(500);
  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const scale = useSharedValue(1);
  const posSv = useSharedValue<number[]>([]);

  const simNodesRef = useRef<SimNode[]>([]);
  const nodeIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    graph.nodes.forEach((n, idx) => m.set(n.id, idx));
    return m;
  }, [graph.nodes]);

  const neighbors = useMemo(() => {
    const set = new Set<string>();
    if (!selectedId) return set;
    set.add(selectedId);
    for (const e of graph.edges) {
      if (e.source === selectedId) set.add(e.target);
      else if (e.target === selectedId) set.add(e.source);
    }
    return set;
  }, [graph.edges, selectedId]);

  useEffect(() => {
    if (recenterSignal === 0) return;
    if (reducedMotion) {
      panX.set(0);
      panY.set(0);
      scale.set(1);
    } else {
      panX.set(withSpring(0, MOTION.springSoft));
      panY.set(withSpring(0, MOTION.springSoft));
      scale.set(withSpring(1, MOTION.springSoft));
    }
  }, [panX, panY, recenterSignal, reducedMotion, scale]);

  useEffect(() => {
    if (!graph.nodes.length) {
      simNodesRef.current = [];
      posSv.set([]);
      return;
    }

    const simNodes: SimNode[] = graph.nodes.map((n, i) => {
      const angle = i * 2.39996;
      const rad = 14 * Math.sqrt(i + 1);
      return {
        ...n,
        x: Math.cos(angle) * rad,
        y: Math.sin(angle) * rad,
      };
    });
    const simEdges: SimEdge[] = graph.edges.map((e) => ({
      source: e.source,
      target: e.target,
      kind: e.kind,
      strength: e.strength,
    }));
    simNodesRef.current = simNodes;

    const pushPositions = () => {
      const coords = new Array<number>(simNodes.length * 2);
      for (let i = 0; i < simNodes.length; i++) {
        const node = simNodes[i];
        coords[i * 2] = node?.x ?? 0;
        coords[i * 2 + 1] = node?.y ?? 0;
      }
      posSv.set(coords);
    };

    const sim = forceSimulation<SimNode, SimEdge>(simNodes)
      .force(
        'link',
        forceLink<SimNode, SimEdge>(simEdges)
          .id((d) => d.id)
          .distance((e) => (e.kind === 'related' ? 54 : e.kind === 'person' ? 62 : 78))
          .strength((e) => e.strength * 0.65),
      )
      .force('charge', forceManyBody<SimNode>().strength(-145).distanceMax(280))
      .force('center', forceCenter<SimNode>(0, 0))
      .force(
        'collide',
        forceCollide<SimNode>().radius((d) => nodeRadius(d.weight) + 7),
      )
      .force('x', forceX<SimNode>(0).strength(0.055))
      .force('y', forceY<SimNode>(0).strength(0.055))
      .alphaDecay(0.035)
      .alphaMin(0.004);

    // Pre-settle slightly so the initial frame is structured
    sim.tick(45);
    pushPositions();

    sim.on('tick', pushPositions);
    sim.on('end', () => {
      pushPositions();
      sim.stop();
    });

    return () => {
      sim.stop();
    };
  }, [graph.edges, graph.nodes, posSv]);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setViewport({ width, height });
        vpW.set(width);
        vpH.set(height);
      }
    },
    [vpH, vpW],
  );

  const handleTapAt = useCallback(
    (tapX: number, tapY: number, curPanX: number, curPanY: number, curScale: number, isDouble: boolean) => {
      const gx = (tapX - viewport.width / 2 - curPanX) / curScale;
      const gy = (tapY - viewport.height / 2 - curPanY) / curScale;
      const nodes = simNodesRef.current;

      let best: SimNode | null = null;
      let bestDist = Infinity;
      const hitPad = 20 / Math.max(0.55, curScale);
      for (const n of nodes) {
        const nx = n.x ?? 0;
        const ny = n.y ?? 0;
        const d = Math.hypot(gx - nx, gy - ny);
        const threshold = nodeRadius(n.weight) + hitPad;
        if (d <= threshold && d < bestDist) {
          best = n;
          bestDist = d;
        }
      }

      if (!best) {
        if (!isDouble && selectedId !== null) {
          onSelectNode(null);
        }
        return;
      }

      void Haptics.selectionAsync();
      if (isDouble && best.kind === 'item') {
        onSelectNode(best.id);
        onOpenItem(best.id);
      } else {
        onSelectNode(best.id);
      }
    },
    [onOpenItem, onSelectNode, selectedId, viewport.height, viewport.width],
  );

  const pan = usePanGesture({
    minDistance: 4,
    onUpdate: (e) => {
      'worklet';
      panX.set(panX.get() + e.changeX);
      panY.set(panY.get() + e.changeY);
    },
  });

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      const nextScale = clamp(scale.value * e.scaleChange, 0.3, 4.5);
      const ratio = nextScale / scale.value;
      const fx = e.focalX - vpW.value / 2;
      const fy = e.focalY - vpH.value / 2;
      panX.set(fx - (fx - panX.value) * ratio);
      panY.set(fy - (fy - panY.value) * ratio);
      scale.set(nextScale);
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDistance: 18,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(handleTapAt, e.x, e.y, panX.value, panY.value, scale.value, true);
    },
  });

  const singleTap = useTapGesture({
    numberOfTaps: 1,
    maxDistance: 14,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(handleTapAt, e.x, e.y, panX.value, panY.value, scale.value, false);
    },
  });

  const taps = useExclusiveGestures(doubleTap, singleTap);
  const composed = useSimultaneousGestures(pan, pinch, taps);

  const canvasStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: panX.value },
      { translateY: panY.value },
      { scale: scale.value },
    ],
  }));

  const canvasOffsetStyle = useMemo(
    () => ({
      left: (viewport.width - CANVAS) / 2,
      top: (viewport.height - CANVAS) / 2,
    }),
    [viewport.height, viewport.width],
  );

  const hasSelection = selectedId !== null;

  return (
    <View style={styles.container} onLayout={handleLayout}>
      <GestureDetector gesture={composed}>
        <View style={styles.gestureArea}>
          <Animated.View style={[styles.canvasWrap, canvasOffsetStyle, canvasStyle]}>
            <Svg width={CANVAS} height={CANVAS} viewBox={`${-HALF} ${-HALF} ${CANVAS} ${CANVAS}`}>
              {graph.edges.map((e) => {
                const sIdx = nodeIndexMap.get(e.source);
                const tIdx = nodeIndexMap.get(e.target);
                if (sIdx == null || tIdx == null) return null;
                const isIncident =
                  hasSelection && (e.source === selectedId || e.target === selectedId);
                const opacity = hasSelection
                  ? isIncident
                    ? Math.max(0.75, edgeOpacity(e.kind))
                    : 0.04
                  : edgeOpacity(e.kind);
                return (
                  <GraphEdgeView
                    key={`${e.source}|${e.target}`}
                    srcIdx={sIdx}
                    tgtIdx={tIdx}
                    posSv={posSv}
                    stroke={isIncident ? p.ink : p.muted}
                    opacity={opacity}
                    strokeWidth={e.kind === 'related' || isIncident ? 1.4 : 1}
                  />
                );
              })}
              {graph.nodes.map((node, index) => {
                const isSelected = node.id === selectedId;
                const isNeighbor = neighbors.has(node.id);
                const isPerson = node.kind === 'person';
                const isCapture = node.kind === 'capture';
                const nodeColor = isCapture ? p.faint : isPerson || !node.type ? p.ink : typeColor(node.type);
                const baseOpacity = node.done && !isSelected && !isNeighbor ? 0.45 : 1;
                const opacity = hasSelection ? (isNeighbor ? 1 : 0.14) : baseOpacity;
                const showLabel =
                  isSelected ||
                  (hasSelection && isNeighbor) ||
                  (!isCapture && !hasSelection && (isPerson || node.weight > 1 || graph.nodes.length <= 18));

                return (
                  <GraphNodeView
                    key={node.id}
                    index={index}
                    node={node}
                    posSv={posSv}
                    fill={isPerson ? p.bg : nodeColor}
                    stroke={isPerson ? p.ink : p.bg}
                    strokeWidth={isPerson ? 2 : 1}
                    opacity={opacity}
                    selected={isSelected}
                    showLabel={showLabel}
                    labelColor={isSelected ? p.ink : p.muted}
                    ringColor={p.ink}
                  />
                );
              })}
            </Svg>
          </Animated.View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  gestureArea: {
    flex: 1,
  },
  canvasWrap: {
    position: 'absolute',
    width: CANVAS,
    height: CANVAS,
  },
});
