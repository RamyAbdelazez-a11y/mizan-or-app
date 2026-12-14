export type ObjectiveType = 'maximize' | 'minimize';

export type VariableType = 'continuous' | 'integer' | 'binary';

export type ConstraintOperator = '<=' | '>=' | '=';

export type SolutionStatus =
  | 'unique_optimal'
  | 'multiple_optimal'
  | 'infeasible'
  | 'unbounded';

export interface DecisionVariable {
  id: string;
  symbol: string; // e.g., "x1"
  nameAr: string;
  nameEn: string;
  coefficient: number;
  coeffBlank?: boolean;
  type: VariableType;
  costPerUnit?: number;
  unitAr?: string;
  unitEn?: string;
}

export interface Constraint {
  id: string;
  nameAr: string;
  nameEn: string;
  placeholderAr?: string;
  placeholderEn?: string;
  coefficients: number[]; // aligned with model.variables
  coeffsBlank?: boolean[];
  operator: ConstraintOperator;
  rhs: number;
  rhsBlank?: boolean;
}

export type BusinessType = 'grocery' | 'factory' | 'restaurant';

export type DecisionPillarId =
  | 'inventory'
  | 'production'
  | 'logistics'
  | 'scheduling';

export interface DeliveryConfig {
  enabled: boolean;
  costPerUnit: number;
  costBlank?: boolean;
  maxDailyCapacity: number;
  capBlank?: boolean;
  maxDeliveryBudget?: number | null;
}

export interface ORModel {
  id: string;
  pillar?: DecisionPillarId;
  pillars?: DecisionPillarId[];
  businessType?: BusinessType;
  businessName?: string;
  delivery?: DeliveryConfig;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  objectiveType: ObjectiveType;
  objectiveNameAr: string;
  objectiveNameEn: string;
  objectiveUnitAr: string;
  objectiveUnitEn: string;
  variables: DecisionVariable[];
  constraints: Constraint[];
}

export interface DecisionHistoryEntry {
  id: string;
  businessName: string;
  titleAr: string;
  titleEn: string;
  timestampIso: string;
  objectiveType: ObjectiveType;
  status: SolutionStatus;
  optimalValue: number | null;
  objectiveUnitAr: string;
  objectiveUnitEn: string;
  model: ORModel;
}

export interface SerializedFraction {
  n: string;
  d: string;
  decimal: number;
  exactStr: string;
  smartStr: string;
}

export interface SerializedBigM {
  num: SerializedFraction;
  m: SerializedFraction;
  displayStr: string;
}

export interface SimplexTableauStep {
  iteration: number;
  titleAr: string;
  titleEn: string;
  colHeaders: string[];
  basicVars: string[];
  rows: SerializedFraction[][];
  rhs: SerializedFraction[];
  zRow: SerializedBigM[];
  zRhs: SerializedBigM;
  enteringColIndex: number | null;
  leavingRowIndex: number | null;
  pivotElement: SerializedFraction | null;
  ratios: (SerializedFraction | null)[];
  noteAr: string;
  noteEn: string;
}

export interface StandardFormRow {
  constraintNameAr: string;
  constraintNameEn: string;
  expression: string;
  rhs: string;
  addedVars: string[];
}

export interface DualVariableInfo {
  symbol: string;
  primalConstraintIndex: number;
  primalConstraintNameAr: string;
  primalConstraintNameEn: string;
  primalOperator: ConstraintOperator;
  signRule: '>= 0' | '<= 0' | 'URS';
  isNormal: boolean;
  objectiveCoeff: SerializedFraction;
  shadowPrice: SerializedFraction | null;
  slackOrSurplus: SerializedFraction | null;
  isBinding: boolean;
}

export interface DualConstraintInfo {
  symbol: string;
  primalVarNameAr: string;
  primalVarNameEn: string;
  terms: { varSymbol: string; coeff: SerializedFraction }[];
  operator: ConstraintOperator;
  rhs: SerializedFraction;
}

export interface DualModel {
  objectiveType: ObjectiveType;
  dualVariables: DualVariableInfo[];
  dualConstraints: DualConstraintInfo[];
  dualObjectiveValue: SerializedFraction | null;
}

export interface Point2D {
  x1: number;
  x2: number;
  z: number;
  label: string;
  isOptimal: boolean;
  isIntegerPoint?: boolean;
}

export interface GraphicalLine2D {
  id: string;
  nameAr: string;
  nameEn: string;
  a1: number;
  a2: number;
  operator: ConstraintOperator;
  rhs: number;
  p1: { x: number; y: number };
  p2: { x: number; y: number };
}

export interface Graphical2DResult {
  x1LabelAr: string;
  x1LabelEn: string;
  x2LabelAr: string;
  x2LabelEn: string;
  maxX: number;
  maxY: number;
  lines: GraphicalLine2D[];
  feasiblePolygon: { x1: number; x2: number }[];
  cornerPoints: Point2D[];
  integerPoints: Point2D[];
  isUnboundedRegion: boolean;
}

export type BnBNodeStatus =
  | 'root'
  | 'branched'
  | 'optimal_integer'
  | 'integer_candidate'
  | 'pruned_bound'
  | 'pruned_infeasible'
  | 'unbounded';

export interface BnBNode {
  id: string;
  nodeNumber: number;
  parentId: string | null;
  depth: number;
  branchCondition: string | null;
  status: BnBNodeStatus;
  lpStatus: SolutionStatus;
  zValue: SerializedFraction | null;
  variables: SerializedFraction[];
  fractionalVarIndex: number | null;
  isIncumbentWinner: boolean;
}

export interface OROptimizationResult {
  status: SolutionStatus;
  isIntegerModel: boolean;
  objectiveValue: SerializedFraction | null;
  variableValues: SerializedFraction[];
  lpRelaxationObjectiveValue: SerializedFraction | null;
  lpRelaxationValues: SerializedFraction[];
  tableauSteps: SimplexTableauStep[];
  standardForm: {
    objectiveExpression: string;
    rows: StandardFormRow[];
    slackVars: string[];
    surplusVars: string[];
    artificialVars: string[];
  };
  dualModel: DualModel;
  graphical2D: Graphical2DResult | null;
  bnbTree: BnBNode[];
  alternateSolution: SerializedFraction[] | null;
}

export interface WhatIfResult {
  addedConstraint: Constraint;
  beforeStatus: SolutionStatus;
  beforeZ: SerializedFraction | null;
  beforeVars: SerializedFraction[];
  afterResult: OROptimizationResult;
  dualSimplexSteps: {
    step: number;
    descriptionAr: string;
    descriptionEn: string;
    leavingRowVar: string;
    enteringColVar: string | null;
    zValue: SerializedFraction | null;
  }[];
  deltaZ: number | null;
}
