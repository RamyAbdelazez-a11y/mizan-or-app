import {
  BnBNode,
  Constraint,
  ConstraintOperator,
  DualConstraintInfo,
  DualModel,
  DualVariableInfo,
  Graphical2DResult,
  GraphicalLine2D,
  ObjectiveType,
  ORModel,
  OROptimizationResult,
  Point2D,
  SerializedFraction,
  SimplexTableauStep,
  SolutionStatus,
  StandardFormRow,
  WhatIfResult,
} from '../types/or';
import {
  BigM,
  BIGM_ZERO,
  bigMAdd,
  bigMCmp,
  bigMIsZero,
  bigMMulFrac,
  bigMSub,
  Fraction,
  serializeBigM,
} from './fraction';

interface InternalConstraint {
  originalIndex: number; // -1 for implicit binary/branch bounds
  nameAr: string;
  nameEn: string;
  coeffs: Fraction[];
  operator: ConstraintOperator;
  rhs: Fraction;
  signFlipped: boolean;
}

interface LPInternalResult {
  status: SolutionStatus;
  objectiveValue: Fraction | null;
  variableValues: Fraction[];
  tableauSteps: SimplexTableauStep[];
  shadowPrices: (Fraction | null)[];
  constraintSlacks: (Fraction | null)[];
  alternateSolution: Fraction[] | null;
  finalBasicVars: string[];
  finalColHeaders: string[];
  finalRows: Fraction[][];
  finalRhs: Fraction[];
  finalZRow: BigM[];
  finalZRhs: BigM;
}

function safeFiniteNumber(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

function buildInternalConstraints(
  model: ORModel,
  extraConstraints: {
    coeffs: Fraction[];
    operator: ConstraintOperator;
    rhs: Fraction;
    nameAr: string;
    nameEn: string;
  }[] = []
): InternalConstraint[] {
  const list: InternalConstraint[] = [];

  model.constraints.forEach((c, idx) => {
    const coeffs = model.variables.map((_, j) =>
      Fraction.fromNumber(safeFiniteNumber(c.coefficients[j] ?? 0))
    );
    let rhs = Fraction.fromNumber(safeFiniteNumber(c.rhs));
    let op = c.operator;
    let signFlipped = false;

    if (rhs.isNegative()) {
      rhs = rhs.neg();
      for (let j = 0; j < coeffs.length; j++) {
        coeffs[j] = coeffs[j].neg();
      }
      if (op === '<=') op = '>=';
      else if (op === '>=') op = '<=';
      signFlipped = true;
    }

    list.push({
      originalIndex: idx,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      coeffs,
      operator: op,
      rhs,
      signFlipped,
    });
  });

  // Implicit x_j <= 1 for binary variables
  model.variables.forEach((v, j) => {
    if (v.type === 'binary') {
      const coeffs = model.variables.map((_, k) =>
        k === j ? Fraction.ONE : Fraction.ZERO
      );
      list.push({
        originalIndex: -1,
        nameAr: `قيد ثنائي (${v.symbol} <= 1)`,
        nameEn: `Binary bound (${v.symbol} <= 1)`,
        coeffs,
        operator: '<=',
        rhs: Fraction.ONE,
        signFlipped: false,
      });
    }
  });

  // Branch & bound or emergency extra constraints
  extraConstraints.forEach((ec) => {
    const coeffs = ec.coeffs.slice();
    let rhs = ec.rhs;
    let op = ec.operator;
    let signFlipped = false;

    if (rhs.isNegative()) {
      rhs = rhs.neg();
      for (let j = 0; j < coeffs.length; j++) {
        coeffs[j] = coeffs[j].neg();
      }
      if (op === '<=') op = '>=';
      else if (op === '>=') op = '<=';
      signFlipped = true;
    }

    list.push({
      originalIndex: -1,
      nameAr: ec.nameAr,
      nameEn: ec.nameEn,
      coeffs,
      operator: op,
      rhs,
      signFlipped,
    });
  });

  return list;
}

export function solveSimplexLP(
  model: ORModel,
  extraConstraints: {
    coeffs: Fraction[];
    operator: ConstraintOperator;
    rhs: Fraction;
    nameAr: string;
    nameEn: string;
  }[] = [],
  recordSteps = true
): LPInternalResult {
  const numVars = model.variables.length;
  const isMax = model.objectiveType === 'maximize';

  if (numVars === 0) {
    return {
      status: 'infeasible',
      objectiveValue: null,
      variableValues: [],
      tableauSteps: [],
      shadowPrices: [],
      constraintSlacks: [],
      alternateSolution: null,
      finalBasicVars: [],
      finalColHeaders: [],
      finalRows: [],
      finalRhs: [],
      finalZRow: [],
      finalZRhs: BIGM_ZERO,
    };
  }

  const constraints = buildInternalConstraints(model, extraConstraints);
  const numRows = constraints.length;

  // Handle degenerate 0-constraint case
  if (numRows === 0) {
    const cVec = model.variables.map((v) =>
      Fraction.fromNumber(safeFiniteNumber(v.coefficient))
    );
    const unbounded = isMax
      ? cVec.some((c) => c.isPositive())
      : cVec.some((c) => c.isNegative());
    return {
      status: unbounded ? 'unbounded' : 'unique_optimal',
      objectiveValue: unbounded ? null : Fraction.ZERO,
      variableValues: model.variables.map(() => Fraction.ZERO),
      tableauSteps: [],
      shadowPrices: [],
      constraintSlacks: [],
      alternateSolution: null,
      finalBasicVars: [],
      finalColHeaders: model.variables.map((v) => v.symbol),
      finalRows: [],
      finalRhs: [],
      finalZRow: [],
      finalZRhs: BIGM_ZERO,
    };
  }

  // Build column definitions
  const colHeaders: string[] = model.variables.map((v) => v.symbol);
  const slackColForConstraint: (number | null)[] = new Array(numRows).fill(null);
  const surplusColForConstraint: (number | null)[] = new Array(numRows).fill(null);
  const artColForConstraint: (number | null)[] = new Array(numRows).fill(null);
  const isArtificialCol: boolean[] = [];

  for (let j = 0; j < numVars; j++) isArtificialCol.push(false);

  let sIdx = 1;
  let eIdx = 1;
  let aIdx = 1;

  constraints.forEach((c, i) => {
    if (c.operator === '<=') {
      slackColForConstraint[i] = colHeaders.length;
      colHeaders.push(`s${sIdx++}`);
      isArtificialCol.push(false);
    } else if (c.operator === '>=') {
      surplusColForConstraint[i] = colHeaders.length;
      colHeaders.push(`e${eIdx++}`);
      isArtificialCol.push(false);
      artColForConstraint[i] = colHeaders.length;
      colHeaders.push(`a${aIdx++}`);
      isArtificialCol.push(true);
    } else {
      artColForConstraint[i] = colHeaders.length;
      colHeaders.push(`a${aIdx++}`);
      isArtificialCol.push(true);
    }
  });

  const numCols = colHeaders.length;
  const rows: Fraction[][] = Array.from({ length: numRows }, () =>
    Array.from({ length: numCols }, () => Fraction.ZERO)
  );
  const rhs: Fraction[] = constraints.map((c) => c.rhs);
  const basicColIndices: number[] = new Array(numRows).fill(-1);

  constraints.forEach((c, i) => {
    for (let j = 0; j < numVars; j++) {
      rows[i][j] = c.coeffs[j];
    }
    if (slackColForConstraint[i] !== null) {
      const col = slackColForConstraint[i]!;
      rows[i][col] = Fraction.ONE;
      basicColIndices[i] = col;
    }
    if (surplusColForConstraint[i] !== null) {
      const col = surplusColForConstraint[i]!;
      rows[i][col] = Fraction.NEG_ONE;
    }
    if (artColForConstraint[i] !== null) {
      const col = artColForConstraint[i]!;
      rows[i][col] = Fraction.ONE;
      basicColIndices[i] = col;
    }
  });

  // Initial Z-row: Z - sum(c_j x_j) +/- sum(M a_k) = 0
  const zRow: BigM[] = Array.from({ length: numCols }, () => BIGM_ZERO);
  let zRhs: BigM = BIGM_ZERO;

  for (let j = 0; j < numVars; j++) {
    const cVal = Fraction.fromNumber(safeFiniteNumber(model.variables[j].coefficient));
    zRow[j] = { num: cVal.neg(), m: Fraction.ZERO };
  }
  for (let j = numVars; j < numCols; j++) {
    if (isArtificialCol[j]) {
      // Max: -M * a_k in obj => +M * a_k in Z-row
      // Min: +M * a_k in obj => -M * a_k in Z-row
      zRow[j] = { num: Fraction.ZERO, m: isMax ? Fraction.ONE : Fraction.NEG_ONE };
    }
  }

  // Eliminate basic artificial variables from Z-row
  for (let i = 0; i < numRows; i++) {
    const bCol = basicColIndices[i];
    if (isArtificialCol[bCol]) {
      const factor = zRow[bCol];
      if (!bigMIsZero(factor)) {
        for (let j = 0; j < numCols; j++) {
          zRow[j] = bigMSub(zRow[j], bigMMulFrac(factor, rows[i][j]));
        }
        zRhs = bigMSub(zRhs, bigMMulFrac(factor, rhs[i]));
      }
    }
  }

  const steps: SimplexTableauStep[] = [];
  const MAX_ITERATIONS = 500;
  let status: SolutionStatus = 'unique_optimal';
  let reachedTermination = false;

  const captureStep = (
    iteration: number,
    enteringCol: number | null,
    leavingRow: number | null,
    ratios: (Fraction | null)[],
    titleAr: string,
    titleEn: string,
    noteAr: string,
    noteEn: string
  ) => {
    if (!recordSteps) return;
    steps.push({
      iteration,
      titleAr,
      titleEn,
      colHeaders: [...colHeaders],
      basicVars: basicColIndices.map((idx) => colHeaders[idx]),
      rows: rows.map((r) => r.map((f) => f.serialize())),
      rhs: rhs.map((f) => f.serialize()),
      zRow: zRow.map((z) => serializeBigM(z)),
      zRhs: serializeBigM(zRhs),
      enteringColIndex: enteringCol,
      leavingRowIndex: leavingRow,
      pivotElement:
        enteringCol !== null && leavingRow !== null
          ? rows[leavingRow][enteringCol].serialize()
          : null,
      ratios: ratios.map((r) => (r ? r.serialize() : null)),
      noteAr,
      noteEn,
    });
  };

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    // 1. Find entering variable
    let enteringCol: number | null = null;
    let bestVal = BIGM_ZERO;

    for (let j = 0; j < numCols; j++) {
      // Never re-enter an artificial variable once it has left or is non-basic
      if (isArtificialCol[j] && !basicColIndices.includes(j)) continue;
      const val = zRow[j];
      if (isMax) {
        if (bigMCmp(val, BIGM_ZERO) < 0) {
          if (enteringCol === null || bigMCmp(val, bestVal) < 0) {
            bestVal = val;
            enteringCol = j;
          }
        }
      } else {
        if (bigMCmp(val, BIGM_ZERO) > 0) {
          if (enteringCol === null || bigMCmp(val, bestVal) > 0) {
            bestVal = val;
            enteringCol = j;
          }
        }
      }
    }

    // Optimal condition reached
    if (enteringCol === null) {
      reachedTermination = true;
      captureStep(
        iter,
        null,
        null,
        new Array(numRows).fill(null),
        iter === 0 ? 'الجدول الابتدائي (الأمثل مباشرة)' : `الجدول النهائي (التكرار ${iter})`,
        iter === 0 ? 'Initial Tableau (Already Optimal)' : `Final Optimal Tableau (Iteration ${iter})`,
        'جميع معاملات صف الهدف Z تحقق شرط الأمثلية.',
        'All Z-row coefficients satisfy the optimality criterion.'
      );
      break;
    }

    // 2. Minimum Ratio Test
    const ratios: (Fraction | null)[] = new Array(numRows).fill(null);
    let leavingRow: number | null = null;
    let minRatio: Fraction | null = null;

    for (let i = 0; i < numRows; i++) {
      const aij = rows[i][enteringCol];
      if (aij.isPositive()) {
        const r = rhs[i].div(aij);
        ratios[i] = r;
        if (leavingRow === null) {
          minRatio = r;
          leavingRow = i;
        } else {
          const cmp = r.cmp(minRatio!);
          if (cmp < 0) {
            minRatio = r;
            leavingRow = i;
          } else if (cmp === 0) {
            // Prefer leaving artificial variable first, else Bland's rule (smallest col index)
            const curIsArt = isArtificialCol[basicColIndices[leavingRow]];
            const newIsArt = isArtificialCol[basicColIndices[i]];
            if (newIsArt && !curIsArt) {
              leavingRow = i;
            } else if (newIsArt === curIsArt && basicColIndices[i] < basicColIndices[leavingRow]) {
              leavingRow = i;
            }
          }
        }
      }
    }

    if (leavingRow === null) {
      reachedTermination = true;
      status = 'unbounded';
      captureStep(
        iter,
        enteringCol,
        null,
        ratios,
        `التكرار ${iter} — حل غير محدود`,
        `Iteration ${iter} — Unbounded`,
        `المتغير الداخل ${colHeaders[enteringCol]} لا يحتوي على معاملات موجبة في عموده، لذا الدالة غير محدودة.`,
        `Entering variable ${colHeaders[enteringCol]} has no positive column entries; objective is unbounded.`
      );
      break;
    }

    captureStep(
      iter,
      enteringCol,
      leavingRow,
      ratios,
      iter === 0 ? 'الجدول الابتدائي' : `التكرار ${iter}`,
      iter === 0 ? 'Initial Tableau' : `Iteration ${iter}`,
      `يدخل المتغير ${colHeaders[enteringCol]} ويخرج المتغير ${colHeaders[basicColIndices[leavingRow]]} بعنصر ارتكاز (${rows[leavingRow][enteringCol].toSmartString()}).`,
      `Entering ${colHeaders[enteringCol]}, leaving ${colHeaders[basicColIndices[leavingRow]]} with pivot (${rows[leavingRow][enteringCol].toSmartString()}).`
    );

    // 3. Pivot operation
    const pivotVal = rows[leavingRow][enteringCol];
    for (let j = 0; j < numCols; j++) {
      rows[leavingRow][j] = rows[leavingRow][j].div(pivotVal);
    }
    rhs[leavingRow] = rhs[leavingRow].div(pivotVal);

    for (let i = 0; i < numRows; i++) {
      if (i === leavingRow) continue;
      const factor = rows[i][enteringCol];
      if (!factor.isZero()) {
        for (let j = 0; j < numCols; j++) {
          rows[i][j] = rows[i][j].sub(factor.mul(rows[leavingRow][j]));
        }
        rhs[i] = rhs[i].sub(factor.mul(rhs[leavingRow]));
      }
    }

    const zFactor = zRow[enteringCol];
    if (!bigMIsZero(zFactor)) {
      for (let j = 0; j < numCols; j++) {
        zRow[j] = bigMSub(zRow[j], bigMMulFrac(zFactor, rows[leavingRow][j]));
      }
      zRhs = bigMSub(zRhs, bigMMulFrac(zFactor, rhs[leavingRow]));
    }

    basicColIndices[leavingRow] = enteringCol;
  }

  // Check Infeasibility (artificial variable > 0 in final basis, zRhs has non-zero M, or iteration cap reached)
  let isInfeasible = !reachedTermination && status !== 'unbounded';
  if (!isInfeasible) {
    for (let i = 0; i < numRows; i++) {
      if (isArtificialCol[basicColIndices[i]] && rhs[i].isPositive()) {
        isInfeasible = true;
        break;
      }
    }
  }
  if (!zRhs.m.isZero() && status !== 'unbounded') {
    isInfeasible = true;
  }

  if (isInfeasible) {
    status = 'infeasible';
    return {
      status,
      objectiveValue: null,
      variableValues: model.variables.map(() => Fraction.ZERO),
      tableauSteps: steps,
      shadowPrices: model.constraints.map(() => null),
      constraintSlacks: model.constraints.map(() => null),
      alternateSolution: null,
      finalBasicVars: basicColIndices.map((idx) => colHeaders[idx]),
      finalColHeaders: colHeaders,
      finalRows: rows,
      finalRhs: rhs,
      finalZRow: zRow,
      finalZRhs: zRhs,
    };
  }

  if (status === 'unbounded') {
    return {
      status,
      objectiveValue: null,
      variableValues: model.variables.map(() => Fraction.ZERO),
      tableauSteps: steps,
      shadowPrices: model.constraints.map(() => null),
      constraintSlacks: model.constraints.map(() => null),
      alternateSolution: null,
      finalBasicVars: basicColIndices.map((idx) => colHeaders[idx]),
      finalColHeaders: colHeaders,
      finalRows: rows,
      finalRhs: rhs,
      finalZRow: zRow,
      finalZRhs: zRhs,
    };
  }

  // Extract variable values
  const variableValues: Fraction[] = Array.from({ length: numVars }, () => Fraction.ZERO);
  for (let i = 0; i < numRows; i++) {
    const col = basicColIndices[i];
    if (col < numVars) {
      variableValues[col] = rhs[i];
    }
  }

  // Extract Shadow Prices & slacks for original user constraints
  const shadowPrices: (Fraction | null)[] = model.constraints.map(() => null);
  const constraintSlacks: (Fraction | null)[] = model.constraints.map(() => null);

  constraints.forEach((c, i) => {
    if (c.originalIndex < 0) return;
    let sp: Fraction = Fraction.ZERO;
    let slackVal: Fraction = Fraction.ZERO;

    if (slackColForConstraint[i] !== null) {
      const sCol = slackColForConstraint[i]!;
      sp = zRow[sCol].num;
      const bRow = basicColIndices.indexOf(sCol);
      slackVal = bRow >= 0 ? rhs[bRow] : Fraction.ZERO;
    } else if (surplusColForConstraint[i] !== null) {
      const eCol = surplusColForConstraint[i]!;
      sp = zRow[eCol].num.neg();
      const bRow = basicColIndices.indexOf(eCol);
      slackVal = bRow >= 0 ? rhs[bRow] : Fraction.ZERO;
    } else if (artColForConstraint[i] !== null) {
      const aCol = artColForConstraint[i]!;
      sp = zRow[aCol].num;
      slackVal = Fraction.ZERO;
    }

    if (c.signFlipped) {
      sp = sp.neg();
    }

    shadowPrices[c.originalIndex] = sp;
    constraintSlacks[c.originalIndex] = slackVal;
  });

  // Check Multiple Optimal Solutions
  let alternateSolution: Fraction[] | null = null;
  for (let j = 0; j < numCols; j++) {
    if (isArtificialCol[j] || basicColIndices.includes(j)) continue;
    if (bigMIsZero(zRow[j])) {
      // Try pivoting j in with positive ratio to see if it yields a distinct point
      let minR: Fraction | null = null;
      let leaveR = -1;
      for (let i = 0; i < numRows; i++) {
        if (rows[i][j].isPositive()) {
          const r = rhs[i].div(rows[i][j]);
          if (minR === null || r.cmp(minR) < 0) {
            minR = r;
            leaveR = i;
          }
        }
      }
      if (leaveR >= 0 && minR !== null && minR.isPositive()) {
        // Compute alternate point
        const altVals: Fraction[] = Array.from({ length: numVars }, () => Fraction.ZERO);
        for (let i = 0; i < numRows; i++) {
          if (i === leaveR) {
            if (j < numVars) altVals[j] = minR;
          } else {
            const bCol = basicColIndices[i];
            if (bCol < numVars) {
              altVals[bCol] = rhs[i].sub(rows[i][j].mul(minR));
            }
          }
        }
        const differs = altVals.some((val, idx) => !val.eq(variableValues[idx]));
        if (differs) {
          status = 'multiple_optimal';
          alternateSolution = altVals;
          break;
        }
      } else if (leaveR === -1) {
        // Ray of alternate optimal solutions with zero slope
        status = 'multiple_optimal';
        break;
      }
    }
  }

  return {
    status,
    objectiveValue: zRhs.num,
    variableValues,
    tableauSteps: steps,
    shadowPrices,
    constraintSlacks,
    alternateSolution,
    finalBasicVars: basicColIndices.map((idx) => colHeaders[idx]),
    finalColHeaders: colHeaders,
    finalRows: rows,
    finalRhs: rhs,
    finalZRow: zRow,
    finalZRhs: zRhs,
  };
}

function buildStandardForm(model: ORModel) {
  const slackVars: string[] = [];
  const surplusVars: string[] = [];
  const artificialVars: string[] = [];

  let sIdx = 1;
  let eIdx = 1;
  let aIdx = 1;

  const rows: StandardFormRow[] = model.constraints.map((c) => {
    const terms: string[] = [];
    model.variables.forEach((v, j) => {
      const coeff = Fraction.fromNumber(safeFiniteNumber(c.coefficients[j] ?? 0));
      if (coeff.isZero()) return;
      const absStr = coeff.abs().eq(Fraction.ONE) ? '' : `${coeff.abs().toSmartString()} `;
      if (terms.length === 0) {
        terms.push(`${coeff.isNegative() ? '-' : ''}${absStr}${v.symbol}`);
      } else {
        terms.push(`${coeff.isNegative() ? ' - ' : ' + '}${absStr}${v.symbol}`);
      }
    });
    if (terms.length === 0) terms.push('0');

    const addedVars: string[] = [];
    if (c.operator === '<=') {
      const s = `s${sIdx++}`;
      slackVars.push(s);
      addedVars.push(s);
      terms.push(` + ${s}`);
    } else if (c.operator === '>=') {
      const e = `e${eIdx++}`;
      const a = `a${aIdx++}`;
      surplusVars.push(e);
      artificialVars.push(a);
      addedVars.push(e, a);
      terms.push(` - ${e} + ${a}`);
    } else {
      const a = `a${aIdx++}`;
      artificialVars.push(a);
      addedVars.push(a);
      terms.push(` + ${a}`);
    }

    return {
      constraintNameAr: c.nameAr,
      constraintNameEn: c.nameEn,
      expression: terms.join(''),
      rhs: Fraction.fromNumber(safeFiniteNumber(c.rhs)).toSmartString(),
      addedVars,
    };
  });

  const objTerms = model.variables.map((v, idx) => {
    const c = Fraction.fromNumber(safeFiniteNumber(v.coefficient));
    const absStr = c.abs().toSmartString();
    if (idx === 0) return `${c.isNegative() ? '-' : ''}${absStr} ${v.symbol}`;
    return `${c.isNegative() ? ' - ' : ' + '}${absStr} ${v.symbol}`;
  });
  const mSign = model.objectiveType === 'maximize' ? ' - ' : ' + ';
  const artTerms = artificialVars.map((a) => `${mSign}M ${a}`).join('');

  return {
    objectiveExpression: `${model.objectiveType === 'maximize' ? 'Max' : 'Min'} Z = ${objTerms.join('')}${artTerms}`,
    rows,
    slackVars,
    surplusVars,
    artificialVars,
  };
}

function buildDualModel(
  model: ORModel,
  shadowPrices: (Fraction | null)[],
  slacks: (Fraction | null)[]
): DualModel {
  const primalIsMax = model.objectiveType === 'maximize';
  const dualObjectiveType: ObjectiveType = primalIsMax ? 'minimize' : 'maximize';

  const dualVariables: DualVariableInfo[] = model.constraints.map((c, i) => {
    let signRule: '>= 0' | '<= 0' | 'URS' = '>= 0';
    let isNormal = true;

    if (primalIsMax) {
      if (c.operator === '<=') {
        signRule = '>= 0';
        isNormal = true;
      } else if (c.operator === '>=') {
        signRule = '<= 0';
        isNormal = false;
      } else {
        signRule = 'URS';
        isNormal = false;
      }
    } else {
      if (c.operator === '>=') {
        signRule = '>= 0';
        isNormal = true;
      } else if (c.operator === '<=') {
        signRule = '<= 0';
        isNormal = false;
      } else {
        signRule = 'URS';
        isNormal = false;
      }
    }

    const sp = shadowPrices[i] ?? null;
    const sl = slacks[i] ?? null;
    const isBinding = sl !== null ? sl.isZero() : false;

    return {
      symbol: `y${i + 1}`,
      primalConstraintIndex: i,
      primalConstraintNameAr: c.nameAr,
      primalConstraintNameEn: c.nameEn,
      primalOperator: c.operator,
      signRule,
      isNormal,
      objectiveCoeff: Fraction.fromNumber(safeFiniteNumber(c.rhs)).serialize(),
      shadowPrice: sp ? sp.serialize() : null,
      slackOrSurplus: sl ? sl.serialize() : null,
      isBinding,
    };
  });

  const dualConstraints: DualConstraintInfo[] = model.variables.map((v, j) => {
    const terms = model.constraints.map((c, i) => ({
      varSymbol: `y${i + 1}`,
      coeff: Fraction.fromNumber(safeFiniteNumber(c.coefficients[j] ?? 0)).serialize(),
    }));
    return {
      symbol: `D${j + 1}`,
      primalVarNameAr: v.nameAr,
      primalVarNameEn: v.nameEn,
      terms,
      operator: primalIsMax ? '>=' : '<=',
      rhs: Fraction.fromNumber(safeFiniteNumber(v.coefficient)).serialize(),
    };
  });

  let dualObj: Fraction | null = null;
  if (shadowPrices.every((sp) => sp !== null)) {
    dualObj = model.constraints.reduce((acc, c, i) => {
      return acc.add(Fraction.fromNumber(safeFiniteNumber(c.rhs)).mul(shadowPrices[i]!));
    }, Fraction.ZERO);
  }

  return {
    objectiveType: dualObjectiveType,
    dualVariables,
    dualConstraints,
    dualObjectiveValue: dualObj ? dualObj.serialize() : null,
  };
}

export function solveGraphical2D(
  model: ORModel,
  optResult: {
    status: SolutionStatus;
    objectiveValue: Fraction | null;
    variableValues: Fraction[];
    isIntegerModel: boolean;
  }
): Graphical2DResult | null {
  if (model.variables.length !== 2) return null;

  const v1 = model.variables[0];
  const v2 = model.variables[1];
  const c1 = safeFiniteNumber(v1.coefficient);
  const c2 = safeFiniteNumber(v2.coefficient);

  interface Line2D {
    a1: number;
    a2: number;
    b: number;
    op: ConstraintOperator;
  }

  const allConstraints: Line2D[] = model.constraints.map((c) => ({
    a1: safeFiniteNumber(c.coefficients[0] ?? 0),
    a2: safeFiniteNumber(c.coefficients[1] ?? 0),
    b: safeFiniteNumber(c.rhs),
    op: c.operator,
  }));

  if (v1.type === 'binary') allConstraints.push({ a1: 1, a2: 0, b: 1, op: '<=' });
  if (v2.type === 'binary') allConstraints.push({ a1: 0, a2: 1, b: 1, op: '<=' });

  // Non-negativity lines
  const boundaryLines: { a1: number; a2: number; b: number }[] = [
    ...allConstraints.map((c) => ({ a1: c.a1, a2: c.a2, b: c.b })),
    { a1: 1, a2: 0, b: 0 }, // x1 = 0
    { a1: 0, a2: 1, b: 0 }, // x2 = 0
  ];

  const eps = 1e-7;
  const isFeasible = (x: number, y: number): boolean => {
    if (x < -eps || y < -eps) return false;
    for (const c of allConstraints) {
      const lhs = c.a1 * x + c.a2 * y;
      if (c.op === '<=' && lhs > c.b + eps) return false;
      if (c.op === '>=' && lhs < c.b - eps) return false;
      if (c.op === '=' && Math.abs(lhs - c.b) > eps) return false;
    }
    return true;
  };

  // Pairwise intersections
  const rawPts: { x: number; y: number }[] = [];
  for (let i = 0; i < boundaryLines.length; i++) {
    for (let j = i + 1; j < boundaryLines.length; j++) {
      const L1 = boundaryLines[i];
      const L2 = boundaryLines[j];
      const det = L1.a1 * L2.a2 - L2.a1 * L1.a2;
      if (Math.abs(det) < 1e-10) continue;
      const x = (L1.b * L2.a2 - L2.b * L1.a2) / det;
      const y = (L1.a1 * L2.b - L2.a1 * L1.b) / det;
      if (isFeasible(x, y)) {
        rawPts.push({
          x: Math.abs(x) < eps ? 0 : x,
          y: Math.abs(y) < eps ? 0 : y,
        });
      }
    }
  }

  // Deduplicate
  const uniquePts: { x: number; y: number }[] = [];
  rawPts.forEach((p) => {
    if (!uniquePts.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-5)) {
      uniquePts.push(p);
    }
  });

  // Determine viewport bounds cleanly
  let maxX = 10;
  let maxY = 10;
  const candidateX: number[] = [];
  const candidateY: number[] = [];

  uniquePts.forEach((p) => {
    candidateX.push(p.x);
    candidateY.push(p.y);
  });
  allConstraints.forEach((c) => {
    if (Math.abs(c.a1) > 1e-9 && c.b / c.a1 > 0) candidateX.push(c.b / c.a1);
    if (Math.abs(c.a2) > 1e-9 && c.b / c.a2 > 0) candidateY.push(c.b / c.a2);
  });
  if (optResult.variableValues.length === 2) {
    candidateX.push(optResult.variableValues[0].toNumber());
    candidateY.push(optResult.variableValues[1].toNumber());
  }

  if (candidateX.length > 0) {
    maxX = Math.max(4, Math.ceil(Math.max(...candidateX) * 1.2));
  }
  if (candidateY.length > 0) {
    maxY = Math.max(4, Math.ceil(Math.max(...candidateY) * 1.2));
  }

  // Check if region is unbounded (test far box corners)
  const testBoxPts = [
    { x: maxX * 2, y: 0 },
    { x: 0, y: maxY * 2 },
    { x: maxX * 2, y: maxY * 2 },
  ];
  const isUnboundedRegion = testBoxPts.some((p) => isFeasible(p.x, p.y));

  // If unbounded but feasible, clip polygon with bounding box x <= maxX, y <= maxY
  const polySource = [...uniquePts];
  if (isUnboundedRegion && optResult.status !== 'infeasible') {
    const clipLines = [
      ...boundaryLines,
      { a1: 1, a2: 0, b: maxX },
      { a1: 0, a2: 1, b: maxY },
    ];
    for (let i = 0; i < clipLines.length; i++) {
      for (let j = i + 1; j < clipLines.length; j++) {
        const L1 = clipLines[i];
        const L2 = clipLines[j];
        const det = L1.a1 * L2.a2 - L2.a1 * L1.a2;
        if (Math.abs(det) < 1e-10) continue;
        const x = (L1.b * L2.a2 - L2.b * L1.a2) / det;
        const y = (L1.a1 * L2.b - L2.a1 * L1.b) / det;
        if (
          x <= maxX + eps &&
          y <= maxY + eps &&
          isFeasible(x, y) &&
          !polySource.some((q) => Math.hypot(x - q.x, y - q.y) < 1e-5)
        ) {
          polySource.push({
            x: Math.abs(x) < eps ? 0 : x,
            y: Math.abs(y) < eps ? 0 : y,
          });
        }
      }
    }
  }

  // Sort polygon vertices counterclockwise around centroid
  const cx =
    polySource.length > 0
      ? polySource.reduce((s, p) => s + p.x, 0) / polySource.length
      : 0;
  const cy =
    polySource.length > 0
      ? polySource.reduce((s, p) => s + p.y, 0) / polySource.length
      : 0;

  const sortedPoly = [...polySource]
    .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
    .map((p) => ({ x1: p.x, x2: p.y }));

  // Build graphical lines clipped to [0, maxX] x [0, maxY]
  const lines: GraphicalLine2D[] = model.constraints.map((c, idx) => {
    const a1 = c.coefficients[0] ?? 0;
    const a2 = c.coefficients[1] ?? 0;
    const b = c.rhs;
    const pts: { x: number; y: number }[] = [];

    if (Math.abs(a2) > 1e-9) {
      const yAt0 = b / a2;
      if (yAt0 >= -eps && yAt0 <= maxY + eps) pts.push({ x: 0, y: Math.max(0, yAt0) });
      const yAtMax = (b - a1 * maxX) / a2;
      if (yAtMax >= -eps && yAtMax <= maxY + eps)
        pts.push({ x: maxX, y: Math.max(0, Math.min(maxY, yAtMax)) });
    }
    if (Math.abs(a1) > 1e-9) {
      const xAt0 = b / a1;
      if (xAt0 >= -eps && xAt0 <= maxX + eps) pts.push({ x: Math.max(0, xAt0), y: 0 });
      const xAtMax = (b - a2 * maxY) / a1;
      if (xAtMax >= -eps && xAtMax <= maxX + eps)
        pts.push({ x: Math.max(0, Math.min(maxX, xAtMax)), y: maxY });
    }

    const dedup: { x: number; y: number }[] = [];
    pts.forEach((p) => {
      if (!dedup.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-4)) {
        dedup.push(p);
      }
    });

    return {
      id: c.id || `line-${idx}`,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      a1,
      a2,
      operator: c.operator,
      rhs: b,
      p1: dedup[0] ?? { x: 0, y: 0 },
      p2: dedup[1] ?? dedup[0] ?? { x: 0, y: 0 },
    };
  });

  const optX1 = optResult.variableValues[0]?.toNumber() ?? 0;
  const optX2 = optResult.variableValues[1]?.toNumber() ?? 0;
  const hasOpt =
    optResult.status === 'unique_optimal' || optResult.status === 'multiple_optimal';

  const cornerPoints: Point2D[] = uniquePts.map((p, idx) => {
    const z = c1 * p.x + c2 * p.y;
    const isOpt =
      hasOpt &&
      !optResult.isIntegerModel &&
      Math.hypot(p.x - optX1, p.y - optX2) < 1e-4;
    return {
      x1: Number(p.x.toFixed(4)),
      x2: Number(p.y.toFixed(4)),
      z: Number(z.toFixed(4)),
      label: String.fromCharCode(65 + idx),
      isOptimal: isOpt,
    };
  });

  // Integer lattice points inside feasible region if integer model and compact grid
  const integerPoints: Point2D[] = [];
  if (optResult.isIntegerModel && maxX <= 30 && maxY <= 30) {
    for (let ix = 0; ix <= Math.floor(maxX); ix++) {
      for (let iy = 0; iy <= Math.floor(maxY); iy++) {
        if (
          (v1.type === 'continuous' || Number.isInteger(ix)) &&
          (v2.type === 'continuous' || Number.isInteger(iy)) &&
          isFeasible(ix, iy)
        ) {
          const isOpt = hasOpt && Math.hypot(ix - optX1, iy - optX2) < 1e-4;
          integerPoints.push({
            x1: ix,
            x2: iy,
            z: Number((c1 * ix + c2 * iy).toFixed(4)),
            label: `(${ix}, ${iy})`,
            isOptimal: isOpt,
            isIntegerPoint: true,
          });
        }
      }
    }
  } else if (optResult.isIntegerModel && hasOpt) {
    integerPoints.push({
      x1: optX1,
      x2: optX2,
      z: Number((c1 * optX1 + c2 * optX2).toFixed(4)),
      label: `(${optX1}, ${optX2})`,
      isOptimal: true,
      isIntegerPoint: true,
    });
  }

  return {
    x1LabelAr: v1.nameAr,
    x1LabelEn: v1.nameEn,
    x2LabelAr: v2.nameAr,
    x2LabelEn: v2.nameEn,
    maxX,
    maxY,
    lines,
    feasiblePolygon: sortedPoly,
    cornerPoints,
    integerPoints,
    isUnboundedRegion,
  };
}

function solveBranchAndBound(model: ORModel): {
  status: SolutionStatus;
  objectiveValue: Fraction | null;
  variableValues: Fraction[];
  bnbTree: BnBNode[];
  lpRelaxation: LPInternalResult;
  alternateSolution: Fraction[] | null;
} {
  const isMax = model.objectiveType === 'maximize';
  const intIndices = model.variables
    .map((v, idx) => (v.type === 'integer' || v.type === 'binary' ? idx : -1))
    .filter((idx) => idx >= 0);

  const rootLP = solveSimplexLP(model, [], true);
  const nodes: BnBNode[] = [];

  if (rootLP.status === 'infeasible' || rootLP.status === 'unbounded') {
    nodes.push({
      id: 'node-1',
      nodeNumber: 1,
      parentId: null,
      depth: 0,
      branchCondition: null,
      status: rootLP.status === 'infeasible' ? 'pruned_infeasible' : 'unbounded',
      lpStatus: rootLP.status,
      zValue: null,
      variables: rootLP.variableValues.map((f) => f.serialize()),
      fractionalVarIndex: null,
      isIncumbentWinner: false,
    });
    return {
      status: rootLP.status,
      objectiveValue: null,
      variableValues: model.variables.map(() => Fraction.ZERO),
      bnbTree: nodes,
      lpRelaxation: rootLP,
      alternateSolution: null,
    };
  }

  interface QueueItem {
    id: string;
    parentId: string | null;
    depth: number;
    branchCondition: string | null;
    extraConstraints: {
      coeffs: Fraction[];
      operator: ConstraintOperator;
      rhs: Fraction;
      nameAr: string;
      nameEn: string;
    }[];
    lpResult: LPInternalResult;
  }

  let incumbentZ: Fraction | null = null;
  let incumbentVars: Fraction[] | null = null;
  let incumbentNodeId: string | null = null;
  let hasAlternateOptimal = false;
  let alternateIntVars: Fraction[] | null = null;

  let nextId = 1;
  const rootItem: QueueItem = {
    id: `node-${nextId++}`,
    parentId: null,
    depth: 0,
    branchCondition: null,
    extraConstraints: [],
    lpResult: rootLP,
  };

  const queue: QueueItem[] = [rootItem];
  const MAX_NODES = 150;

  while (queue.length > 0 && nodes.length < MAX_NODES) {
    // Best-bound-first priority so tree converges immediately
    queue.sort((a, b) => {
      const za = a.lpResult.objectiveValue;
      const zb = b.lpResult.objectiveValue;
      if (!za && !zb) return 0;
      if (!za) return 1;
      if (!zb) return -1;
      return isMax ? zb.cmp(za) : za.cmp(zb);
    });

    const cur = queue.shift()!;
    const lp = cur.lpResult;
    const nodeNum = nodes.length + 1;

    if (lp.status === 'infeasible') {
      nodes.push({
        id: cur.id,
        nodeNumber: nodeNum,
        parentId: cur.parentId,
        depth: cur.depth,
        branchCondition: cur.branchCondition,
        status: 'pruned_infeasible',
        lpStatus: 'infeasible',
        zValue: null,
        variables: model.variables.map(() => Fraction.ZERO.serialize()),
        fractionalVarIndex: null,
        isIncumbentWinner: false,
      });
      continue;
    }

    if (lp.status === 'unbounded' || !lp.objectiveValue) {
      nodes.push({
        id: cur.id,
        nodeNumber: nodeNum,
        parentId: cur.parentId,
        depth: cur.depth,
        branchCondition: cur.branchCondition,
        status: 'unbounded',
        lpStatus: 'unbounded',
        zValue: null,
        variables: lp.variableValues.map((f) => f.serialize()),
        fractionalVarIndex: null,
        isIncumbentWinner: false,
      });
      continue;
    }

    const zVal = lp.objectiveValue;

    // Bound pruning check
    if (incumbentZ !== null) {
      const isWorse = isMax ? zVal.cmp(incumbentZ) < 0 : zVal.cmp(incumbentZ) > 0;
      if (isWorse) {
        nodes.push({
          id: cur.id,
          nodeNumber: nodeNum,
          parentId: cur.parentId,
          depth: cur.depth,
          branchCondition: cur.branchCondition,
          status: 'pruned_bound',
          lpStatus: lp.status,
          zValue: zVal.serialize(),
          variables: lp.variableValues.map((f) => f.serialize()),
          fractionalVarIndex: null,
          isIncumbentWinner: false,
        });
        continue;
      }
    }

    // Check integrality
    let fracIdx: number | null = null;
    for (const idx of intIndices) {
      if (!lp.variableValues[idx].isInteger()) {
        fracIdx = idx;
        break;
      }
    }

    if (fracIdx === null) {
      // Integer feasible candidate!
      const isStrictlyBetter =
        incumbentZ === null ||
        (isMax ? zVal.cmp(incumbentZ) > 0 : zVal.cmp(incumbentZ) < 0);
      const isTied = incumbentZ !== null && zVal.eq(incumbentZ);

      if (isStrictlyBetter) {
        incumbentZ = zVal;
        incumbentVars = lp.variableValues;
        incumbentNodeId = cur.id;
        hasAlternateOptimal = false;
        alternateIntVars = null;
      } else if (
        isTied &&
        incumbentVars &&
        lp.variableValues.some((v, idx) => !v.eq(incumbentVars![idx]))
      ) {
        hasAlternateOptimal = true;
        alternateIntVars = lp.variableValues;
      }

      nodes.push({
        id: cur.id,
        nodeNumber: nodeNum,
        parentId: cur.parentId,
        depth: cur.depth,
        branchCondition: cur.branchCondition,
        status: 'integer_candidate',
        lpStatus: lp.status,
        zValue: zVal.serialize(),
        variables: lp.variableValues.map((f) => f.serialize()),
        fractionalVarIndex: null,
        isIncumbentWinner: false,
      });
      continue;
    }

    // Branch on fractional variable fracIdx
    const fracVal = lp.variableValues[fracIdx];
    const floorVal = new Fraction(fracVal.floor(), 1n);
    const ceilVal = new Fraction(fracVal.ceil(), 1n);
    const varSym = model.variables[fracIdx].symbol;
    const coeffs = model.variables.map((_, k) =>
      k === fracIdx ? Fraction.ONE : Fraction.ZERO
    );

    nodes.push({
      id: cur.id,
      nodeNumber: nodeNum,
      parentId: cur.parentId,
      depth: cur.depth,
      branchCondition: cur.branchCondition,
      status: cur.depth === 0 ? 'root' : 'branched',
      lpStatus: lp.status,
      zValue: zVal.serialize(),
      variables: lp.variableValues.map((f) => f.serialize()),
      fractionalVarIndex: fracIdx,
      isIncumbentWinner: false,
    });

    const leftExtra = [
      ...cur.extraConstraints,
      {
        coeffs,
        operator: '<=' as ConstraintOperator,
        rhs: floorVal,
        nameAr: `تفرع ${varSym} <= ${floorVal.toExactString()}`,
        nameEn: `Branch ${varSym} <= ${floorVal.toExactString()}`,
      },
    ];
    const rightExtra = [
      ...cur.extraConstraints,
      {
        coeffs,
        operator: '>=' as ConstraintOperator,
        rhs: ceilVal,
        nameAr: `تفرع ${varSym} >= ${ceilVal.toExactString()}`,
        nameEn: `Branch ${varSym} >= ${ceilVal.toExactString()}`,
      },
    ];

    queue.push({
      id: `node-${nextId++}`,
      parentId: cur.id,
      depth: cur.depth + 1,
      branchCondition: `${varSym} <= ${floorVal.toExactString()}`,
      extraConstraints: leftExtra,
      lpResult: solveSimplexLP(model, leftExtra, false),
    });

    queue.push({
      id: `node-${nextId++}`,
      parentId: cur.id,
      depth: cur.depth + 1,
      branchCondition: `${varSym} >= ${ceilVal.toExactString()}`,
      extraConstraints: rightExtra,
      lpResult: solveSimplexLP(model, rightExtra, false),
    });
  }

  // Mark winner in tree
  nodes.forEach((n) => {
    if (n.id === incumbentNodeId) {
      n.status = 'optimal_integer';
      n.isIncumbentWinner = true;
    }
  });

  if (incumbentZ === null || incumbentVars === null) {
    return {
      status: 'infeasible',
      objectiveValue: null,
      variableValues: model.variables.map(() => Fraction.ZERO),
      bnbTree: nodes,
      lpRelaxation: rootLP,
      alternateSolution: null,
    };
  }

  return {
    status: hasAlternateOptimal ? 'multiple_optimal' : 'unique_optimal',
    objectiveValue: incumbentZ,
    variableValues: incumbentVars,
    bnbTree: nodes,
    lpRelaxation: rootLP,
    alternateSolution: alternateIntVars,
  };
}

export function solveORModel(model: ORModel): OROptimizationResult {
  const isIntegerModel = model.variables.some(
    (v) => v.type === 'integer' || v.type === 'binary'
  );

  const standardForm = buildStandardForm(model);

  if (isIntegerModel) {
    const bnb = solveBranchAndBound(model);
    const lp = bnb.lpRelaxation;
    const dualModel = buildDualModel(model, lp.shadowPrices, lp.constraintSlacks);
    const graphical2D = solveGraphical2D(model, {
      status: bnb.status,
      objectiveValue: bnb.objectiveValue,
      variableValues: bnb.variableValues,
      isIntegerModel: true,
    });

    return {
      status: bnb.status,
      isIntegerModel: true,
      objectiveValue: bnb.objectiveValue ? bnb.objectiveValue.serialize() : null,
      variableValues: bnb.variableValues.map((f) => f.serialize()),
      lpRelaxationObjectiveValue: lp.objectiveValue ? lp.objectiveValue.serialize() : null,
      lpRelaxationValues: lp.variableValues.map((f) => f.serialize()),
      tableauSteps: lp.tableauSteps,
      standardForm,
      dualModel,
      graphical2D,
      bnbTree: bnb.bnbTree,
      alternateSolution: bnb.alternateSolution
        ? bnb.alternateSolution.map((f) => f.serialize())
        : null,
    };
  }

  const lp = solveSimplexLP(model, [], true);
  const dualModel = buildDualModel(model, lp.shadowPrices, lp.constraintSlacks);
  const graphical2D = solveGraphical2D(model, {
    status: lp.status,
    objectiveValue: lp.objectiveValue,
    variableValues: lp.variableValues,
    isIntegerModel: false,
  });

  return {
    status: lp.status,
    isIntegerModel: false,
    objectiveValue: lp.objectiveValue ? lp.objectiveValue.serialize() : null,
    variableValues: lp.variableValues.map((f) => f.serialize()),
    lpRelaxationObjectiveValue: lp.objectiveValue ? lp.objectiveValue.serialize() : null,
    lpRelaxationValues: lp.variableValues.map((f) => f.serialize()),
    tableauSteps: lp.tableauSteps,
    standardForm,
    dualModel,
    graphical2D,
    bnbTree: [],
    alternateSolution: lp.alternateSolution
      ? lp.alternateSolution.map((f) => f.serialize())
      : null,
  };
}

export function runWhatIfDualSimplex(
  model: ORModel,
  beforeResult: OROptimizationResult,
  emergencyConstraint: Constraint
): WhatIfResult {
  // Dual Simplex Post-Optimality Analysis:
  // 1. Check whether the current optimal solution already satisfies the emergency constraint.
  // 2. If violated, perform Dual Simplex pivoting from the final optimal LP tableau (for LP)
  //    and re-solve exact model (including Branch & Bound if integer) for guaranteed truth.
  const newModel: ORModel = {
    ...model,
    constraints: [...model.constraints, emergencyConstraint],
  };

  const lpBefore = solveSimplexLP(model, [], false);
  const dualSteps: WhatIfResult['dualSimplexSteps'] = [];

  if (
    !beforeResult.isIntegerModel &&
    (lpBefore.status === 'unique_optimal' || lpBefore.status === 'multiple_optimal')
  ) {
    const numVars = model.variables.length;
    const isMax = model.objectiveType === 'maximize';

    // Check if current optimal violates emergency constraint
    let lhsVal = Fraction.ZERO;
    for (let j = 0; j < numVars; j++) {
      lhsVal = lhsVal.add(
        Fraction.fromNumber(safeFiniteNumber(emergencyConstraint.coefficients[j] ?? 0)).mul(
          lpBefore.variableValues[j]
        )
      );
    }
    const rhsVal = Fraction.fromNumber(safeFiniteNumber(emergencyConstraint.rhs));
    const violated =
      (emergencyConstraint.operator === '<=' && lhsVal.cmp(rhsVal) > 0) ||
      (emergencyConstraint.operator === '>=' && lhsVal.cmp(rhsVal) < 0) ||
      (emergencyConstraint.operator === '=' && !lhsVal.eq(rhsVal));

    if (!violated) {
      dualSteps.push({
        step: 1,
        descriptionAr: 'الحل الأمثل الحالي يحقق القيد الطارئ بالفعل — لا حاجة لإعادة الارتكاز.',
        descriptionEn: 'Current optimal solution already satisfies the emergency constraint — no pivot needed.',
        leavingRowVar: '—',
        enteringColVar: null,
        zValue: beforeResult.objectiveValue,
      });
    } else if (emergencyConstraint.operator !== '=') {
      // Convert >= to <= by negating, add slack s_new
      const sign = emergencyConstraint.operator === '>=' ? Fraction.NEG_ONE : Fraction.ONE;
      const newCoeffs = model.variables.map((_, j) =>
        Fraction.fromNumber(safeFiniteNumber(emergencyConstraint.coefficients[j] ?? 0)).mul(sign)
      );
      const newRhs = rhsVal.mul(sign);

      // Copy final tableau and append s_new column and new row
      const cols = [...lpBefore.finalColHeaders, 's_new'];
      const numCols = cols.length;
      const rows = lpBefore.finalRows.map((r) => [...r, Fraction.ZERO]);
      const rhs = [...lpBefore.finalRhs];
      const zRow: BigM[] = [...lpBefore.finalZRow, BIGM_ZERO];
      let zRhs = lpBefore.finalZRhs;
      const basicVars = [...lpBefore.finalBasicVars, 's_new'];

      // New row initially: sum(newCoeffs * x_j) + s_new = newRhs
      const addedRow: Fraction[] = Array.from({ length: numCols }, () => Fraction.ZERO);
      for (let j = 0; j < numVars; j++) addedRow[j] = newCoeffs[j];
      addedRow[numCols - 1] = Fraction.ONE;
      let addedRhs = newRhs;

      // Eliminate existing basic variables from addedRow
      for (let i = 0; i < rows.length; i++) {
        const bColIdx = cols.indexOf(lpBefore.finalBasicVars[i]);
        if (bColIdx >= 0 && !addedRow[bColIdx].isZero()) {
          const factor = addedRow[bColIdx];
          for (let j = 0; j < numCols; j++) {
            addedRow[j] = addedRow[j].sub(factor.mul(rows[i][j]));
          }
          addedRhs = addedRhs.sub(factor.mul(rhs[i]));
        }
      }

      rows.push(addedRow);
      rhs.push(addedRhs);

      // Dual Simplex loop: pick most negative RHS row -> pick entering col with min |zRow[j]/row[j]| for row[j] < 0
      for (let step = 1; step <= 40; step++) {
        let leaveIdx = -1;
        let mostNeg = Fraction.ZERO;
        for (let i = 0; i < rhs.length; i++) {
          if (rhs[i].cmp(mostNeg) < 0) {
            mostNeg = rhs[i];
            leaveIdx = i;
          }
        }
        if (leaveIdx === -1) break;

        let enterIdx = -1;
        let bestRatio: Fraction | null = null;
        for (let j = 0; j < numCols; j++) {
          if (cols[j].startsWith('a')) continue;
          const aij = rows[leaveIdx][j];
          if (aij.isNegative()) {
            // Dual ratio: |z_j| / |a_ij| (when primal optimal, z_j >= 0 for Max or <= 0 for Min)
            const zMag = isMax ? zRow[j].num : zRow[j].num.neg();
            if (zRow[j].m.isZero() && zMag.cmp(Fraction.ZERO) >= 0) {
              const ratio = zMag.div(aij.abs());
              if (bestRatio === null || ratio.cmp(bestRatio) < 0) {
                bestRatio = ratio;
                enterIdx = j;
              }
            }
          }
        }

        if (enterIdx === -1) {
          dualSteps.push({
            step,
            descriptionAr: `القيد (${basicVars[leaveIdx]}) سالب القيمة ولا توجد معاملات صالحة للموازنة — القيود متعارضة.`,
            descriptionEn: `Row (${basicVars[leaveIdx]}) has negative RHS with no negative pivot entries — Infeasible.`,
            leavingRowVar: basicVars[leaveIdx],
            enteringColVar: null,
            zValue: null,
          });
          break;
        }

        const leaveVar = basicVars[leaveIdx];
        const enterVar = cols[enterIdx];

        // Pivot
        const piv = rows[leaveIdx][enterIdx];
        for (let j = 0; j < numCols; j++) rows[leaveIdx][j] = rows[leaveIdx][j].div(piv);
        rhs[leaveIdx] = rhs[leaveIdx].div(piv);

        for (let i = 0; i < rows.length; i++) {
          if (i === leaveIdx) continue;
          const f = rows[i][enterIdx];
          if (!f.isZero()) {
            for (let j = 0; j < numCols; j++) rows[i][j] = rows[i][j].sub(f.mul(rows[leaveIdx][j]));
            rhs[i] = rhs[i].sub(f.mul(rhs[leaveIdx]));
          }
        }

        const zf = zRow[enterIdx];
        if (!bigMIsZero(zf)) {
          for (let j = 0; j < numCols; j++) {
            zRow[j] = bigMSub(zRow[j], bigMMulFrac(zf, rows[leaveIdx][j]));
          }
          zRhs = bigMSub(zRhs, bigMMulFrac(zf, rhs[leaveIdx]));
        }

        basicVars[leaveIdx] = enterVar;

        dualSteps.push({
          step,
          descriptionAr: `خطوة المراجعة الثنائية: خروج (${leaveVar}) لتعارض الجدوى ودخول (${enterVar}).`,
          descriptionEn: `Dual Simplex step: leaving (${leaveVar}) due to infeasibility, entering (${enterVar}).`,
          leavingRowVar: leaveVar,
          enteringColVar: enterVar,
          zValue: zRhs.num.serialize(),
        });
      }
    }
  }

  const afterResult = solveORModel(newModel);

  if (dualSteps.length === 0) {
    dualSteps.push({
      step: 1,
      descriptionAr:
        afterResult.status === 'infeasible'
          ? 'القيد الجديد أدى إلى تعارض تام مع القيود الحالية.'
          : 'تمت إعادة حساب خطة القرار بعد إدراج القيد الطارئ.',
      descriptionEn:
        afterResult.status === 'infeasible'
          ? 'The added constraint conflicts with existing constraints (Infeasible).'
          : 'Recomputed optimal basis after injecting the emergency constraint.',
      leavingRowVar: 's_new',
      enteringColVar: null,
      zValue: afterResult.objectiveValue,
    });
  }

  const deltaZ =
    beforeResult.objectiveValue && afterResult.objectiveValue
      ? afterResult.objectiveValue.decimal - beforeResult.objectiveValue.decimal
      : null;

  return {
    addedConstraint: emergencyConstraint,
    beforeStatus: beforeResult.status,
    beforeZ: beforeResult.objectiveValue,
    beforeVars: beforeResult.variableValues,
    afterResult,
    dualSimplexSteps: dualSteps,
    deltaZ,
  };
}
