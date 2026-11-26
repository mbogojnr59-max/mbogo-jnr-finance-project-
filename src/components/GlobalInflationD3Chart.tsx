import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { StudioTheme } from '../types/studio';

export interface BufferInflationContext {
  activeDomain: string;
  activeSymbol: string;
  headlineCpiAnchor: number;
  coreCpiAnchor: number;
  policyTargetAnchor: number;
  volatilityScale: number;
  regimeTag: string;
}

export function extractInflationBufferContext(codeExcerpt: string): BufferInflationContext {
  const tail = codeExcerpt.slice(-4500);

  const matchNum = (regex: RegExp): number | null => {
    const matches = [...tail.matchAll(new RegExp(regex.source, 'gi'))];
    if (matches.length === 0) return null;
    const last = matches[matches.length - 1];
    const parsed = parseFloat(last[1]);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const headline =
    matchNum(/headline(?:_cpi|Cpi)(?:_pct|Pct)?\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/) ??
    matchNum(/observed_cpi_pct\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/) ??
    4.2;

  const core =
    matchNum(/core(?:_cpi|Cpi)(?:_pct|Pct)?\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/) ??
    Math.max(1.5, Number((headline * 0.82).toFixed(2)));

  const target =
    matchNum(/inflation(?:_target|Target)(?:_pct|Pct)?\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/) ?? 2.2;

  // Detect current active symbol near end of stream
  const symMatches = [
    ...tail.matchAll(/(?:function|def|func|fn|class|interface|struct)\s+([A-Za-z_]\w*)/g),
  ];
  const activeSymbol =
    symMatches.length > 0 ? symMatches[symMatches.length - 1][1] : 'sovereignCohort';

  let activeDomain = 'Macroeconomics & Global Inflation';
  let volatilityScale = 0.28;
  let regimeTag = 'ANCHORED_MODERATION';

  if (/carbon|greenium|solar|lcoe|transition/i.test(tail.slice(-1400))) {
    activeDomain = 'Energy Transition & Greenflation';
    volatilityScale = 0.36;
    regimeTag = 'TRANSITION_COST_SHIFT';
  } else if (/wacc|dcf|npv|irr|capex|valuation/i.test(tail.slice(-1400))) {
    activeDomain = 'Corporate Cost of Capital & Discounting';
    volatilityScale = 0.24;
    regimeTag = 'DISCOUNT_RATE_SENSITIVE';
  } else if (/working_capital|ccc|dio|dso|var|liquidity/i.test(tail.slice(-1400))) {
    activeDomain = 'Working Capital & Price Pass-Through';
    volatilityScale = 0.32;
    regimeTag = 'MARGIN_COMPRESSION_WATCH';
  } else if (/fintech|payment|inclusion|mobile_money|remittance/i.test(tail.slice(-1400))) {
    activeDomain = 'Digital Payments & Velocity of Money';
    volatilityScale = 0.22;
    regimeTag = 'DIGITAL_VELOCITY_EXPANSION';
  } else if (headline >= 6.0) {
    activeDomain = 'Public Debt, Deficits & Inflation Pressure';
    volatilityScale = 0.45;
    regimeTag = 'ELEVATED_CPI_PRESSURE';
  }

  return {
    activeDomain,
    activeSymbol,
    headlineCpiAnchor: Math.min(18, Math.max(0.8, headline)),
    coreCpiAnchor: Math.min(16, Math.max(0.6, core)),
    policyTargetAnchor: Math.min(8, Math.max(1.0, target)),
    volatilityScale,
    regimeTag,
  };
}

interface GlobalInflationPoint {
  step: number;
  label: string;
  headline: number;
  core: number;
  target: number;
  upperBand: number;
  lowerBand: number;
}

interface GlobalInflationD3ChartProps {
  theme: StudioTheme;
  tick: number;
  bufferContext: BufferInflationContext;
  userCpiAdjustment: number;
}

export const GlobalInflationD3Chart: React.FC<GlobalInflationD3ChartProps> = ({
  theme,
  tick,
  bufferContext,
  userCpiAdjustment,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [width, setWidth] = useState(560);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 120) setWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = useMemo<GlobalInflationPoint[]>(() => {
    const points: GlobalInflationPoint[] = [];
    const totalPoints = 20;
    const anchorHeadline = Math.max(0.8, (bufferContext.headlineCpiAnchor + userCpiAdjustment) * 0.5);
    const anchorCore = Math.max(0.6, (bufferContext.coreCpiAnchor + userCpiAdjustment * 0.65) * 0.52);

    for (let i = 0; i < totalPoints; i++) {
      const t = tick + i;
      const waveA = Math.sin(t * 0.34) * bufferContext.volatilityScale * 1.35;
      const waveB = Math.cos(t * 0.21) * bufferContext.volatilityScale * 0.9;
      const shock = Math.sin(t * 0.72) * 0.22;

      const progressFade = Math.exp(-i * 0.055);
      const headline = Math.max(
        0.5,
        bufferContext.policyTargetAnchor +
          (anchorHeadline - bufferContext.policyTargetAnchor) * (0.65 + 0.35 * progressFade) +
          waveA +
          shock
      );
      const core = Math.max(
        0.5,
        bufferContext.policyTargetAnchor +
          (anchorCore - bufferContext.policyTargetAnchor) * (0.7 + 0.3 * progressFade) +
          waveB
      );
      const spread = 0.45 + (i / totalPoints) * bufferContext.volatilityScale * 2.1;

      const yr = 2024 + Math.floor((t % 40) / 4);
      const q = (t % 4) + 1;

      points.push({
        step: i,
        label: `${yr} Q${q}`,
        headline: Number(headline.toFixed(2)),
        core: Number(core.toFixed(2)),
        target: Number(bufferContext.policyTargetAnchor.toFixed(2)),
        upperBand: Number((headline + spread).toFixed(2)),
        lowerBand: Number(Math.max(0.2, headline - spread).toFixed(2)),
      });
    }
    return points;
  }, [tick, bufferContext, userCpiAdjustment]);

  const height = 210;
  const margin = { top: 16, right: 20, bottom: 28, left: 40 };
  const innerWidth = Math.max(180, width - margin.left - margin.right);
  const innerHeight = height - margin.top - margin.bottom;

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const xScale = d3
      .scaleLinear()
      .domain([0, data.length - 1])
      .range([0, innerWidth]);

    const maxY = Math.max(
      6,
      d3.max(data, (d) => Math.max(d.upperBand, d.core, d.target)) ?? 10
    );
    const yScale = d3
      .scaleLinear()
      .domain([0, Math.ceil(maxY * 1.12)])
      .nice()
      .range([innerHeight, 0]);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Gridlines
    const yTicks = yScale.ticks(4);
    g.selectAll('.grid-line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', theme.border)
      .attr('stroke-dasharray', '3 3');

    // Confidence Fan Area around Headline CPI
    const areaGen = d3
      .area<GlobalInflationPoint>()
      .x((d) => xScale(d.step))
      .y0((d) => yScale(d.lowerBand))
      .y1((d) => yScale(d.upperBand))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(data)
      .attr('fill', theme.accent)
      .attr('fill-opacity', 0.12)
      .attr('d', areaGen);

    // Target Anchor Line
    const targetLine = d3
      .line<GlobalInflationPoint>()
      .x((d) => xScale(d.step))
      .y((d) => yScale(d.target));

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', theme.muted)
      .attr('stroke-width', 1.4)
      .attr('stroke-dasharray', '4 4')
      .attr('d', targetLine);

    // Core Sticky Inflation Line
    const coreLine = d3
      .line<GlobalInflationPoint>()
      .x((d) => xScale(d.step))
      .y((d) => yScale(d.core))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', theme.accentSecondary)
      .attr('stroke-width', 2)
      .attr('d', coreLine);

    // Global Headline CPI Line
    const headlineLine = d3
      .line<GlobalInflationPoint>()
      .x((d) => xScale(d.step))
      .y((d) => yScale(d.headline))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', theme.accent)
      .attr('stroke-width', 2.5)
      .attr('d', headlineLine);

    // Terminal focus dot
    const last = data[data.length - 1];
    if (last) {
      g.append('circle')
        .attr('cx', xScale(last.step))
        .attr('cy', yScale(last.headline))
        .attr('r', 4)
        .attr('fill', theme.accent);
    }

    // Axes
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickFormat((d) => `${d}%`);

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.selectAll('path, line').attr('stroke', theme.border);
    yAxisGroup
      .selectAll('text')
      .attr('fill', theme.muted)
      .style('font-size', '10px')
      .style('font-family', 'JetBrains Mono, monospace');

    const xTickIndices = [0, 5, 10, 15, data.length - 1];
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(xTickIndices)
      .tickFormat((d) => data[Number(d)]?.label ?? '');

    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisGroup.selectAll('path, line').attr('stroke', theme.border);
    xAxisGroup
      .selectAll('text')
      .attr('fill', theme.muted)
      .style('font-size', '10px')
      .style('font-family', 'JetBrains Mono, monospace');

    // Interactive hover vertical guide
    if (hoverIdx !== null && data[hoverIdx]) {
      const pt = data[hoverIdx];
      const hx = xScale(pt.step);
      g.append('line')
        .attr('x1', hx)
        .attr('x2', hx)
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke', theme.text)
        .attr('stroke-opacity', 0.35)
        .attr('stroke-dasharray', '2 2');

      g.append('circle')
        .attr('cx', hx)
        .attr('cy', yScale(pt.headline))
        .attr('r', 4.5)
        .attr('fill', theme.accent)
        .attr('stroke', theme.bg)
        .attr('stroke-width', 1.5);

      g.append('circle')
        .attr('cx', hx)
        .attr('cy', yScale(pt.core))
        .attr('r', 4)
        .attr('fill', theme.accentSecondary)
        .attr('stroke', theme.bg)
        .attr('stroke-width', 1.5);
    }
  }, [data, innerWidth, innerHeight, margin.left, margin.top, theme, hoverIdx]);

  const activePoint = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <div
      ref={containerRef}
      className="rounded-lg border p-3.5 space-y-2"
      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">
            Global Inflationary Trends (D3 Live Buffer-Synced Feed)
          </div>
          <div className="text-xs" style={{ color: theme.muted }}>
            Synced to <span className="font-mono-code" style={{ color: theme.text }}>{bufferContext.activeSymbol}</span> · {bufferContext.activeDomain}
          </div>
        </div>

        {activePoint && (
          <div className="flex items-center gap-3 text-xs tabular-nums font-mono-code">
            <span style={{ color: theme.accent }}>
              Headline: <strong>{activePoint.headline}%</strong>
            </span>
            <span style={{ color: theme.accentSecondary }}>
              Core: <strong>{activePoint.core}%</strong>
            </span>
            <span style={{ color: theme.muted }}>
              Target: {activePoint.target}%
            </span>
          </div>
        )}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          className="w-full block overflow-visible cursor-crosshair"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = e.clientX - rect.left - margin.left;
            const ratio = Math.max(0, Math.min(1, relX / Math.max(1, innerWidth)));
            setHoverIdx(Math.round(ratio * (data.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums" style={{ color: theme.muted }}>
        <span>
          Buffer Anchor: Headline {bufferContext.headlineCpiAnchor.toFixed(2)}% · Core {bufferContext.coreCpiAnchor.toFixed(2)}%
        </span>
        <span>
          Regime: {bufferContext.regimeTag}
        </span>
      </div>
    </div>
  );
};
