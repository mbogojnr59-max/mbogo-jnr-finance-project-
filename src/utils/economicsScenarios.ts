import type { CodeLanguage } from '../types/studio';

export type ScenarioCategory =
  | 'Public Debt Modeling'
  | 'Inflation Forecasting'
  | 'Capital Budgeting';

export interface EconomicsScenarioTemplate {
  id: string;
  category: ScenarioCategory;
  title: string;
  formula: string;
  language: CodeLanguage;
  description: string;
  code: string;
}

export const ECONOMICS_SCENARIOS: EconomicsScenarioTemplate[] = [
  {
    id: 'debt-snowball-ts',
    category: 'Public Debt Modeling',
    title: 'Sovereign Debt-to-GDP Snowball (r - g)',
    formula: 'd_t = ((1 + r) / (1 + g)) · d_{t-1} - pb_t',
    language: 'TypeScript',
    description:
      'Models sovereign debt accumulation across a 10-year horizon under interest-growth differentials and primary fiscal balances.',
    code: `interface SovereignDebtPathInput {
  initialDebtGdpPct: number;
  realInterestRate: number;
  realGdpGrowth: number;
  primaryBalancePct: number;
  horizonYears: number;
}

export function runDebtSustainabilityPath(input: SovereignDebtPathInput) {
  const snowballFactor = (1 + input.realInterestRate) / (1 + input.realGdpGrowth);
  const debtStabilizingPrimary =
    input.initialDebtGdpPct * ((input.realInterestRate - input.realGdpGrowth) / (1 + input.realGdpGrowth));

  let debtRatio = input.initialDebtGdpPct;
  const trajectory: Array<{ year: number; debtToGdpPct: number; primaryGapPct: number }> = [];

  for (let year = 1; year <= input.horizonYears; year++) {
    debtRatio = debtRatio * snowballFactor - input.primaryBalancePct;
    trajectory.push({
      year,
      debtToGdpPct: Number(debtRatio.toFixed(2)),
      primaryGapPct: Number((input.primaryBalancePct - debtStabilizingPrimary).toFixed(2)),
    });
  }
  return { debtStabilizingPrimary: Number(debtStabilizingPrimary.toFixed(2)), trajectory };
}
`,
  },
  {
    id: 'fiscal-consolidation-sql',
    category: 'Public Debt Modeling',
    title: 'Fiscal Deficit & Debt Stabilization Panel',
    formula: 'pb* = d_{t-1} · (r - g) / (1 + g)',
    language: 'SQL',
    description:
      'SQL analytical query computing rolling primary balance gaps and debt-stabilizing thresholds across sovereign cohorts.',
    code: `WITH fiscal_sustainability AS (
  SELECT
    country_iso,
    fiscal_year,
    debt_to_gdp_pct,
    primary_balance_pct,
    (nominal_bond_yield_pct - headline_cpi_pct) AS real_rate_pct,
    real_gdp_growth_pct,
    debt_to_gdp_pct * (((nominal_bond_yield_pct - headline_cpi_pct) - real_gdp_growth_pct) / (100.0 + real_gdp_growth_pct)) AS stabilizing_primary_pct
  FROM sovereign_fiscal_accounts
)
SELECT
  country_iso,
  fiscal_year,
  ROUND(debt_to_gdp_pct, 2) AS debt_gdp,
  ROUND(primary_balance_pct - stabilizing_primary_pct, 2) AS fiscal_space_pct,
  CASE
    WHEN primary_balance_pct >= stabilizing_primary_pct THEN 'STABILIZING'
    ELSE 'SNOWBALL_RISK'
  END AS sustainability_regime
FROM fiscal_sustainability
ORDER BY fiscal_year DESC, fiscal_space_pct ASC;
`,
  },
  {
    id: 'phillips-cpi-py',
    category: 'Inflation Forecasting',
    title: 'Expectations-Augmented Phillips Curve Forecast',
    formula: 'π_t = α·π_{t-1} + (1 - α)·π* - β·(u_t - u*) + ε_t',
    language: 'Python',
    description:
      'Forecasts headline and core CPI trajectories incorporating anchored inflation expectations, NAIRU unemployment gap, and supply shocks.',
    code: `from dataclasses import dataclass
from typing import List


@dataclass
class PhillipsInflationParams:
    headline_cpi_pct: float = 4.6
    core_cpi_pct: float = 3.9
    inflation_target_pct: float = 2.0
    unemployment_gap_pct: float = -0.6
    expectation_weight: float = 0.62
    phillips_slope: float = 0.45
    supply_shock_bps: float = 35.0


def forecast_inflation_horizon(params: PhillipsInflationParams, quarters: int = 12) -> List[dict]:
    cpi = params.headline_cpi_pct
    core = params.core_cpi_pct
    series: List[dict] = []

    for q in range(1, quarters + 1):
        anchored = params.expectation_weight * core + (1.0 - params.expectation_weight) * params.inflation_target_pct
        demand_pressure = -params.phillips_slope * params.unemployment_gap_pct
        shock_decay = (params.supply_shock_bps / 100.0) * (0.72 ** (q - 1))
        core = max(1.0, anchored + demand_pressure)
        cpi = max(0.8, core + shock_decay)
        series.append({
            "quarter": f"Q{q}",
            "headline_cpi_pct": round(cpi, 2),
            "core_cpi_pct": round(core, 2),
            "policy_target_pct": params.inflation_target_pct,
        })
    return series
`,
  },
  {
    id: 'taylor-rule-ts',
    category: 'Inflation Forecasting',
    title: 'Central Bank Taylor Rule & Fisher Real Rate',
    formula: 'i_t = r* + π_t + 0.5(π_t - π*) + 0.5(y_t - y*)',
    language: 'TypeScript',
    description:
      'Calculates the optimal central bank nominal policy rate, real monetary stance, and inflation-convergence path.',
    code: `export interface MonetaryReactionInput {
  neutralRealRatePct: number;
  headlineCpiPct: number;
  inflationTargetPct: number;
  outputGapPct: number;
}

export function evaluateTaylorRuleStance(input: MonetaryReactionInput) {
  const inflationGap = input.headlineCpiPct - input.inflationTargetPct;
  const nominalPolicyRate =
    input.neutralRealRatePct +
    input.headlineCpiPct +
    0.5 * inflationGap +
    0.5 * input.outputGapPct;

  const exPostRealRate = nominalPolicyRate - input.headlineCpiPct;
  const stance =
    exPostRealRate > input.neutralRealRatePct + 0.5
      ? "RESTRICTIVE_DISINFLATION"
      : exPostRealRate < input.neutralRealRatePct - 0.5
        ? "ACCOMMODATIVE_EXPANSION"
        : "NEUTRAL_ANCHORED";

  return {
    nominalPolicyRatePct: Number(nominalPolicyRate.toFixed(2)),
    exPostRealRatePct: Number(exPostRealRate.toFixed(2)),
    stance,
  };
}
`,
  },
  {
    id: 'wacc-dcf-ts',
    category: 'Capital Budgeting',
    title: 'Corporate WACC & Multi-Stage FCFF DCF',
    formula: 'EV = Σ FCFF_t / (1 + WACC)^t + TV / (1 + WACC)^N',
    language: 'TypeScript',
    description:
      'Computes after-tax Weighted Average Cost of Capital, Enterprise Value, and Net Present Value with Gordon Growth terminal value.',
    code: `export interface CorporateDcfInput {
  riskFreeRate: number;
  equityBeta: number;
  equityRiskPremium: number;
  preTaxDebtCost: number;
  corporateTaxRate: number;
  debtWeight: number;
  projectedFcffMillions: number[];
  terminalGrowthRate: number;
  initialCapexMillions: number;
}

export function computeCorporateDcfValuation(input: CorporateDcfInput) {
  const costOfEquity = input.riskFreeRate + input.equityBeta * input.equityRiskPremium;
  const afterTaxDebt = input.preTaxDebtCost * (1 - input.corporateTaxRate);
  const wacc = costOfEquity * (1 - input.debtWeight) + afterTaxDebt * input.debtWeight;

  if (wacc <= input.terminalGrowthRate) {
    throw new Error("WACC must exceed terminal growth rate.");
  }

  const pvCashFlows = input.projectedFcffMillions.reduce(
    (sum, fcf, idx) => sum + fcf / Math.pow(1 + wacc, idx + 1),
    0
  );
  const lastFcf = input.projectedFcffMillions[input.projectedFcffMillions.length - 1] ?? 0;
  const terminalValue = (lastFcf * (1 + input.terminalGrowthRate)) / (wacc - input.terminalGrowthRate);
  const enterpriseValue = pvCashFlows + terminalValue / Math.pow(1 + wacc, input.projectedFcffMillions.length);
  const netPresentValue = enterpriseValue - input.initialCapexMillions;

  return {
    waccPct: Number((wacc * 100).toFixed(2)),
    enterpriseValueM: Number(enterpriseValue.toFixed(2)),
    netPresentValueM: Number(netPresentValue.toFixed(2)),
    profitabilityIndex: Number((enterpriseValue / Math.max(1, input.initialCapexMillions)).toFixed(3)),
  };
}
`,
  },
  {
    id: 'irr-capex-py',
    category: 'Capital Budgeting',
    title: 'Newton-Raphson IRR & CapEx Hurdle Sensitivity',
    formula: 'NPV(IRR) = Σ CF_t / (1 + IRR)^t = 0',
    language: 'Python',
    description:
      'Solves Internal Rate of Return via Newton-Raphson iteration and compares project IRR against corporate WACC hurdle thresholds.',
    code: `from typing import List


def solve_project_irr(cash_flows: List[float], guess: float = 0.10, tol: float = 1e-7) -> float:
    rate = guess
    for _ in range(80):
        npv = sum(cf / ((1.0 + rate) ** t) for t, cf in enumerate(cash_flows))
        d_npv = sum(-t * cf / ((1.0 + rate) ** (t + 1)) for t, cf in enumerate(cash_flows) if t > 0)
        if abs(npv) < tol:
            return round(rate * 100.0, 4)
        if abs(d_npv) < 1e-10:
            break
        rate -= npv / d_npv
    return round(rate * 100.0, 4)


def evaluate_capex_hurdle(cash_flows: List[float], wacc_pct: float) -> dict:
    irr_pct = solve_project_irr(cash_flows)
    spread_bps = round((irr_pct - wacc_pct) * 100.0, 1)
    return {
        "irr_pct": irr_pct,
        "wacc_pct": wacc_pct,
        "hurdle_spread_bps": spread_bps,
        "decision": "ACCEPT_CAPEX" if irr_pct > wacc_pct else "REJECT_CAPEX",
    }
`,
  },
];
