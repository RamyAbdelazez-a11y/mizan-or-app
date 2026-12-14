import { ORModel, OROptimizationResult } from '../types/or';
import { formatNum, Lang } from './i18n';

export interface DecisionInsightsResult {
  hasValidComparison: boolean;
  baselineObjective: number | null;
  optimalObjective: number | null;
  gainAmount: number | null;
  gainPercent: number | null;
  isCostSaving: boolean;
  solveTimeMs: number;
  roiHeadline: string;
  roiSubtext: string;
  timingLabel: string;
  hasBottleneck: boolean;
  bottleneckResourceName: string | null;
  bottleneckPct: number | null;
  bottleneckHeadline: string;
  bottleneckDetail: string;
}

function isFeasibleCandidate(model: ORModel, x: number[]): boolean {
  for (let j = 0; j < model.variables.length; j++) {
    const val = x[j] ?? 0;
    if (!Number.isFinite(val) || val < -1e-7) return false;
    if (model.variables[j].type === 'binary' && val > 1 + 1e-7) return false;
  }

  for (const c of model.constraints) {
    const lhs = c.coefficients.reduce(
      (sum, a, j) => sum + a * (x[j] ?? 0),
      0
    );
    if (c.operator === '<=' && lhs > c.rhs + 1e-5) return false;
    if (c.operator === '>=' && lhs < c.rhs - 1e-5) return false;
    if (c.operator === '=' && Math.abs(lhs - c.rhs) > 1e-5) return false;
  }
  return true;
}

function roundForVarType(val: number, type: 'continuous' | 'integer' | 'binary', floorMode: boolean): number {
  if (type === 'binary') {
    return val >= 0.5 ? 1 : 0;
  }
  if (type === 'integer') {
    return floorMode ? Math.floor(val + 1e-7) : Math.ceil(val - 1e-7);
  }
  return val;
}

function evaluateObjective(model: ORModel, x: number[]): number {
  return model.variables.reduce(
    (sum, v, j) => sum + v.coefficient * (x[j] ?? 0),
    0
  );
}

function computeBaselineObjective(
  model: ORModel,
  optimalVal: number
): number | null {
  const n = model.variables.length;
  if (n === 0) return null;

  // Determine simple lower bounds per variable from single-variable >= constraints
  const lower = new Array<number>(n).fill(0);
  for (const c of model.constraints) {
    if (c.operator === '>=' && c.rhs > 0) {
      const nonZeroIndices = c.coefficients
        .map((a, idx) => (Math.abs(a) > 1e-9 ? idx : -1))
        .filter((idx) => idx >= 0);
      if (nonZeroIndices.length === 1) {
        const j = nonZeroIndices[0];
        const a = c.coefficients[j];
        if (a > 0) {
          lower[j] = Math.max(lower[j], c.rhs / a);
        }
      }
    }
  }

  const candidates: number[][] = [];

  if (model.objectiveType === 'maximize') {
    // Candidate 1: Equal incremental allocation across all items from lower bounds
    const dirEqual = new Array<number>(n).fill(1);
    let maxStepEqual = Infinity;
    for (const c of model.constraints) {
      if (c.operator === '<=') {
        const usedAtLower = c.coefficients.reduce(
          (s, a, j) => s + a * lower[j],
          0
        );
        const dirUsage = c.coefficients.reduce(
          (s, a, j) => s + a * dirEqual[j],
          0
        );
        if (dirUsage > 1e-9) {
          maxStepEqual = Math.min(
            maxStepEqual,
            (c.rhs - usedAtLower) / dirUsage
          );
        }
      }
    }
    if (Number.isFinite(maxStepEqual) && maxStepEqual >= 0) {
      const cand1 = model.variables.map((v, j) =>
        roundForVarType(Math.max(0, lower[j] + maxStepEqual), v.type, true)
      );
      if (isFeasibleCandidate(model, cand1)) candidates.push(cand1);
    }

    // Candidate 2: Equal budget/weight share allocation (inversely weighted by primary <= constraint)
    const firstLeq = model.constraints.find((c) => c.operator === '<=' && c.rhs > 0);
    if (firstLeq) {
      const dirWeighted = model.variables.map((_, j) => {
        const w = Math.abs(firstLeq.coefficients[j] ?? 1);
        return w > 1e-9 ? 1 / w : 1;
      });
      let maxStepW = Infinity;
      for (const c of model.constraints) {
        if (c.operator === '<=') {
          const usedAtLower = c.coefficients.reduce(
            (s, a, j) => s + a * lower[j],
            0
          );
          const dirUsage = c.coefficients.reduce(
            (s, a, j) => s + a * dirWeighted[j],
            0
          );
          if (dirUsage > 1e-9) {
            maxStepW = Math.min(maxStepW, (c.rhs - usedAtLower) / dirUsage);
          }
        }
      }
      if (Number.isFinite(maxStepW) && maxStepW >= 0) {
        const cand2 = model.variables.map((v, j) =>
          roundForVarType(
            Math.max(0, lower[j] + maxStepW * dirWeighted[j]),
            v.type,
            true
          )
        );
        if (isFeasibleCandidate(model, cand2)) candidates.push(cand2);
      }
    }

    // Candidate 3: Lower-bound baseline (satisfying minimum quotas only)
    const candLower = model.variables.map((v, j) =>
      roundForVarType(lower[j], v.type, false)
    );
    if (isFeasibleCandidate(model, candLower)) candidates.push(candLower);

    // Pick a feasible intuitive baseline strictly worse than (or closest non-trivial below) optimalVal
    const validScores = candidates
      .map((x) => evaluateObjective(model, x))
      .filter((z) => z <= optimalVal + 1e-5);

    const nonZeroLower = validScores.filter((z) => z > 0 && z < optimalVal - 1e-4);
    if (nonZeroLower.length > 0) {
      // Pick the most realistic intuitive baseline (largest sub-optimal feasible baseline)
      return Math.max(...nonZeroLower);
    }
    if (validScores.length > 0) {
      return Math.max(...validScores);
    }
    return null;
  }

  // Minimize: satisfy all >= constraints starting from lower bounds with equal share of remaining aggregate demand
  let minStep = 0;
  for (const c of model.constraints) {
    if (c.operator === '>=' || c.operator === '=') {
      const usedAtLower = c.coefficients.reduce(
        (s, a, j) => s + a * lower[j],
        0
      );
      const deficit = c.rhs - usedAtLower;
      if (deficit > 1e-7) {
        const rowSum = c.coefficients.reduce((s, a) => s + Math.max(0, a), 0);
        if (rowSum > 1e-9) {
          minStep = Math.max(minStep, deficit / rowSum);
        }
      }
    }
  }

  const candMin = model.variables.map((v, j) =>
    roundForVarType(lower[j] + minStep, v.type, false)
  );
  if (isFeasibleCandidate(model, candMin)) {
    return evaluateObjective(model, candMin);
  }
  return null;
}

export function computeDecisionInsights(params: {
  effectiveModel: ORModel;
  result: OROptimizationResult;
  solveTimeMs: number;
  lang: Lang;
}): DecisionInsightsResult {
  const { effectiveModel, result, solveTimeMs, lang } = params;
  const isAr = lang === 'ar';
  const objUnit = (
    isAr ? effectiveModel.objectiveUnitAr : effectiveModel.objectiveUnitEn
  ).trim() || (isAr ? 'جنيه' : 'EGP');
  const roundedMs = Math.max(1, Math.round(solveTimeMs));
  const timingLabel = isAr
    ? `المحرك جاهز · ${formatNum(roundedMs, 'ar', 0)} مللي ثانية`
    : `Ready · ${formatNum(roundedMs, 'en', 0)} ms`;

  const isFeasible =
    (result.status === 'unique_optimal' ||
      result.status === 'multiple_optimal') &&
    result.objectiveValue !== null;

  if (!isFeasible || result.objectiveValue === null) {
    return {
      hasValidComparison: false,
      baselineObjective: null,
      optimalObjective: null,
      gainAmount: null,
      gainPercent: null,
      isCostSaving: effectiveModel.objectiveType === 'minimize',
      solveTimeMs: roundedMs,
      roiHeadline: isAr
        ? 'الشروط متعارضة ومحتاجة مراجعة'
        : 'Conflicting rules need adjustment',
      roiSubtext: '',
      timingLabel,
      hasBottleneck: false,
      bottleneckResourceName: null,
      bottleneckPct: null,
      bottleneckHeadline: isAr
        ? 'الشروط متعارضة (مفيش حل)'
        : 'Conflicting rules prevent a solution',
      bottleneckDetail: '',
    };
  }

  const optVal = result.objectiveValue.decimal;
  const baseline = computeBaselineObjective(effectiveModel, optVal);
  const isMin = effectiveModel.objectiveType === 'minimize';

  let gainAmount: number | null = null;
  let gainPercent: number | null = null;
  let hasValidComparison = false;

  if (baseline !== null) {
    const diff = isMin ? baseline - optVal : optVal - baseline;
    if (diff > 1e-4) {
      hasValidComparison = true;
      gainAmount = diff;
      if (Math.abs(baseline) > 1e-6) {
        gainPercent = (diff / Math.abs(baseline)) * 100;
      }
    }
  }

  let roiHeadline: string;
  const roiSubtext = '';

  if (hasValidComparison && gainAmount !== null) {
    const amtStr = formatNum(gainAmount, lang, 0);
    if (isMin) {
      roiHeadline = isAr
        ? `توفير ${amtStr} ${objUnit} عن التوزيع العشوائي`
        : `Save ${amtStr} ${objUnit} vs. Equal Split`;
    } else {
      roiHeadline = isAr
        ? `+${amtStr} ${objUnit} زيادة عن التوزيع العشوائي`
        : `+${amtStr} ${objUnit} Extra vs. Equal Split`;
    }
  } else {
    roiHeadline = isAr
      ? 'الخطة وصلت لأعلى كفاءة ممكنة'
      : 'Maximum Feasible Efficiency Reached';
  }

  // Bottleneck Detection across constraints
  const leqAnalysis = effectiveModel.constraints
    .map((c, idx) => {
      if (c.operator !== '<=' || c.rhs <= 0) return null;
      const used = c.coefficients.reduce(
        (sum, a, j) => sum + a * (result.variableValues[j]?.decimal ?? 0),
        0
      );
      const pct = Math.max(0, Math.min(100, Math.round((used / c.rhs) * 100)));
      const dualVar = result.dualModel.dualVariables[idx];
      const shadowMag = dualVar?.shadowPrice
        ? Math.abs(dualVar.shadowPrice.decimal)
        : 0;
      const isBinding = pct >= 100 || used >= c.rhs - 1e-4;
      return {
        name: (isAr ? c.nameAr : c.nameEn).trim() || (isAr ? 'مورد أساسي' : 'Primary Resource'),
        pct,
        isBinding,
        shadowMag,
      };
    })
    .filter(
      (
        item
      ): item is {
        name: string;
        pct: number;
        isBinding: boolean;
        shadowMag: number;
      } => item !== null
    )
    .sort((a, b) => {
      if (a.isBinding !== b.isBinding) return a.isBinding ? -1 : 1;
      if (Math.abs(b.shadowMag - a.shadowMag) > 1e-4) {
        return b.shadowMag - a.shadowMag;
      }
      return b.pct - a.pct;
    });

  let hasBottleneck = false;
  let bottleneckResourceName: string | null = null;
  let bottleneckPct: number | null = null;
  let bottleneckHeadline: string;
  const bottleneckDetail = '';

  if (leqAnalysis.length > 0 && leqAnalysis[0].isBinding) {
    const top = leqAnalysis[0];
    hasBottleneck = true;
    bottleneckResourceName = top.name;
    bottleneckPct = 100;
    bottleneckHeadline = isAr
      ? `أكتر حاجة مقيّدة شغلك دلوقتي: ${top.name}`
      : `Current bottleneck: ${top.name}`;
  } else if (leqAnalysis.length > 0 && leqAnalysis[0].pct >= 85) {
    const top = leqAnalysis[0];
    hasBottleneck = true;
    bottleneckResourceName = top.name;
    bottleneckPct = top.pct;
    bottleneckHeadline = isAr
      ? `أكتر حاجة مقيّدة شغلك دلوقتي: ${top.name}`
      : `Nearest bottleneck: ${top.name}`;
  } else {
    const bindingQuota = effectiveModel.constraints.find((c, idx) => {
      if (c.operator !== '>=') return false;
      const used = c.coefficients.reduce(
        (sum, a, j) => sum + a * (result.variableValues[j]?.decimal ?? 0),
        0
      );
      const isAtMin = Math.abs(used - c.rhs) <= 1e-4;
      const shadow = Math.abs(
        result.dualModel.dualVariables[idx]?.shadowPrice?.decimal ?? 0
      );
      return isAtMin && shadow > 1e-5;
    });

    if (bindingQuota) {
      const qName = (isAr ? bindingQuota.nameAr : bindingQuota.nameEn).trim() || (isAr ? 'الشرط الأساسي' : 'Core Rule');
      hasBottleneck = true;
      bottleneckResourceName = qName;
      bottleneckPct = 100;
      bottleneckHeadline = isAr
        ? `أكتر حاجة مقيّدة شغلك دلوقتي: ${qName}`
        : `Current bottleneck: ${qName}`;
    } else {
      bottleneckHeadline = isAr
        ? 'مفيش موارد مقيّدة شغلك دلوقتي'
        : 'No active bottlenecks';
    }
  }

  return {
    hasValidComparison,
    baselineObjective: baseline,
    optimalObjective: optVal,
    gainAmount,
    gainPercent,
    isCostSaving: isMin,
    solveTimeMs: roundedMs,
    roiHeadline,
    roiSubtext,
    timingLabel,
    hasBottleneck,
    bottleneckResourceName,
    bottleneckPct,
    bottleneckHeadline,
    bottleneckDetail,
  };
}
