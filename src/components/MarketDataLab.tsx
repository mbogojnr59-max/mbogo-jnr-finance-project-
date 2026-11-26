import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Coins,
  Leaf,
  Pause,
  Play,
  RotateCcw,
  Send,
  Smartphone,
} from 'lucide-react';
import type { EconomicsDomainId, StudioTheme } from '../types/studio';
import {
  extractInflationBufferContext,
  GlobalInflationD3Chart,
} from './GlobalInflationD3Chart';

interface MarketDataLabProps {
  theme: StudioTheme;
  codeContextText: string;
  isDocked: boolean;
  onToggleDock: () => void;
  onStreamScenarioCode: (code: string, label: string) => void;
}

interface DomainTab {
  id: EconomicsDomainId;
  label: string;
  icon: React.ReactNode;
}

const DOMAIN_TABS: DomainTab[] = [
  { id: 'public_debt_inflation', label: 'Public Debt & Inflation', icon: <Building2 className="w-3.5 h-3.5" /> },
  { id: 'risk_working_capital', label: 'Risk & Working Capital', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'fintech_inclusion', label: 'FinTech & Inclusion', icon: <Smartphone className="w-3.5 h-3.5" /> },
  { id: 'sustainable_transition', label: 'Sustainable Finance', icon: <Leaf className="w-3.5 h-3.5" /> },
  { id: 'corporate_valuation', label: 'Corporate Valuation', icon: <Coins className="w-3.5 h-3.5" /> },
];

type MacroShockPreset = 'baseline' | 'inflation_spike' | 'rate_cut' | 'carbon_surge';

export const MarketDataLab: React.FC<MarketDataLabProps> = ({
  theme,
  codeContextText,
  isDocked,
  onToggleDock,
  onStreamScenarioCode,
}) => {
  const [activeDomain, setActiveDomain] = useState<EconomicsDomainId>('public_debt_inflation');
  const [liveFeedActive, setLiveFeedActive] = useState(true);
  const [tick, setTick] = useState(0);
  const [shockPreset, setShockPreset] = useState<MacroShockPreset>('baseline');

  const bufferContext = useMemo(
    () => extractInflationBufferContext(codeContextText),
    [codeContextText]
  );

  // 1. Public Debt & Inflation parameters
  const [initialDebt, setInitialDebt] = useState(72);
  const [primaryBalance, setPrimaryBalance] = useState(-1.6);
  const [realRate, setRealRate] = useState(2.4);
  const [realGrowth, setRealGrowth] = useState(3.1);
  const [cpiHeadline, setCpiHeadline] = useState(4.2);

  // 2. Financial Risk & Working Capital parameters
  const [dioDays, setDioDays] = useState(42);
  const [dsoDays, setDsoDays] = useState(48);
  const [dpoDays, setDpoDays] = useState(39);
  const [cashFlowVol, setCashFlowVol] = useState(22);

  // 3. FinTech & Inclusion parameters
  const [paymentFeeBps, setPaymentFeeBps] = useState(65);
  const [agentDensity, setAgentDensity] = useState(18);
  const [creditScoreLift, setCreditScoreLift] = useState(28);

  // 4. Sustainable Finance & Energy Transition parameters
  const [carbonPrice, setCarbonPrice] = useState(85);
  const [greeniumBps, setGreeniumBps] = useState(18);
  const [solarLearningPct, setSolarLearningPct] = useState(14);

  // 5. Corporate Valuation & Capital Budgeting parameters
  const [waccPct, setWaccPct] = useState(9.6);
  const [terminalGrowthPct, setTerminalGrowthPct] = useState(2.6);
  const [initialCapexM, setInitialCapexM] = useState(140);
  const [fcffGrowthPct, setFcffGrowthPct] = useState(7.5);

  useEffect(() => {
    if (!liveFeedActive) return;
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 10000);
    }, 1100);
    return () => window.clearInterval(id);
  }, [liveFeedActive]);

  const applyShockPreset = (preset: MacroShockPreset) => {
    setShockPreset(preset);
    if (preset === 'baseline') {
      setInitialDebt(72);
      setPrimaryBalance(-1.6);
      setRealRate(2.4);
      setRealGrowth(3.1);
      setCpiHeadline(4.2);
      setCarbonPrice(85);
      setWaccPct(9.6);
    } else if (preset === 'inflation_spike') {
      setRealRate(4.1);
      setRealGrowth(1.5);
      setCpiHeadline(7.9);
      setPrimaryBalance(-2.8);
      setWaccPct(11.8);
    } else if (preset === 'rate_cut') {
      setRealRate(1.1);
      setRealGrowth(3.8);
      setCpiHeadline(2.4);
      setPrimaryBalance(-0.8);
      setWaccPct(8.2);
    } else if (preset === 'carbon_surge') {
      setCarbonPrice(145);
      setGreeniumBps(29);
      setSolarLearningPct(19);
    }
  };

  // Micro-market oscillation from live tick (deterministic sinusoidal + harmonic drift)
  const liveJitter = useMemo(() => Math.sin(tick * 0.55) * 0.14 + Math.cos(tick * 0.23) * 0.08, [tick]);

  // Derived computations per domain
  const debtSeries = useMemo(() => {
    const r = (realRate + liveJitter * 0.4) / 100;
    const g = realGrowth / 100;
    const points: Array<{ year: number; baseline: number; stress: number; taylorRate: number; cpi: number }> = [];
    let dBase = initialDebt;
    let dStress = initialDebt;
    let cpi = cpiHeadline + liveJitter * 0.35;

    for (let yr = 0; yr <= 10; yr++) {
      const taylor = Math.max(0.5, 2.0 + cpi + 0.5 * (cpi - 2.5) + 0.5 * (realGrowth - 2.5));
      points.push({
        year: 2026 + yr,
        baseline: Number(dBase.toFixed(1)),
        stress: Number(dStress.toFixed(1)),
        taylorRate: Number(taylor.toFixed(2)),
        cpi: Number(cpi.toFixed(2)),
      });
      dBase = dBase * ((1 + r) / (1 + g)) - primaryBalance;
      dStress = dStress * ((1 + r + 0.018) / (1 + Math.max(0.005, g - 0.011))) - (primaryBalance - 1.1);
      cpi = Math.max(1.6, cpi - 0.24 * Math.max(0, taylor - 4.4));
    }
    return points;
  }, [initialDebt, primaryBalance, realRate, realGrowth, cpiHeadline, liveJitter]);

  const cccDays = dioDays + dsoDays - dpoDays;
  const var99Million = useMemo(() => {
    const exposure = (185 / 365) * Math.max(5, Math.abs(cccDays));
    const vol = (cashFlowVol + liveJitter * 2.5) / 100;
    return Number((exposure * vol * Math.sqrt(30 / 252) * 2.3263).toFixed(2));
  }, [cccDays, cashFlowVol, liveJitter]);

  const varBins = useMemo(() => {
    const bins: Array<{ label: string; density: number; isTail: boolean }> = [];
    for (let i = -4; i <= 4; i++) {
      const z = i * 0.65;
      const density = Math.exp(-0.5 * z * z) * (1 + (i === -3 ? Math.abs(liveJitter) * 0.4 : 0));
      bins.push({
        label: `${(i * var99Million * 0.28).toFixed(1)}M`,
        density,
        isTail: i <= -2,
      });
    }
    return bins;
  }, [var99Million, liveJitter]);

  const inclusionSeries = useMemo(() => {
    const feeFactor = Math.max(0.2, (120 - paymentFeeBps) / 100);
    const infraFactor = (agentDensity + creditScoreLift * 0.5) / 30;
    const k = 0.42 * feeFactor * infraFactor;
    return [2026, 2027, 2028, 2029, 2030, 2031].map((yr, idx) => {
      const inclusion = 48 + (48 / (1 + Math.exp(-k * (idx - 1.4))));
      const mobileTps = Math.round(850 * (1 + idx * 0.34) * feeFactor + tick % 19);
      return { year: yr, inclusionPct: Number(inclusion.toFixed(1)), mobileTps };
    });
  }, [paymentFeeBps, agentDensity, creditScoreLift, tick]);

  const lcoeSeries = useMemo(() => {
    return [0, 30, 60, 90, 120, 150, 180].map((cPrice) => {
      const solar = 44 * (1 - solarLearningPct / 100 * 0.45) - greeniumBps * 0.12 + liveJitter * 0.6;
      const coal = 58 + 0.88 * cPrice;
      return { carbon: cPrice, solar: Number(solar.toFixed(1)), coal: Number(coal.toFixed(1)) };
    });
  }, [solarLearningPct, greeniumBps, liveJitter]);

  const valuationMetrics = useMemo(() => {
    const w = Math.max(0.035, (waccPct + liveJitter * 0.25) / 100);
    const g = Math.min(w - 0.012, terminalGrowthPct / 100);
    const fg = fcffGrowthPct / 100;
    const baseFcff = 26;
    let pv = 0;
    const yearlyFcff: number[] = [];
    for (let t = 1; t <= 5; t++) {
      const fcf = baseFcff * Math.pow(1 + fg, t - 1);
      yearlyFcff.push(Number(fcf.toFixed(1)));
      pv += fcf / Math.pow(1 + w, t);
    }
    const tv = (yearlyFcff[4] * (1 + g)) / (w - g);
    const pvTv = tv / Math.pow(1 + w, 5);
    const ev = pv + pvTv;
    const npv = ev - initialCapexM;
    return {
      ev: Number(ev.toFixed(1)),
      npv: Number(npv.toFixed(1)),
      pi: Number((ev / Math.max(1, initialCapexM)).toFixed(2)),
      yearlyFcff,
      npvCurve: [6, 8, 10, 12, 14, 16].map((ratePct) => {
        const r = ratePct / 100;
        let curvePv = 0;
        for (let t = 1; t <= 5; t++) curvePv += yearlyFcff[t - 1] / Math.pow(1 + r, t);
        const curveTv = (yearlyFcff[4] * (1 + Math.min(r - 0.01, g))) / Math.max(0.01, r - Math.min(r - 0.01, g));
        return {
          ratePct,
          npv: Number((curvePv + curveTv / Math.pow(1 + r, 5) - initialCapexM).toFixed(1)),
        };
      }),
    };
  }, [waccPct, terminalGrowthPct, fcffGrowthPct, initialCapexM, liveJitter]);

  const handleStreamModel = () => {
    let generated = '';
    if (activeDomain === 'public_debt_inflation') {
      generated = `\n// Live Scenario: Public Debt & Inflation (${shockPreset})\nexport function projectSovereignDebtPath() {\n  let debtGdp = ${initialDebt};\n  const realRate = ${(realRate / 100).toFixed(4)};\n  const realGrowth = ${(realGrowth / 100).toFixed(4)};\n  const primaryBalance = ${primaryBalance};\n  const cpiStart = ${cpiHeadline};\n  return Array.from({ length: 10 }, (_, yr) => {\n    debtGdp = debtGdp * ((1 + realRate) / (1 + realGrowth)) - primaryBalance;\n    return { year: 2027 + yr, debtToGdp: Number(debtGdp.toFixed(2)), cpiRef: cpiStart };\n  });\n}\n`;
    } else if (activeDomain === 'risk_working_capital') {
      generated = `\n// Live Scenario: Working Capital & VaR 99%\nexport function evaluateLiquidityRisk() {\n  const dio = ${dioDays}, dso = ${dsoDays}, dpo = ${dpoDays};\n  const ccc = dio + dso - dpo;\n  const vol = ${(cashFlowVol / 100).toFixed(3)};\n  const var99UsdMillions = ${var99Million};\n  return { cashConversionDays: ccc, vol, var99UsdMillions };\n}\n`;
    } else if (activeDomain === 'fintech_inclusion') {
      generated = `\n// Live Scenario: FinTech Digital Payments & Inclusion\nexport function modelInclusionElasticity() {\n  const feeBps = ${paymentFeeBps};\n  const agentsPer10k = ${agentDensity};\n  const creditLiftPct = ${creditScoreLift};\n  return { feeBps, agentsPer10k, projected2031InclusionPct: ${inclusionSeries[5]?.inclusionPct ?? 88} };\n}\n`;
    } else if (activeDomain === 'sustainable_transition') {
      generated = `\n// Live Scenario: Sustainable Finance & Energy Transition\nexport function evaluateCarbonTransition() {\n  const carbonPriceUsd = ${carbonPrice};\n  const greeniumBps = ${greeniumBps};\n  const solarLearningPct = ${solarLearningPct};\n  const adjustedThermalCost = 58 + 0.88 * carbonPriceUsd;\n  return { carbonPriceUsd, greeniumBps, solarLearningPct, adjustedThermalCost };\n}\n`;
    } else {
      generated = `\n// Live Scenario: Corporate Valuation & Capital Budgeting\nexport function computeScenarioValuation() {\n  const wacc = ${(waccPct / 100).toFixed(4)};\n  const terminalGrowth = ${(terminalGrowthPct / 100).toFixed(4)};\n  const capexMillions = ${initialCapexM};\n  return { wacc, terminalGrowth, capexMillions, enterpriseValue: ${valuationMetrics.ev}, npv: ${valuationMetrics.npv} };\n}\n`;
    }
    onStreamScenarioCode(generated, DOMAIN_TABS.find((d) => d.id === activeDomain)?.label ?? 'Model');
  };

  // SVG chart helper for Debt / LCOE / Inclusion / NPV curves
  const renderLineChart = (
    title: string,
    subtitle: string,
    xLabels: string[],
    seriesA: { name: string; values: number[]; color: string },
    seriesB?: { name: string; values: number[]; color: string },
    unit = ''
  ) => {
    const allVals = [...seriesA.values, ...(seriesB?.values ?? [])];
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(1, maxVal - minVal);
    const w = 520;
    const h = 185;
    const padX = 42;
    const padY = 20;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;

    const toPoints = (vals: number[]) =>
      vals
        .map((v, idx) => {
          const x = padX + (idx / Math.max(1, vals.length - 1)) * innerW;
          const y = padY + innerH - ((v - minVal) / span) * innerH;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    return (
      <div
        className="rounded-lg border p-3.5"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <div className="text-sm font-semibold">{title}</div>
            <div className="text-xs" style={{ color: theme.muted }}>{subtitle}</div>
          </div>
          <div className="flex items-center gap-3 text-xs tabular-nums">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: seriesA.color }} />
              {seriesA.name}: <strong>{seriesA.values[seriesA.values.length - 1]}{unit}</strong>
            </span>
            {seriesB && (
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: seriesB.color }} />
                {seriesB.name}: <strong>{seriesB.values[seriesB.values.length - 1]}{unit}</strong>
              </span>
            )}
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
          {[0, 0.5, 1].map((frac) => {
            const y = padY + innerH * (1 - frac);
            const labelVal = (minVal + span * frac).toFixed(1);
            return (
              <g key={frac}>
                <line x1={padX} y1={y} x2={w - padX} y2={y} stroke={theme.border} strokeDasharray="3 3" />
                <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill={theme.muted}>
                  {labelVal}
                </text>
              </g>
            );
          })}
          <polyline
            fill="none"
            stroke={seriesA.color}
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={toPoints(seriesA.values)}
          />
          {seriesB && (
            <polyline
              fill="none"
              stroke={seriesB.color}
              strokeWidth="2.2"
              strokeDasharray="5 3"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={toPoints(seriesB.values)}
            />
          )}
          {xLabels.map((lbl, idx) => {
            if (xLabels.length > 7 && idx % 2 !== 0 && idx !== xLabels.length - 1) return null;
            const x = padX + (idx / Math.max(1, xLabels.length - 1)) * innerW;
            return (
              <text key={lbl + idx} x={x} y={h - 2} textAnchor="middle" fontSize="10" fill={theme.muted}>
                {lbl}
              </text>
            );
          })}
        </svg>
      </div>
    );
  };

  const renderSlider = (
    label: string,
    value: number,
    unit: string,
    min: number,
    max: number,
    step: number,
    onChange: (val: number) => void
  ) => (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: theme.muted }}>{label}</span>
        <span className="font-mono-code tabular-nums font-medium">
          {value}{unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-emerald-500 cursor-pointer"
      />
    </label>
  );

  return (
    <div className="flex flex-col h-full min-h-0" style={{ color: theme.text }}>
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b"
        style={{ borderColor: theme.border, backgroundColor: theme.surface }}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {DOMAIN_TABS.map((tab) => {
            const active = activeDomain === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveDomain(tab.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? theme.accent : 'transparent',
                  color: active ? '#04120E' : theme.muted,
                }}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLiveFeedActive((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border whitespace-nowrap shrink-0"
            style={{ borderColor: theme.border, color: theme.text }}
          >
            {liveFeedActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {liveFeedActive ? 'Pause Feed' : 'Resume Feed'}
          </button>

          <button
            type="button"
            onClick={onToggleDock}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border whitespace-nowrap shrink-0"
            style={{
              borderColor: isDocked ? theme.accent : theme.border,
              color: isDocked ? theme.accent : theme.text,
            }}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            {isDocked ? 'Undock Split' : 'Dock Split View'}
          </button>

          <button
            type="button"
            onClick={handleStreamModel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
            style={{ backgroundColor: theme.accentSecondary, color: '#111827' }}
          >
            <Send className="w-3.5 h-3.5" />
            Stream Model Code
          </button>
        </div>
      </div>

      {/* Macro Shock Scenario Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b text-xs"
        style={{ borderColor: theme.border, backgroundColor: theme.bg }}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <span style={{ color: theme.muted }} className="mr-1">Macro Scenario:</span>
          {([
            ['baseline', 'Baseline Consensus'],
            ['inflation_spike', 'Stagflation (+370bps CPI)'],
            ['rate_cut', 'Disinflation Rate Cut'],
            ['carbon_surge', 'Carbon Tax $145/t'],
          ] as Array<[MacroShockPreset, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyShockPreset(id)}
              className="px-2.5 py-1 rounded text-xs font-medium border whitespace-nowrap shrink-0 transition-colors"
              style={{
                borderColor: shockPreset === id ? theme.accent : theme.border,
                backgroundColor: shockPreset === id ? theme.activeLine : 'transparent',
                color: shockPreset === id ? theme.accent : theme.muted,
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => applyShockPreset('baseline')}
          className="flex items-center gap-1 text-xs hover:underline whitespace-nowrap shrink-0"
          style={{ color: theme.muted }}
        >
          <RotateCcw className="w-3 h-3" /> Reset Parameters
        </button>
      </div>

      {/* Interactive Stage + Controls */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 studio-scroll">
        <GlobalInflationD3Chart
          theme={theme}
          tick={tick}
          bufferContext={bufferContext}
          userCpiAdjustment={cpiHeadline}
        />

        {activeDomain === 'public_debt_inflation' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              {renderLineChart(
                'Sovereign Debt-to-GDP Trajectory (10-Year DSA)',
                `r - g differential: ${(realRate - realGrowth).toFixed(2)}% · Debt-stabilizing primary balance: ${((initialDebt / 100) * (realRate - realGrowth)).toFixed(2)}% GDP`,
                debtSeries.map((d) => String(d.year)),
                { name: 'Baseline Debt/GDP', values: debtSeries.map((d) => d.baseline), color: theme.accent },
                { name: 'Adverse r-g Shock', values: debtSeries.map((d) => d.stress), color: '#EF4444' },
                '%'
              )}
              {renderLineChart(
                'Global Inflation & Taylor Rule Policy Rate Path',
                'Central bank reaction function r* = 2.0 + π + 0.5(π - π*) + 0.5y',
                debtSeries.map((d) => String(d.year)),
                { name: 'Taylor Policy Rate', values: debtSeries.map((d) => d.taylorRate), color: theme.accentSecondary },
                { name: 'Projected CPI', values: debtSeries.map((d) => d.cpi), color: '#38BDF8' },
                '%'
              )}
            </div>
            <div
              className="rounded-lg border p-4 space-y-4 h-fit"
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
            >
              <div className="text-sm font-semibold">Fiscal & Monetary Parameters</div>
              {renderSlider('Initial Debt / GDP', initialDebt, '%', 30, 140, 1, setInitialDebt)}
              {renderSlider('Primary Fiscal Balance', primaryBalance, '% GDP', -6, 4, 0.2, setPrimaryBalance)}
              {renderSlider('Real Interest Rate (r)', realRate, '%', -1, 7, 0.1, setRealRate)}
              {renderSlider('Real GDP Growth (g)', realGrowth, '%', -1, 8, 0.1, setRealGrowth)}
              {renderSlider('Headline CPI Inflation', cpiHeadline, '%', 1, 14, 0.2, setCpiHeadline)}
              <div className="pt-2 border-t text-xs space-y-1.5 tabular-nums" style={{ borderColor: theme.border }}>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>2036 Debt / GDP (Baseline)</span>
                  <span className="font-semibold">{debtSeries[debtSeries.length - 1].baseline}%</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>2036 Debt / GDP (Stress)</span>
                  <span className="font-semibold text-rose-400">{debtSeries[debtSeries.length - 1].stress}%</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeDomain === 'risk_working_capital' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              {/* Working Capital Cycle Bar */}
              <div className="rounded-lg border p-4" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-sm font-semibold">Cash Conversion Cycle (CCC = DIO + DSO - DPO)</div>
                    <div className="text-xs" style={{ color: theme.muted }}>Net days of cash tied in working capital operations</div>
                  </div>
                  <div className="text-lg font-bold font-mono-code tabular-nums" style={{ color: cccDays > 60 ? theme.accentSecondary : theme.accent }}>
                    {cccDays} days
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>Inventory (DIO)</div>
                    <div className="text-base font-semibold mt-1">+{dioDays}d</div>
                  </div>
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>Receivables (DSO)</div>
                    <div className="text-base font-semibold mt-1">+{dsoDays}d</div>
                  </div>
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>Payables (DPO)</div>
                    <div className="text-base font-semibold mt-1">-{dpoDays}d</div>
                  </div>
                </div>
              </div>

              {/* VaR Distribution Histogram */}
              <div className="rounded-lg border p-4" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-sm font-semibold">30-Day Liquidity Value-at-Risk Distribution (99% VaR)</div>
                    <div className="text-xs" style={{ color: theme.muted }}>Simulated cash-flow shock tails based on CCC exposure</div>
                  </div>
                  <div className="text-sm font-semibold font-mono-code tabular-nums text-rose-400">
                    VaR 99%: ${var99Million}M
                  </div>
                </div>
                <div className="flex items-end gap-2 h-40 pt-4">
                  {varBins.map((bin, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                      <div
                        className="w-full rounded-t transition-all duration-300"
                        style={{
                          height: `${Math.max(10, Math.round(bin.density * 100))}%`,
                          backgroundColor: bin.isTail ? '#EF4444' : theme.accent,
                          opacity: bin.isTail ? 0.85 : 0.72,
                        }}
                      />
                      <span className="text-[10px] tabular-nums" style={{ color: theme.muted }}>
                        {bin.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-lg border p-4 space-y-4 h-fit" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
              <div className="text-sm font-semibold">Working Capital Controls</div>
              {renderSlider('Days Inventory Outstanding (DIO)', dioDays, 'd', 5, 110, 1, setDioDays)}
              {renderSlider('Days Sales Outstanding (DSO)', dsoDays, 'd', 10, 110, 1, setDsoDays)}
              {renderSlider('Days Payable Outstanding (DPO)', dpoDays, 'd', 10, 95, 1, setDpoDays)}
              {renderSlider('Annualized Cash Volatility', cashFlowVol, '%', 8, 55, 1, setCashFlowVol)}
            </div>
          </div>
        )}

        {activeDomain === 'fintech_inclusion' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              {renderLineChart(
                'Formal Financial Inclusion S-Curve (2026–2031)',
                'Elasticity of unbanked onboarding to merchant fee compression & agent density',
                inclusionSeries.map((d) => String(d.year)),
                { name: 'Adult Inclusion Share', values: inclusionSeries.map((d) => d.inclusionPct), color: theme.accent },
                undefined,
                '%'
              )}
              <div className="rounded-lg border p-4" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
                <div className="text-sm font-semibold mb-2">Payment Rail Live Throughput & Cost Comparison</div>
                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>Instant Mobile Rail</div>
                    <div className="text-base font-semibold mt-1" style={{ color: theme.accent }}>
                      {inclusionSeries[2]?.mobileTps ?? 1200} TPS
                    </div>
                    <div className="mt-1" style={{ color: theme.muted }}>Fee: {paymentFeeBps} bps</div>
                  </div>
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>QR Merchant Switch</div>
                    <div className="text-base font-semibold mt-1">
                      {Math.round((inclusionSeries[2]?.mobileTps ?? 1200) * 0.72)} TPS
                    </div>
                    <div className="mt-1" style={{ color: theme.muted }}>Fee: {Math.max(12, Math.round(paymentFeeBps * 0.65))} bps</div>
                  </div>
                  <div className="p-3 rounded border" style={{ borderColor: theme.border, backgroundColor: theme.bg }}>
                    <div style={{ color: theme.muted }}>Legacy Wire Corridor</div>
                    <div className="text-base font-semibold mt-1">145 TPS</div>
                    <div className="mt-1" style={{ color: theme.muted }}>Fee: 320 bps</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border p-4 space-y-4 h-fit" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
              <div className="text-sm font-semibold">FinTech Inclusion Levers</div>
              {renderSlider('Merchant Payment Fee', paymentFeeBps, ' bps', 10, 180, 5, setPaymentFeeBps)}
              {renderSlider('Mobile Agent Density (/10k)', agentDensity, '', 4, 45, 1, setAgentDensity)}
              {renderSlider('Alt-Data Credit Lift', creditScoreLift, '%', 5, 60, 1, setCreditScoreLift)}
            </div>
          </div>
        )}

        {activeDomain === 'sustainable_transition' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              {renderLineChart(
                'Levelized Cost of Energy (LCOE) Crossover vs. Carbon Price',
                `Active Carbon Price: $${carbonPrice}/tCO2 · Green Bond Greenium: -${greeniumBps} bps`,
                lcoeSeries.map((d) => `$${d.carbon}`),
                { name: 'Solar + Storage', values: lcoeSeries.map((d) => d.solar), color: theme.accent },
                { name: 'Carbon-Adjusted Coal', values: lcoeSeries.map((d) => d.coal), color: '#F59E0B' },
                ' $/MWh'
              )}
            </div>
            <div className="rounded-lg border p-4 space-y-4 h-fit" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
              <div className="text-sm font-semibold">Energy Transition Parameters</div>
              {renderSlider('Carbon Shadow Price', carbonPrice, ' $/t', 15, 180, 5, setCarbonPrice)}
              {renderSlider('Green Bond Greenium', greeniumBps, ' bps', 0, 55, 1, setGreeniumBps)}
              {renderSlider('Solar+Storage Learning Rate', solarLearningPct, '%', 4, 28, 1, setSolarLearningPct)}
            </div>
          </div>
        )}

        {activeDomain === 'corporate_valuation' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              {renderLineChart(
                'Project NPV Profile Across Discount Rates (IRR Crossover)',
                `Enterprise Value: $${valuationMetrics.ev}M · Net Present Value: $${valuationMetrics.npv}M · PI: ${valuationMetrics.pi}x`,
                valuationMetrics.npvCurve.map((d) => `${d.ratePct}%`),
                { name: 'NPV ($M)', values: valuationMetrics.npvCurve.map((d) => d.npv), color: theme.accent },
                undefined,
                'M'
              )}
            </div>
            <div className="rounded-lg border p-4 space-y-4 h-fit" style={{ backgroundColor: theme.surface, borderColor: theme.border }}>
              <div className="text-sm font-semibold">Capital Budgeting Inputs</div>
              {renderSlider('WACC Discount Rate', waccPct, '%', 5, 16, 0.2, setWaccPct)}
              {renderSlider('Terminal Growth (g)', terminalGrowthPct, '%', 0.5, 4.5, 0.1, setTerminalGrowthPct)}
              {renderSlider('Initial CapEx Outlay', initialCapexM, 'M', 40, 320, 5, setInitialCapexM)}
              {renderSlider('5Y FCFF Growth', fcffGrowthPct, '%', 1, 18, 0.5, setFcffGrowthPct)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
