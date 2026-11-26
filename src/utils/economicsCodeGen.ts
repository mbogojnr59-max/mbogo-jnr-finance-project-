import { TARGET_BUFFER_LENGTH } from '../types/studio';

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createPrng(seed: string): () => number {
  let state = fnv1a32(seed || 'mbogo-jnr-econ-2026') || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function randRange(rng: () => number, min: number, max: number, decimals = 2): string {
  const val = min + rng() * (max - min);
  return val.toFixed(decimals);
}

const FOUNDATIONAL_OPENING = `interface SovereignFiscalSnapshot {
  economy: string;
  debtToGdpPct: number;
  primaryBalancePct: number;
  nominalYieldPct: number;
  realGdpGrowthPct: number;
  headlineCpiPct: number;
  coreCpiPct: number;
}

interface WorkingCapitalLedger {
  receivablesDays: number;
  inventoryDays: number;
  payablesDays: number;
  cashReserveUsd: number;
  shortTermDebtUsd: number;
}

const sovereignCohort: SovereignFiscalSnapshot[] = [
  {
    economy: "East African Monetary Union",
    debtToGdpPct: 68.4,
    primaryBalancePct: -1.8,
    nominalYieldPct: 9.45,
    realGdpGrowthPct: 5.2,
    headlineCpiPct: 5.8,
    coreCpiPct: 4.9,
  },
  {
    economy: "Euro Area Aggregate",
    debtToGdpPct: 88.6,
    primaryBalancePct: -1.4,
    nominalYieldPct: 3.15,
    realGdpGrowthPct: 1.3,
    headlineCpiPct: 2.4,
    coreCpiPct: 2.6,
  },
  {
    economy: "Emerging Asia Corridor",
    debtToGdpPct: 61.2,
    primaryBalancePct: -2.1,
    nominalYieldPct: 5.85,
    realGdpGrowthPct: 4.8,
    headlineCpiPct: 3.4,
    coreCpiPct: 3.1,
  },
];

const workingCapitalSample: WorkingCapitalLedger = {
  receivablesDays: 44,
  inventoryDays: 38,
  payablesDays: 51,
  cashReserveUsd: 14_250_000,
  shortTermDebtUsd: 9_800_000,
};

function classifyMacroRegime(snapshot: SovereignFiscalSnapshot): string {
  const realInterestRate = snapshot.nominalYieldPct - snapshot.headlineCpiPct;
  const snowballSpread = realInterestRate - snapshot.realGdpGrowthPct;
  const requiredPrimarySurplus = (snapshot.debtToGdpPct / 100) * snowballSpread;

  if (snapshot.headlineCpiPct >= 8.0 && snapshot.realGdpGrowthPct < 1.5) {
    return "STAGFLATION_PRESSURE";
  }
  if (snowballSpread > 0 && snapshot.primaryBalancePct < requiredPrimarySurplus) {
    return "DEBT_SNOWBALL_EXPANSION";
  }
  if (snapshot.coreCpiPct <= 2.5 && snapshot.primaryBalancePct >= -0.5) {
    return "DISINFLATION_CONSOLIDATION";
  }
  return "MODERATE_FISCAL_EXPANSION";
}

function createValuationScope(corporateTaxRate: number, riskFreeRate: number, equityRiskPremium: number) {
  const taxShieldFactor = 1 - corporateTaxRate;

  return function computeWaccAndNpv(
    equityBeta: number,
    preTaxDebtCost: number,
    debtToValueRatio: number,
    projectedFreeCashFlows: number[],
    terminalGrowthRate: number
  ): { wacc: number; enterpriseValue: number; npvMarginPct: number } {
    const costOfEquity = riskFreeRate + equityBeta * equityRiskPremium;
    const afterTaxDebt = preTaxDebtCost * taxShieldFactor;
    const equityWeight = 1 - debtToValueRatio;
    const wacc = costOfEquity * equityWeight + afterTaxDebt * debtToValueRatio;

    if (wacc <= terminalGrowthRate) {
      throw new RangeError("WACC must strictly exceed terminal growth rate for Gordon convergence.");
    }

    let pvCashFlows = 0;
    for (let year = 0; year < projectedFreeCashFlows.length; year++) {
      pvCashFlows += projectedFreeCashFlows[year] / Math.pow(1 + wacc, year + 1);
    }

    const finalFcf = projectedFreeCashFlows[projectedFreeCashFlows.length - 1] ?? 0;
    const terminalValue = (finalFcf * (1 + terminalGrowthRate)) / (wacc - terminalGrowthRate);
    const pvTerminal = terminalValue / Math.pow(1 + wacc, projectedFreeCashFlows.length);
    const enterpriseValue = pvCashFlows + pvTerminal;

    return {
      wacc: Number((wacc * 100).toFixed(3)),
      enterpriseValue: Number(enterpriseValue.toFixed(2)),
      npvMarginPct: Number(((pvCashFlows / Math.max(1, enterpriseValue)) * 100).toFixed(2)),
    };
  };
}

class FinancialValidationError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "FinancialValidationError";
    this.code = code;
  }
}

function safeComputeCashConversionCycle(ledger: WorkingCapitalLedger): number {
  try {
    if (ledger.receivablesDays < 0 || ledger.inventoryDays < 0 || ledger.payablesDays < 0) {
      throw new FinancialValidationError("NEGATIVE_TURNOVER_DAYS", "Turnover days cannot be negative.");
    }
    if (ledger.cashReserveUsd < 0) {
      throw new FinancialValidationError("LIQUIDITY_DEFICIT", "Cash reserve must be non-negative.");
    }
    return ledger.receivablesDays + ledger.inventoryDays - ledger.payablesDays;
  } catch (err) {
    if (err instanceof FinancialValidationError) {
      return Number.NaN;
    }
    throw err;
  }
}

function recursiveDebtTrajectory(
  debtRatio: number,
  realRate: number,
  realGrowth: number,
  primaryBalance: number,
  horizonYears: number,
  path: number[] = []
): number[] {
  if (horizonYears <= 0) {
    return path;
  }
  const nextDebtRatio = debtRatio * ((1 + realRate) / (1 + realGrowth)) - primaryBalance;
  return recursiveDebtTrajectory(
    nextDebtRatio,
    realRate,
    realGrowth,
    primaryBalance,
    horizonYears - 1,
    [...path, Number(nextDebtRatio.toFixed(2))]
  );
}

class CorporateCapitalBudgetingEngine {
  private readonly hurdleRate: number;
  constructor(hurdleRate: number) {
    this.hurdleRate = hurdleRate;
  }

  public solveIrr(cashFlows: number[], maxIterations = 64): number {
    let rate = this.hurdleRate;
    for (let iter = 0; iter < maxIterations; iter++) {
      let npv = 0;
      let dNpv = 0;
      for (let t = 0; t < cashFlows.length; t++) {
        const discount = Math.pow(1 + rate, t);
        npv += cashFlows[t] / discount;
        if (t > 0) {
          dNpv -= (t * cashFlows[t]) / Math.pow(1 + rate, t + 1);
        }
      }
      if (Math.abs(npv) < 1e-6) return Number((rate * 100).toFixed(4));
      if (Math.abs(dNpv) < 1e-9) break;
      rate -= npv / dNpv;
    }
    return Number((rate * 100).toFixed(4));
  }
}

const activeValuation = createValuationScope(0.25, 0.042, 0.055);
const sampleCccDays = safeComputeCashConversionCycle(workingCapitalSample);
const sampleValuation = activeValuation(1.12, 0.068, 0.32, [18.5, 21.4, 24.9, 28.2, 31.6], 0.025);
const sampleRegimes = sovereignCohort.map((item) => ({
  economy: item.economy,
  regime: classifyMacroRegime(item),
  fiveYearDebtPath: recursiveDebtTrajectory(
    item.debtToGdpPct,
    (item.nominalYieldPct - item.headlineCpiPct) / 100,
    item.realGdpGrowthPct / 100,
    item.primaryBalancePct,
    5
  ),
}));
const capexSolver = new CorporateCapitalBudgetingEngine(0.105);
const greenGridIrr = capexSolver.solveIrr([-120, 28, 34, 41, 46, 52]);

`;

const ECONOMIES = [
  'Nordic_Sovereign',
  'East_Africa_Corridor',
  'ASEAN_Manufacturing',
  'LatAm_Commodity_Basin',
  'Eurozone_Core',
  'South_Asia_Digital',
  'SubSaharan_Green_Grid',
] as const;

const SECTORS = [
  'SolarUtility',
  'MobilePaymentRail',
  'AgriSupplyChain',
  'PortLogistics',
  'BatteryStorage',
  'CleanHydro',
  'RetailMicroCredit',
] as const;

function buildPublicDebtPython(rng: () => number, seq: number): string {
  const econ = pick(rng, ECONOMIES);
  const debt0 = randRange(rng, 52, 108, 1);
  const rReal = randRange(rng, 0.008, 0.045, 4);
  const gReal = randRange(rng, 0.012, 0.058, 4);
  const pb = randRange(rng, -3.2, 1.8, 2);
  const cpiTarget = randRange(rng, 2.0, 4.5, 1);
  const cpiObserved = randRange(rng, 2.3, 8.9, 2);
  const outputGap = randRange(rng, -1.8, 2.4, 2);

  return `from dataclasses import dataclass
from typing import List


@dataclass
class FiscalInflationState_${seq}:
    economy: str = "${econ}"
    initial_debt_gdp: float = ${debt0}
    real_interest_rate: float = ${rReal}
    real_gdp_growth: float = ${gReal}
    primary_balance_pct: float = ${pb}
    inflation_target_pct: float = ${cpiTarget}
    observed_cpi_pct: float = ${cpiObserved}
    output_gap_pct: float = ${outputGap}


def simulate_taylor_and_debt_${seq}(state: FiscalInflationState_${seq}, horizon: int = 8) -> List[dict]:
    trajectory: List[dict] = []
    debt_ratio = state.initial_debt_gdp
    inflation = state.observed_cpi_pct

    for year in range(1, horizon + 1):
        inflation_gap = inflation - state.inflation_target_pct
        policy_rate = 2.0 + inflation + 0.5 * inflation_gap + 0.5 * state.output_gap_pct
        fisher_real_rate = (policy_rate / 100.0) - (inflation / 100.0)
        snowball = (1.0 + fisher_real_rate) / (1.0 + state.real_gdp_growth)
        debt_ratio = debt_ratio * snowball - state.primary_balance_pct
        inflation = max(1.2, inflation - 0.35 * max(0.0, policy_rate - 4.2))
        trajectory.append({
            "year": year,
            "debt_to_gdp": round(debt_ratio, 2),
            "policy_rate": round(policy_rate, 2),
            "projected_cpi": round(inflation, 2),
        })
    return trajectory

`;
}

function buildWorkingCapitalRust(rng: () => number, seq: number): string {
  const sector = pick(rng, SECTORS);
  const dio = Math.floor(22 + rng() * 48);
  const dso = Math.floor(25 + rng() * 52);
  const dpo = Math.floor(28 + rng() * 45);
  const rev = Math.floor(18 + rng() * 95) * 100_000;
  const vol = randRange(rng, 0.14, 0.38, 3);

  return `pub struct WorkingCapitalProfile${seq} {
    pub sector: &'static str,
    pub dio_days: f64,
    pub dso_days: f64,
    pub dpo_days: f64,
    pub annual_revenue_usd: f64,
    pub cash_flow_volatility: f64,
}

impl WorkingCapitalProfile${seq} {
    pub fn default_cohort() -> Self {
        Self {
            sector: "${sector}",
            dio_days: ${dio}.0,
            dso_days: ${dso}.0,
            dpo_days: ${dpo}.0,
            annual_revenue_usd: ${rev}.0,
            cash_flow_volatility: ${vol},
        }
    }

    pub fn cash_conversion_cycle(&self) -> f64 {
        self.dio_days + self.dso_days - self.dpo_days
    }

    pub fn parametric_var_99(&self, horizon_days: f64) -> f64 {
        let daily_exposure = (self.annual_revenue_usd / 365.0) * self.cash_conversion_cycle().abs();
        let z_99 = 2.3263;
        daily_exposure * self.cash_flow_volatility * (horizon_days / 252.0).sqrt() * z_99
    }
}

`;
}

function buildFintechGo(rng: () => number, seq: number): string {
  const railName = pick(rng, ['MpesaInstant', 'FedNowCorridor', 'UPI_CrossBorder', 'PAPSS_Settlement']);
  const baseTps = Math.floor(420 + rng() * 1800);
  const feeBps = Math.floor(12 + rng() * 48);
  const unbankedShare = randRange(rng, 0.14, 0.46, 3);

  return `package fintech

type PaymentInclusionModel${seq} struct {
	RailName        string
	ThroughputTPS   int64
	FeeBasisPoints  float64
	UnbankedShare   float64
	ActiveMerchants int64
}

func NewInclusionLedger${seq}() *PaymentInclusionModel${seq} {
	return &PaymentInclusionModel${seq}{
		RailName:        "${railName}",
		ThroughputTPS:   ${baseTps},
		FeeBasisPoints:  ${feeBps}.0,
		UnbankedShare:   ${unbankedShare},
		ActiveMerchants: ${Math.floor(12000 + rng() * 88000)},
	}
}

func (m *PaymentInclusionModel${seq}) EstimateInclusionLift(feeReductionBps float64, months int) float64 {
	elasticity := 0.0042
	effectiveFee := m.FeeBasisPoints - feeReductionBps
	if effectiveFee < 4.0 {
		effectiveFee = 4.0
	}
	adoptionGain := (m.FeeBasisPoints - effectiveFee) * elasticity * float64(months) / 12.0
	if adoptionGain > m.UnbankedShare {
		return m.UnbankedShare
	}
	return adoptionGain
}

`;
}

function buildSustainableFinanceTS(rng: () => number, seq: number): string {
  const issuer = pick(rng, ['KenGenGreen', 'NordicHydro', 'IberdrolaGrid', 'AndeanSolar', 'CapeWind']);
  const carbonPrice = Math.floor(55 + rng() * 95);
  const greeniumBps = Math.floor(8 + rng() * 26);
  const lcoeSolar = randRange(rng, 29, 46, 2);
  const lcoeCoal = randRange(rng, 58, 92, 2);

  return `export interface TransitionBond${seq} {
  issuer: string;
  carbonShadowPriceUsdPerTon: number;
  greeniumSpreadBps: number;
  solarStorageLcoeMwh: number;
  thermalBaselineLcoeMwh: number;
}

export function evaluateEnergyTransitionSpread_${seq}(): {
  issuer: string;
  netCarbonAdvantageUsdMwh: number;
  debtCostSavingsBps: number;
} {
  const bond: TransitionBond${seq} = {
    issuer: "${issuer}",
    carbonShadowPriceUsdPerTon: ${carbonPrice},
    greeniumSpreadBps: ${greeniumBps},
    solarStorageLcoeMwh: ${lcoeSolar},
    thermalBaselineLcoeMwh: ${lcoeCoal},
  };

  const thermalCarbonPenalty = 0.88 * bond.carbonShadowPriceUsdPerTon;
  const adjustedThermalCost = bond.thermalBaselineLcoeMwh + thermalCarbonPenalty;
  const netCarbonAdvantageUsdMwh = Number((adjustedThermalCost - bond.solarStorageLcoeMwh).toFixed(2));

  return {
    issuer: bond.issuer,
    netCarbonAdvantageUsdMwh,
    debtCostSavingsBps: bond.greeniumSpreadBps,
  };
}

`;
}

function buildValuationJS(rng: () => number, seq: number): string {
  const ticker = pick(rng, ['EQTY', 'SCOM', 'NORD', 'SOLR', 'KCBG', 'TRNS', 'FINX']);
  const wacc = randRange(rng, 0.075, 0.135, 4);
  const gTerm = randRange(rng, 0.018, 0.036, 4);
  const fcff1 = randRange(rng, 24, 145, 2);
  const capex = randRange(rng, 95, 420, 2);

  return `function computeCorporateDcf_${seq}() {
  const ticker = "${ticker}_${seq}";
  const wacc = ${wacc};
  const terminalGrowth = ${gTerm};
  const baseFcff = ${fcff1};
  const initialCapex = ${capex};
  const cashFlows = [1, 2, 3, 4, 5].map((yr) => baseFcff * Math.pow(1.068, yr - 1));

  let pvSum = 0;
  for (let i = 0; i < cashFlows.length; i++) {
    pvSum += cashFlows[i] / Math.pow(1 + wacc, i + 1);
  }
  const terminalValue = (cashFlows[4] * (1 + terminalGrowth)) / Math.max(0.01, wacc - terminalGrowth);
  const pvTerminal = terminalValue / Math.pow(1 + wacc, 5);
  const netPresentValue = pvSum + pvTerminal - initialCapex;

  return {
    ticker,
    enterpriseValue: Number((pvSum + pvTerminal).toFixed(2)),
    netPresentValue: Number(netPresentValue.toFixed(2)),
    profitabilityIndex: Number(((pvSum + pvTerminal) / initialCapex).toFixed(3)),
  };
}

`;
}

function buildMacroPanelSQL(rng: () => number, seq: number): string {
  const region = pick(rng, ['EA_CORRIDOR', 'EUROZONE', 'ASEAN_5', 'LATAM_CONO', 'MENA_TRANSITION']);
  const minYield = randRange(rng, 2.5, 6.5, 2);

  return `WITH sovereign_panel_${seq} AS (
  SELECT
    economy_code,
    fiscal_year,
    debt_to_gdp_pct,
    primary_balance_pct,
    nominal_yield_10y_pct - headline_cpi_pct AS real_interest_rate_pct,
    real_gdp_growth_pct,
    (nominal_yield_10y_pct - headline_cpi_pct) - real_gdp_growth_pct AS r_minus_g_spread
  FROM macro_fiscal_telemetry
  WHERE region_cluster = '${region}'
    AND nominal_yield_10y_pct >= ${minYield}
)
SELECT
  economy_code,
  fiscal_year,
  ROUND(debt_to_gdp_pct, 2) AS debt_gdp,
  ROUND(r_minus_g_spread, 3) AS snowball_differential,
  ROUND(AVG(primary_balance_pct) OVER (PARTITION BY economy_code ORDER BY fiscal_year ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS rolling_3y_primary_balance
FROM sovereign_panel_${seq}
ORDER BY fiscal_year DESC, debt_to_gdp_pct DESC;

`;
}

export function generateEconomicsCodeBuffer(seed: string, customOverlay?: string): string {
  const rng = createPrng(seed);
  const chunks: string[] = [FOUNDATIONAL_OPENING];
  if (customOverlay && customOverlay.trim()) {
    chunks.push(customOverlay.trimEnd() + '\n\n');
  }

  let totalLength = chunks.reduce((acc, part) => acc + part.length, 0);
  let seq = 1;

  const builders = [
    buildPublicDebtPython,
    buildWorkingCapitalRust,
    buildFintechGo,
    buildSustainableFinanceTS,
    buildValuationJS,
    buildMacroPanelSQL,
  ];

  while (totalLength < TARGET_BUFFER_LENGTH) {
    const builder = builders[(seq - 1) % builders.length];
    const block = builder(rng, seq);
    chunks.push(block);
    totalLength += block.length;
    seq++;
  }

  const combined = chunks.join('');
  if (combined.length >= TARGET_BUFFER_LENGTH) {
    return combined.slice(0, TARGET_BUFFER_LENGTH);
  }
  return combined.padEnd(TARGET_BUFFER_LENGTH, '\n');
}
