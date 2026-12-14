import test from 'node:test';
import assert from 'node:assert/strict';
import { Fraction } from './fraction';
import { PRESET_MODELS } from './presets';
import { runWhatIfDualSimplex, solveORModel } from './orSolver';
import { ORModel } from '../types/or';

test('Fraction exact arithmetic and formatting', () => {
  const a = Fraction.fromNumber(34.75);
  assert.equal(a.toExactString(), '139/4');
  const b = Fraction.fromNumber(5.25);
  assert.equal(b.toExactString(), '21/4');
  assert.equal(a.add(b).toExactString(), '40');
  const c = new Fraction(5, 4);
  assert.equal(c.toSmartString(), '5/4');
  assert.equal(new Fraction(1, 3).toExactString(), '1/3');
});

test('Preset 1: Delta Food Distribution solves accurately with Strong Duality', () => {
  const model = PRESET_MODELS[0];
  const res = solveORModel(model);

  assert.equal(res.status, 'unique_optimal');
  assert.ok(res.objectiveValue !== null);
  assert.ok(Math.abs(res.objectiveValue.decimal - 7628.28146) < 0.01);

  // x1 = 200, x2 ~ 305.683, x3 ~ 294.317
  assert.ok(Math.abs(res.variableValues[0].decimal - 200) < 1e-6);
  assert.ok(Math.abs(res.variableValues[1].decimal - 305.68335) < 0.01);
  assert.ok(Math.abs(res.variableValues[2].decimal - 294.31664) < 0.01);

  // Strong Duality: Dual Objective == Primal Objective
  assert.ok(res.dualModel.dualObjectiveValue !== null);
  assert.ok(
    Math.abs(
      res.dualModel.dualObjectiveValue.decimal - res.objectiveValue.decimal
    ) < 1e-5
  );

  // Shadow price on Budget (c1) > 0, Warehouse (c2) > 0, Min Rice (c3) < 0
  const spBudget = res.dualModel.dualVariables[0].shadowPrice!;
  const spWarehouse = res.dualModel.dualVariables[1].shadowPrice!;
  const spMinRice = res.dualModel.dualVariables[2].shadowPrice!;
  assert.ok(spBudget.decimal > 0);
  assert.ok(spWarehouse.decimal > 0);
  assert.ok(spMinRice.decimal < 0);
  assert.equal(res.dualModel.dualVariables[2].isNormal, false);
});

test('Preset 2: Egypt Domestic Shipping Minimization solves accurately with Strong Duality', () => {
  const model = PRESET_MODELS[1];
  const res = solveORModel(model);

  assert.equal(res.status, 'unique_optimal');
  assert.ok(res.objectiveValue !== null);
  assert.equal(res.objectiveValue.decimal, 14700);
  assert.equal(res.variableValues[0].decimal, 180);
  assert.equal(res.variableValues[1].decimal, 80);
  assert.equal(res.variableValues[2].decimal, 40);

  // Strong Duality
  assert.ok(res.dualModel.dualObjectiveValue !== null);
  assert.ok(
    Math.abs(
      res.dualModel.dualObjectiveValue.decimal - res.objectiveValue.decimal
    ) < 1e-5
  );
  // Check Normal & Non-Normal Dual sign rules for Minimization
  assert.equal(res.dualModel.dualVariables[0].signRule, '>= 0'); // >= is normal in Min
  assert.equal(res.dualModel.dualVariables[0].isNormal, true);
  assert.equal(res.dualModel.dualVariables[4].signRule, '<= 0'); // <= is non-normal in Min
  assert.equal(res.dualModel.dualVariables[4].isNormal, false);
});

test('Preset 3: Lecture Branch & Bound Integer LP gives exact x1=5, x2=0, Z=40', () => {
  const model = PRESET_MODELS[2];
  const res = solveORModel(model);

  assert.equal(res.isIntegerModel, true);
  assert.equal(res.status, 'unique_optimal');
  assert.equal(res.objectiveValue?.exactStr, '40');
  assert.equal(res.variableValues[0].exactStr, '5');
  assert.equal(res.variableValues[1].exactStr, '0');

  // LP relaxation must be x1=15/4 (3.75), x2=9/4 (2.25), Z=165/4 (41.25)
  assert.equal(res.lpRelaxationObjectiveValue?.exactStr, '165/4');
  assert.equal(res.lpRelaxationValues[0].exactStr, '15/4');
  assert.equal(res.lpRelaxationValues[1].exactStr, '9/4');

  // Graphical 2D must exist with feasible polygon and optimal point (5, 0)
  assert.ok(res.graphical2D !== null);
  assert.ok(res.graphical2D.feasiblePolygon.length >= 4);
  const optIntPt = res.graphical2D.integerPoints.find((p) => p.isOptimal);
  assert.ok(optIntPt !== undefined);
  assert.equal(optIntPt.x1, 5);
  assert.equal(optIntPt.x2, 0);
  assert.equal(optIntPt.z, 40);

  // Branch & Bound tree must have multiple nodes and an incumbent winner
  assert.ok(res.bnbTree.length >= 5);
  const winner = res.bnbTree.find((n) => n.isIncumbentWinner);
  assert.ok(winner !== undefined);
  assert.equal(winner.zValue?.exactStr, '40');
});

test('Edge cases: Multiple Optimal, Infeasible, Unbounded, and What-If Dual Simplex', () => {
  const multiModel: ORModel = {
    id: 'multi',
    nameAr: 'حلول متعددة',
    nameEn: 'Multiple Optimal',
    descriptionAr: '',
    descriptionEn: '',
    objectiveType: 'maximize',
    objectiveNameAr: 'Z',
    objectiveNameEn: 'Z',
    objectiveUnitAr: '',
    objectiveUnitEn: '',
    variables: [
      { id: '1', symbol: 'x1', nameAr: 'x1', nameEn: 'x1', coefficient: 2, type: 'continuous' },
      { id: '2', symbol: 'x2', nameAr: 'x2', nameEn: 'x2', coefficient: 4, type: 'continuous' },
    ],
    constraints: [
      { id: 'c1', nameAr: 'c1', nameEn: 'c1', coefficients: [1, 2], operator: '<=', rhs: 10 },
      { id: 'c2', nameAr: 'c2', nameEn: 'c2', coefficients: [1, 0], operator: '<=', rhs: 4 },
    ],
  };
  const multiRes = solveORModel(multiModel);
  assert.equal(multiRes.status, 'multiple_optimal');
  assert.equal(multiRes.objectiveValue?.decimal, 20);
  assert.ok(multiRes.alternateSolution !== null);

  const infeasModel: ORModel = {
    ...multiModel,
    constraints: [
      { id: 'c1', nameAr: 'c1', nameEn: 'c1', coefficients: [1, 1], operator: '<=', rhs: 2 },
      { id: 'c2', nameAr: 'c2', nameEn: 'c2', coefficients: [1, 1], operator: '>=', rhs: 5 },
    ],
  };
  assert.equal(solveORModel(infeasModel).status, 'infeasible');

  const unbModel: ORModel = {
    ...multiModel,
    constraints: [
      { id: 'c1', nameAr: 'c1', nameEn: 'c1', coefficients: [1, -1], operator: '<=', rhs: 2 },
    ],
  };
  assert.equal(solveORModel(unbModel).status, 'unbounded');

  // What-If Dual Simplex on Preset 3: inject x1 <= 4 => optimal becomes x1=3, x2=3, Z=39? Wait: (4, 1) gives 37, (3, 3) gives 39!
  const p3 = PRESET_MODELS[2];
  const before3 = solveORModel(p3);
  const whatIf = runWhatIfDualSimplex(p3, before3, {
    id: 'em',
    nameAr: 'سقف طارئ x1 <= 4',
    nameEn: 'Emergency x1 <= 4',
    coefficients: [1, 0],
    operator: '<=',
    rhs: 4,
  });
  assert.equal(whatIf.afterResult.objectiveValue?.decimal, 39);
  assert.equal(whatIf.afterResult.variableValues[0].decimal, 3);
  assert.equal(whatIf.afterResult.variableValues[1].decimal, 3);
  assert.equal(whatIf.deltaZ, -1);

  // What-If Dual Simplex on LP (Preset 1): inject x2 <= 250 => Dual Simplex pivots cleanly
  const p1 = PRESET_MODELS[0];
  const before1 = solveORModel(p1);
  const whatIfLP = runWhatIfDualSimplex(p1, before1, {
    id: 'em-lp',
    nameAr: 'سقف طارئ للسكر <= 250',
    nameEn: 'Emergency Sugar <= 250',
    coefficients: [0, 1, 0],
    operator: '<=',
    rhs: 250,
  });
  assert.equal(whatIfLP.afterResult.status, 'unique_optimal');
  assert.ok(whatIfLP.afterResult.variableValues[1].decimal <= 250 + 1e-6);
  assert.ok(whatIfLP.deltaZ !== null && whatIfLP.deltaZ < 0);
});

import {
  offlineBuildModelFromText,
  offlineInterpretSolution,
  offlineParseConstraintFromText,
} from './offlineCopilot';
import { PLAIN_EXAMPLES } from './i18n';

test('Offline Arabic NL-to-OR parser and interpreter work deterministically', () => {
  const m = offlineBuildModelFromText(
    'معايا 20 ألف جنيه ومخزني يشيل 100 كرتونة، منتج أ تكلفته 150 وربحه 40، ومنتج ب تكلفته 250 وربحه 70'
  );
  assert.equal(m.objectiveType, 'maximize');
  assert.equal(m.variables.length, 2);
  assert.equal(m.variables[0].coefficient, 40);
  assert.equal(m.variables[1].coefficient, 70);
  assert.equal(m.constraints[0].rhs, 20000);
  assert.equal(m.constraints[1].rhs, 100);

  const solved = solveORModel(m);
  assert.equal(solved.status, 'unique_optimal');
  const explanation = offlineInterpretSolution(m, solved, 'ar');
  assert.ok(explanation.includes('الملخص التنفيذي'));

  // Natural Egyptian Arabic pharmacy prompt extracts domain items, units, budget, shelf capacity & pure AR
  const pharmaPrompt =
    'عندي صيدلية ومعايا ميزانية ٣٠ ألف جنيه، عايز أوزعهم بين علب مسكنات ربحها ٢٠ جنيه وتكلفتها ٨٠ جنيه، وعلب فيتامينات ربحها ٤٥ جنيه وتكلفتها ١٥٠ جنيه، وسعة الأرفف ٢٥٠ علبة';
  const pharmaModel = offlineBuildModelFromText(pharmaPrompt, {
    businessName: 'صيدلية',
    pillar: 'inventory',
  });
  assert.equal(pharmaModel.objectiveType, 'maximize');
  assert.equal(pharmaModel.variables.length, 2);
  assert.equal(pharmaModel.variables[0].nameAr, 'مسكنات');
  assert.equal(pharmaModel.variables[1].nameAr, 'فيتامينات');
  assert.equal(pharmaModel.variables[0].unitAr, 'علبة');
  assert.equal(pharmaModel.variables[0].coefficient, 20);
  assert.equal(pharmaModel.variables[1].coefficient, 45);
  assert.equal(pharmaModel.constraints[0].rhs, 30000);
  assert.equal(pharmaModel.constraints[1].rhs, 250);
  assert.equal(/[A-Za-z]/.test(pharmaModel.variables.map((v) => v.nameAr).join(' ')), false);
  const solvedPharma = solveORModel(pharmaModel);
  assert.ok(solvedPharma.status === 'unique_optimal' || solvedPharma.status === 'multiple_optimal');
});

test('Plain-language quick examples (AR & EN) build valid solvable OR models', () => {
  for (const ex of [...PLAIN_EXAMPLES.ar, ...PLAIN_EXAMPLES.en]) {
    const built = offlineBuildModelFromText(ex.prompt);
    assert.ok(built.variables.length >= 2, `Expected >=2 vars for ${ex.id}`);
    assert.ok(built.constraints.length >= 1, `Expected >=1 constraint for ${ex.id}`);
    const solved = solveORModel(built);
    assert.ok(
      solved.status === 'unique_optimal' || solved.status === 'multiple_optimal',
      `Expected optimal solution for ${ex.id}, got ${solved.status}`
    );
  }
});

test('offlineParseConstraintFromText converts Arabic & English plain sentences into exact constraints', () => {
  const vars = PRESET_MODELS[0].variables; // [Wholesale Rice, Wholesale Sugar, Sunflower Oil]

  // 1. Total warehouse capacity in Arabic
  const cTotal = offlineParseConstraintFromText(
    'المخزن لا يستوعب أكثر من 150 وحدة إجمالاً',
    vars,
    'ar'
  );
  assert.equal(cTotal.operator, '<=');
  assert.equal(cTotal.rhs, 150);
  assert.deepEqual(cTotal.coefficients, [1, 1, 1]);

  // 2. Minimum quota on first item using Arabic ordinal
  const cFirstMin = offlineParseConstraintFromText(
    'يجب توفير ٣٠ وحدة من الصنف الأول على الأقل',
    vars,
    'ar'
  );
  assert.equal(cFirstMin.operator, '>=');
  assert.equal(cFirstMin.rhs, 30);
  assert.deepEqual(cFirstMin.coefficients, [1, 0, 0]);

  // 3. Named Arabic item constraint (Sugar)
  const cSugarMax = offlineParseConstraintFromText(
    'الحد الأقصى للسكر ٢٥٠ كجم',
    vars,
    'ar'
  );
  assert.equal(cSugarMax.operator, '<=');
  assert.equal(cSugarMax.rhs, 250);
  assert.deepEqual(cSugarMax.coefficients, [0, 1, 0]);

  // 4. Exact English constraint on specific item
  const cOilExact = offlineParseConstraintFromText(
    'Sunflower Oil must equal exactly 120 units',
    vars,
    'en'
  );
  assert.equal(cOilExact.operator, '=');
  assert.equal(cOilExact.rhs, 120);
  assert.deepEqual(cOilExact.coefficients, [0, 0, 1]);

  // 5. Weighted English constraint across two items
  const vars2 = PRESET_MODELS[2].variables; // [Product 1, Product 2]
  const cWeighted = offlineParseConstraintFromText(
    'Product 1 takes 2 hours and Product 2 takes 3 hours, total at most 120',
    vars2,
    'en'
  );
  assert.equal(cWeighted.operator, '<=');
  assert.equal(cWeighted.rhs, 120);
  assert.deepEqual(cWeighted.coefficients, [2, 3]);
});

import {
  buildExecutiveReportData,
  buildExecutiveTextReport,
} from './exportReport';
import { offlineChatTurn } from './offlineCopilot';
import {
  buildEffectiveSolverModel,
  calculateDeliverySummary,
  createStarterModelForBusiness,
  createStarterModelForBusinessName,
  createStarterModelForTemplate,
  INDUSTRY_TEMPLATES,
  resolveBusinessDisplayName,
} from './businessProfiles';
import { computeDecisionInsights } from './decisionInsights';
import { parseItemsFromSpreadsheetText } from './csvImport';

test('Executive report builder produces clean single-language business summaries for Max, Min, Infeasible, Delivery, and Custom Business Name', () => {
  const fixedDate = new Date('2026-12-01T10:00:00Z');

  // 1. Restaurant starter model (Maximize + Delivery ON) in pure Arabic (no Latin letters)
  const restModel = createStarterModelForBusiness('restaurant');
  const effRest = buildEffectiveSolverModel(restModel);
  const rRest = solveORModel(effRest);

  const dataAr = buildExecutiveReportData({
    model: restModel,
    result: rRest,
    lang: 'ar',
    generatedAt: fixedDate,
  });
  const textAr = buildExecutiveTextReport(dataAr, 'ar');

  assert.equal(dataAr.reportHeading, 'تقرير خطة القرار - ميزان');
  assert.equal(dataAr.isFeasible, true);
  assert.equal(dataAr.delivery.enabled, true);
  assert.ok(dataAr.topSummaryHeadline.startsWith('تم تحقيق أعلى مكسب لـ'));
  assert.ok(dataAr.topSummaryHeadline.endsWith('جنيه'));
  assert.ok(dataAr.topSummaryMixLine.startsWith('الخطة المقترحة:'));
  assert.ok(textAr.startsWith(dataAr.topSummaryHeadline));
  assert.ok(textAr.includes(dataAr.topSummaryMixLine));
  assert.ok(textAr.includes('١. الملخص التنفيذي'));
  assert.ok(textAr.includes('إجمالي تكلفة التوصيل المتوقعة'));
  assert.ok(textAr.includes('٢. التخصيص الأمثل للكميات'));
  assert.ok(textAr.includes('٣. ملخص استخدام الموارد والالتزامات'));
  assert.ok(textAr.includes('٤. كفاءة القرار وعنق الزجاجة'));
  assert.equal(/[A-Za-z]/.test(textAr), false, `Found Latin letters in AR report:\n${textAr}`);
  assert.equal(/<=|>=|\bx1\b|\bZ\*/.test(textAr), false);

  // 2. Custom Business Name ("مطبعة النور" / "Print Shop") personalizes headers in AR & EN
  const customPrintAr = createStarterModelForBusinessName('مطبعة النور');
  const rPrint = solveORModel(buildEffectiveSolverModel(customPrintAr));
  const dataPrintAr = buildExecutiveReportData({
    model: customPrintAr,
    result: rPrint,
    lang: 'ar',
    generatedAt: fixedDate,
  });
  const textPrintAr = buildExecutiveTextReport(dataPrintAr, 'ar');
  assert.equal(dataPrintAr.businessName, 'مطبعة النور');
  assert.equal(dataPrintAr.reportHeading, 'تقرير خطة القرار (مطبعة النور) - ميزان');
  assert.ok(dataPrintAr.topSummaryHeadline.includes('تم تحقيق أعلى مكسب لـ مطبعة النور'));
  assert.ok(textPrintAr.includes('النشاط التجاري: مطبعة النور'));
  assert.equal(/[A-Za-z]/.test(textPrintAr), false);

  const customPharmacy = createStarterModelForBusinessName('صيدلية');
  const rPharm = solveORModel(buildEffectiveSolverModel(customPharmacy));
  const dataPharmEn = buildExecutiveReportData({
    model: customPharmacy,
    result: rPharm,
    lang: 'en',
    generatedAt: fixedDate,
  });
  const textPharmEn = buildExecutiveTextReport(dataPharmEn, 'en');
  assert.equal(dataPharmEn.businessName, 'Pharmacy');
  assert.equal(dataPharmEn.reportHeading, 'Decision Plan Report (Pharmacy) - Mizan');
  assert.ok(dataPharmEn.topSummaryHeadline.startsWith('Maximized Pharmacy at a total value of '));
  assert.ok(dataPharmEn.topSummaryHeadline.endsWith('EGP'));
  assert.ok(dataPharmEn.topSummaryMixLine.startsWith('Recommended mix: '));
  assert.ok(textPharmEn.startsWith(dataPharmEn.topSummaryHeadline));
  assert.ok(textPharmEn.includes('Business: Pharmacy'));
  assert.equal(/[\u0600-\u06FF]/.test(textPharmEn), false);

  // 3. Preset 2 (Minimize) in pure English & Arabic (no mixed characters)
  const p2 = PRESET_MODELS[1];
  const r2 = solveORModel(p2);
  const dataMinAr = buildExecutiveReportData({
    model: p2,
    result: r2,
    lang: 'ar',
    generatedAt: fixedDate,
  });
  assert.ok(dataMinAr.topSummaryHeadline.startsWith('تم الوصول لأقل تكلفة لـ'));
  assert.ok(dataMinAr.topSummaryMixLine.startsWith('الخطة المقترحة:'));
  assert.equal(/[A-Za-z]/.test(dataMinAr.topSummaryHeadline + dataMinAr.topSummaryMixLine), false);

  const dataEn = buildExecutiveReportData({
    model: p2,
    result: r2,
    lang: 'en',
    generatedAt: fixedDate,
  });
  const textEn = buildExecutiveTextReport(dataEn, 'en');

  assert.equal(dataEn.reportHeading, 'Decision Plan Report - Mizan');
  assert.equal(dataEn.objectiveTitle, 'Lowest Total Cost');
  assert.ok(dataEn.topSummaryHeadline.includes('Minimized '));
  assert.ok(dataEn.topSummaryHeadline.includes(' to a total cost of '));
  assert.ok(dataEn.topSummaryMixLine.startsWith('Recommended mix: '));
  assert.ok(textEn.startsWith(dataEn.topSummaryHeadline));
  assert.ok(textEn.includes('1. Executive Summary'));
  assert.ok(textEn.includes('2. Recommended Allocations'));
  assert.ok(textEn.includes('3. Resource & Commitment Usage'));
  assert.ok(textEn.includes('4. Decision Efficiency & Bottleneck'));
  assert.equal(/[\u0600-\u06FF]/.test(textEn), false, `Found Arabic chars in EN report:\n${textEn}`);

  // 4. Restaurant Delivery in pure English
  const dataRestEn = buildExecutiveReportData({
    model: restModel,
    result: rRest,
    lang: 'en',
    generatedAt: fixedDate,
  });
  const textRestEn = buildExecutiveTextReport(dataRestEn, 'en');
  assert.equal(dataRestEn.delivery.enabled, true);
  assert.ok(textRestEn.includes('Total Expected Delivery Cost'));
  assert.equal(/[\u0600-\u06FF]/.test(textRestEn), false, `Found Arabic chars in EN report:\n${textRestEn}`);

  // 5. Infeasible model handles unavailable quantities cleanly
  const infeasModel: ORModel = {
    ...PRESET_MODELS[2],
    constraints: [
      { id: 'c1', nameAr: 'حد أقصى', nameEn: 'Max limit', coefficients: [1, 1], operator: '<=', rhs: 2 },
      { id: 'c2', nameAr: 'حد أدنى', nameEn: 'Min quota', coefficients: [1, 1], operator: '>=', rhs: 5 },
    ],
  };
  const infeasRes = solveORModel(infeasModel);
  const infeasData = buildExecutiveReportData({
    model: infeasModel,
    result: infeasRes,
    lang: 'ar',
    generatedAt: fixedDate,
  });
  assert.equal(infeasData.isFeasible, false);
  assert.equal(infeasData.allocations[0].quantityFormatted, '—');
  assert.ok(infeasData.resources[0].utilizationNote.includes('تعارض'));
});

import {
  DECISION_PILLARS,
  isModelCleanEmptyPlaceholder,
  offlineGenerateDomainModel,
} from './domainGenerator';

test('Business starter profiles & custom business name inference & Delivery math solve accurately', () => {
  const customShip = createStarterModelForBusinessName('شركة شحن سريعة', 'logistics');
  assert.equal(customShip.businessName, 'شركة شحن سريعة');
  assert.equal(customShip.businessType, 'restaurant');
  assert.equal(customShip.delivery?.enabled, true);

  const customWood = createStarterModelForBusinessName('ورشة أخشاب');
  assert.equal(customWood.businessType, 'factory');
  assert.equal(resolveBusinessDisplayName('ورشة أخشاب', 'factory', 'en'), 'Wood Workshop');

  const customPharmacy = createStarterModelForBusinessName('صيدلية الأمل', 'inventory');
  assert.equal(customPharmacy.businessType, 'grocery');
  assert.equal(customPharmacy.variables.every((v) => v.type === 'integer'), true);
  assert.equal(customPharmacy.variables[0].unitAr, 'علبة');
  assert.equal(
    customPharmacy.variables.some((v) => /أرز|مكرونة|زيوت|سمن/.test(v.nameAr)),
    false
  );

  const restaurant = createStarterModelForBusiness('restaurant');
  assert.equal(restaurant.businessType, 'restaurant');
  assert.equal(restaurant.delivery?.enabled, true);

  // Verify delivery deduction & capacity constraint enforcement
  const effRest = buildEffectiveSolverModel(restaurant);
  assert.equal(effRest.constraints.length, 5);
  assert.equal(
    effRest.variables[0].coefficient,
    restaurant.variables[0].coefficient - restaurant.delivery!.costPerUnit
  );

  const solvedRest = solveORModel(effRest);
  assert.ok(
    solvedRest.status === 'unique_optimal' || solvedRest.status === 'multiple_optimal'
  );
  const summary = calculateDeliverySummary(restaurant, solvedRest);
  assert.equal(summary.enabled, true);
  assert.ok(summary.totalUnits <= restaurant.delivery!.maxDailyCapacity + 1e-6);
  assert.equal(
    summary.totalDeliveryCost,
    summary.totalUnits * restaurant.delivery!.costPerUnit
  );
});

test('Domain Generator covers Pharmacy and other businesses across all 4 Operational Pillars without grocery leakage', () => {
  const domains = ['صيدلية', 'مطبعة', 'مصنع ملابس'];
  for (const biz of domains) {
    for (const pillarMeta of DECISION_PILLARS) {
      const { model, isEmptyCustom } = offlineGenerateDomainModel(biz, pillarMeta.id);
      assert.equal(isEmptyCustom, false, `Expected matched domain for ${biz}`);
      assert.equal(model.pillar, pillarMeta.id);
      assert.equal(model.businessName, biz);

      const allTextAr = [
        model.nameAr,
        model.descriptionAr,
        ...model.variables.map((v) => `${v.nameAr} ${v.unitAr ?? ''}`),
        ...model.constraints.map((c) => c.nameAr),
      ].join(' ');
      assert.equal(
        /أرز|مكرونة|زيوت|سمن/.test(allTextAr),
        false,
        `Unexpected grocery leak for ${biz}/${pillarMeta.id}: ${allTextAr}`
      );
      assert.equal(/[A-Za-z]/.test(allTextAr), false, `Unexpected Latin letters in AR fields: ${allTextAr}`);

      const eff = buildEffectiveSolverModel(model);
      const solved = solveORModel(eff);
      assert.ok(
        solved.status === 'unique_optimal' || solved.status === 'multiple_optimal',
        `Expected optimal solution for ${biz}/${pillarMeta.id}, got ${solved.status}`
      );

      const insightsAr = computeDecisionInsights({
        effectiveModel: eff,
        result: solved,
        solveTimeMs: 4,
        lang: 'ar',
      });
      assert.equal(
        /[A-Za-z]/.test(
          insightsAr.roiHeadline +
            insightsAr.roiSubtext +
            insightsAr.bottleneckHeadline +
            insightsAr.bottleneckDetail +
            insightsAr.timingLabel
        ),
        false
      );

      const insightsEn = computeDecisionInsights({
        effectiveModel: eff,
        result: solved,
        solveTimeMs: 4,
        lang: 'en',
      });
      assert.equal(
        /[\u0600-\u06FF]/.test(
          insightsEn.roiHeadline +
            insightsEn.roiSubtext +
            insightsEn.bottleneckHeadline +
            insightsEn.bottleneckDetail +
            insightsEn.timingLabel
        ),
        false
      );
    }
  }

  // Unrecognized custom business returns clean empty rows ready for manual input
  for (const pillarId of ['inventory', 'scheduling'] as const) {
    const { model, isEmptyCustom } = offlineGenerateDomainModel(
      'مغسلة سيارات الأفق',
      pillarId
    );
    assert.equal(isEmptyCustom, true);
    assert.equal(isModelCleanEmptyPlaceholder(model, 'ar'), true);
    assert.equal(model.variables.every((v) => v.nameAr === '' && v.nameEn === '' && v.coefficient === 0), true);
    assert.equal(
      model.constraints.some((c) => /أرز|مكرونة|زيوت|سمن/.test(c.nameAr)),
      false
    );
  }
});

test('offlineChatTurn builds new scenarios and handles multi-turn conversational & delivery tweaks', () => {
  const initial = PRESET_MODELS[0];

  // 1. Conversational new problem description
  const turn1 = offlineChatTurn(
    'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠ كرتونة، منتج أ تكلفته ١٥٠ وربحه ٤٠، ومنتج ب تكلفته ٢٥٠ وربحه ٧٠',
    initial,
    'ar'
  );
  assert.equal(turn1.shouldUpdateModel, true);
  assert.ok(turn1.updatedModel !== null);
  assert.equal(turn1.updatedModel.constraints[0].rhs, 20000);
  assert.equal(/[A-Za-z]/.test(turn1.reply), false);

  // 2. Follow-up tweak: "What if budget becomes 60k instead of 50k?"
  const turn2 = offlineChatTurn(
    'طيب لو الميزانية بقت 60 ألف بدل 50 ألف؟',
    initial,
    'ar'
  );
  assert.equal(turn2.shouldUpdateModel, true);
  assert.ok(turn2.updatedModel !== null);
  assert.equal(turn2.updatedModel.constraints[0].rhs, 60000);
  assert.equal(/[A-Za-z]/.test(turn2.reply), false);

  // 3. Follow-up tweak on item profit in English
  const turn3 = offlineChatTurn(
    'What if Wholesale Rice profit becomes 10 instead of 5.25?',
    initial,
    'en'
  );
  assert.equal(turn3.shouldUpdateModel, true);
  assert.ok(turn3.updatedModel !== null);
  assert.equal(turn3.updatedModel.variables[0].coefficient, 10);
  assert.equal(/[\u0600-\u06FF]/.test(turn3.reply), false);

  // 4. Question without changing numbers keeps model intact
  const turn4 = offlineChatTurn('ما هي خطة القرار المثلى للبيانات الحالية؟', initial, 'ar');
  assert.equal(turn4.shouldUpdateModel, false);
  assert.equal(turn4.updatedModel, null);

  // 5. Delivery tweak in Restaurant mode
  const rest = createStarterModelForBusiness('restaurant');
  const turn5 = offlineChatTurn(
    'لو تكلفة التوصيل بقت 50 جنيه وطاقة التوصيل 100 طلب',
    rest,
    'ar'
  );
  assert.equal(turn5.shouldUpdateModel, true);
  assert.equal(turn5.updatedModel?.delivery?.enabled, true);
  assert.equal(turn5.updatedModel?.delivery?.costPerUnit, 50);
  assert.equal(turn5.updatedModel?.delivery?.maxDailyCapacity, 100);
  assert.ok(turn5.reply.includes('إجمالي مصاريف التوصيل'));
  assert.equal(/[A-Za-z]/.test(turn5.reply), false);

  // 6. Disable delivery via chat
  const turn6 = offlineChatTurn('بدون توصيل لو سمحت', rest, 'ar');
  assert.equal(turn6.shouldUpdateModel, true);
  assert.equal(turn6.updatedModel?.delivery?.enabled, false);
});

test('Decision Insights compute ROI gain, cost savings, execution timing, and 100% bottlenecks cleanly in AR & EN', () => {
  // 1. All 4 Quick Inspiration Templates solve with positive ROI gain & detected bottleneck
  for (const tpl of INDUSTRY_TEMPLATES) {
    const { model } = createStarterModelForTemplate(tpl.id);
    const eff = buildEffectiveSolverModel(model);
    const solved = solveORModel(eff);
    assert.ok(
      solved.status === 'unique_optimal' || solved.status === 'multiple_optimal',
      `Template ${tpl.id} failed to solve: ${solved.status}`
    );

    const insAr = computeDecisionInsights({
      effectiveModel: eff,
      result: solved,
      solveTimeMs: 12,
      lang: 'ar',
    });
    assert.equal(insAr.hasValidComparison, true, `Expected positive ROI gain for ${tpl.id}`);
    assert.ok(insAr.gainAmount !== null && insAr.gainAmount > 0);
    assert.equal(insAr.hasBottleneck, true, `Expected bottleneck for ${tpl.id}`);
    assert.equal(insAr.bottleneckPct, 100, `Expected 100% bottleneck for ${tpl.id}`);
    assert.ok(insAr.timingLabel.includes('مللي ثانية'));
    assert.equal(/[A-Za-z]/.test(insAr.roiHeadline + insAr.roiSubtext + insAr.bottleneckHeadline + insAr.bottleneckDetail + insAr.timingLabel), false);

    const insEn = computeDecisionInsights({
      effectiveModel: eff,
      result: solved,
      solveTimeMs: 12,
      lang: 'en',
    });
    assert.equal(insEn.hasValidComparison, true);
    assert.equal(insEn.hasBottleneck, true);
    assert.ok(insEn.timingLabel.includes('ms'));
    assert.equal(/[\u0600-\u06FF]/.test(insEn.roiHeadline + insEn.roiSubtext + insEn.bottleneckHeadline + insEn.bottleneckDetail + insEn.timingLabel), false);
  }

  // 2. Minimization model (Preset 2) computes cost savings
  const minModel = PRESET_MODELS[1];
  const minRes = solveORModel(minModel);
  const minInsAr = computeDecisionInsights({
    effectiveModel: minModel,
    result: minRes,
    solveTimeMs: 5,
    lang: 'ar',
  });
  assert.equal(minInsAr.isCostSaving, true);
  assert.equal(minInsAr.hasValidComparison, true);
  assert.ok(minInsAr.roiHeadline.includes('توفير'));
  assert.equal(/[A-Za-z]/.test(minInsAr.roiHeadline + minInsAr.roiSubtext + minInsAr.bottleneckHeadline + minInsAr.bottleneckDetail), false);
});

test('CSV & Excel spreadsheet parser supports commas, tabs, Arabic numerals, and quantity types', () => {
  const csvSample = [
    'اسم الصنف, الربح أو التكلفة, طبيعة الكمية',
    'كرتونة عصير, ٦٥, أعداد صحيحة',
    'خدمة تغليف, 40.5, يقبل الكسور',
    'توسعة خط جديد, 500, نعم أو لا',
  ].join('\n');

  const parsedCsv = parseItemsFromSpreadsheetText(csvSample, {
    defaultVarType: 'integer',
    unitAr: 'وحدة',
    unitEn: 'units',
  });
  assert.equal(parsedCsv.items.length, 3);
  assert.equal(parsedCsv.items[0].nameAr, 'كرتونة عصير');
  assert.equal(parsedCsv.items[0].coefficient, 65);
  assert.equal(parsedCsv.items[0].type, 'integer');
  assert.equal(parsedCsv.items[1].coefficient, 40.5);
  assert.equal(parsedCsv.items[1].type, 'continuous');
  assert.equal(parsedCsv.items[2].type, 'binary');

  // Excel tab-separated paste without header row
  const tsvSample = [
    'Item Alpha\t120\tInteger',
    'Item Beta\t245.5\tContinuous',
  ].join('\n');
  const parsedTsv = parseItemsFromSpreadsheetText(tsvSample, {
    defaultVarType: 'integer',
    unitAr: 'قطعة',
    unitEn: 'units',
    startSymbolIndex: 3,
  });
  assert.equal(parsedTsv.delimiter, '\t');
  assert.equal(parsedTsv.items.length, 2);
  assert.equal(parsedTsv.items[0].symbol, 'x3');
  assert.equal(parsedTsv.items[1].symbol, 'x4');
  assert.equal(parsedTsv.items[1].coefficient, 245.5);
  assert.equal(parsedTsv.items[1].type, 'continuous');
});
import {
  createEmptyCustomPillarModel,
} from './domainGenerator';
import {
  deleteDecisionHistoryEntry,
  formatHistoryResultSummary,
  upsertDecisionHistoryEntry,
} from './decisionHistory';

test('Empty onboarding setup model & Decision History persistence helpers work cleanly', () => {
  const emptyPharma = createEmptyCustomPillarModel('صيدلية', 'inventory');
  assert.equal(emptyPharma.businessName, 'صيدلية');
  assert.equal(emptyPharma.objectiveNameAr, '');
  assert.equal(emptyPharma.objectiveUnitAr, '');
  assert.equal(emptyPharma.variables.every((v) => v.coeffBlank === true && v.nameAr === '' && v.unitAr === ''), true);
  assert.equal(emptyPharma.constraints.every((c) => c.rhsBlank === true && c.nameAr === '' && c.coeffsBlank?.every(Boolean)), true);
  assert.equal(emptyPharma.delivery?.costBlank, true);
  assert.equal(emptyPharma.delivery?.capBlank, true);

  // Upsert two distinct sessions into Decision History
  const m1 = offlineBuildModelFromText(
    'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠ كرتونة، منتج أ تكلفته ١٥٠ وربحه ٤٠، ومنتج ب تكلفته ٢٥٠ وربحه ٧٠',
    { businessName: 'صيدلية', pillar: 'inventory' }
  );
  const r1 = solveORModel(buildEffectiveSolverModel(m1));
  const { entries: after1, savedEntry: e1 } = upsertDecisionHistoryEntry([], {
    model: m1,
    result: r1,
    timestampIso: '2026-12-01T10:00:00.000Z',
  });
  assert.equal(after1.length, 1);
  assert.equal(e1.businessName, 'صيدلية');
  assert.ok(formatHistoryResultSummary(e1, 'ar').includes('صافي المكسب'));
  assert.ok(formatHistoryResultSummary(e1, 'en').includes('Net Profit'));

  // Updating the active session reuses ID instead of duplicating
  const { entries: after1Update } = upsertDecisionHistoryEntry(after1, {
    activeId: e1.id,
    model: { ...m1, variables: m1.variables.map((v, i) => (i === 0 ? { ...v, coefficient: 50 } : v)) },
    result: r1,
    timestampIso: '2026-12-01T10:05:00.000Z',
  });
  assert.equal(after1Update.length, 1);

  // Starting a fresh session appends to the front
  const m2 = createStarterModelForBusinessName('مطبعة', 'production');
  const r2 = solveORModel(buildEffectiveSolverModel(m2));
  const { entries: after2, savedEntry: e2 } = upsertDecisionHistoryEntry(after1Update, {
    activeId: null,
    model: m2,
    result: r2,
    timestampIso: '2026-12-01T10:10:00.000Z',
  });
  assert.equal(after2.length, 2);
  assert.equal(after2[0].id, e2.id);
  assert.equal(after2[0].businessName, 'مطبعة');

  // Deleting an entry removes only that entry
  const afterDel = deleteDecisionHistoryEntry(after2, e1.id);
  assert.equal(afterDel.length, 1);
  assert.equal(afterDel[0].id, e2.id);
});

import {
  createEmptyCombinedPillarModel,
  formatPillarsBadge,
} from './domainGenerator';
import { cosineSimilarity, rankCandidatesByEmbedding } from './similarity';
import { extractResearchInteraction } from './researchParser';

test('Multi-pillar onboarding combines scopes cleanly while keeping initial fields blank', () => {
  const invLog = createEmptyCombinedPillarModel('صيدلية', ['inventory', 'logistics']);
  assert.equal(invLog.businessName, 'صيدلية');
  assert.deepEqual(invLog.pillars, ['inventory', 'logistics']);
  assert.equal(invLog.delivery?.enabled, true);
  assert.equal(invLog.delivery?.costBlank, true);
  assert.equal(invLog.delivery?.capBlank, true);
  assert.equal(invLog.variables.every((v) => v.coeffBlank === true && v.nameAr === ''), true);
  assert.equal(invLog.constraints.length, 2);
  assert.equal(invLog.constraints.every((c) => c.rhsBlank === true && c.nameAr === ''), true);
  assert.equal(formatPillarsBadge(invLog.pillars, invLog.pillar, 'ar'), 'المخزون + التوصيل');
  assert.equal(formatPillarsBadge(invLog.pillars, invLog.pillar, 'en'), 'Inventory + Delivery');

  const prodModel = createEmptyCombinedPillarModel('مصنع', ['production']);
  assert.equal(prodModel.delivery?.enabled, false);
  assert.equal(prodModel.variables.every((v) => v.type === 'integer'), true);
  assert.ok(prodModel.constraints[0].placeholderAr?.includes('ساعات التشغيل'));
  assert.ok(prodModel.constraints[1].placeholderAr?.includes('المواد الخام'));

  const allFour = createEmptyCombinedPillarModel('شركة متكاملة', [
    'inventory',
    'production',
    'logistics',
    'scheduling',
  ]);
  assert.equal(allFour.constraints.length, 4);
  assert.equal(allFour.delivery?.enabled, true);
  assert.equal(allFour.objectiveType, 'maximize');
});

test('Cosine similarity and semantic candidate ranking work accurately', () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(cosineSimilarity([], []), 0);

  const ranked = rankCandidatesByEmbedding(
    [1, 0.5, 0],
    [
      { id: 'c1', vector: [0, 1, 0] },
      { id: 'c2', vector: [1, 0.5, 0] },
      { id: 'c3', vector: [0.8, 0.2, 0] },
    ]
  );
  assert.equal(ranked[0].id, 'c2');
  assert.equal(ranked[0].similarityPct, 100);
  assert.equal(ranked[1].id, 'c3');
  assert.equal(ranked[2].id, 'c1');
});

test('Deep Research interaction extractor combines multi-step text, thoughts, search calls, and citations', () => {
  const parsed = extractResearchInteraction({
    id: 'int-123',
    status: 'completed',
    steps: [
      {
        id: 't1',
        type: 'thought',
        summary: [{ type: 'text', text: 'Checking Egypt pharmacy benchmarks' }],
      },
      {
        id: 's1',
        type: 'google_search_call',
        queries: ['pharmacy margin Egypt 2026'],
      },
      {
        id: 'r1',
        type: 'google_search_result',
        result: [{ uri: 'https://example.com/pharma-report', title: 'Pharma Market Report' }],
      },
      {
        id: 'm1',
        type: 'model_output',
        content: [{ type: 'text', text: 'Section 1: Overview.' }],
      },
      {
        id: 'm2',
        type: 'model_output',
        content: [{ type: 'text', text: 'Section 2: Cost benchmarks [Source](https://example.org/costs).' }],
      },
    ],
  });

  assert.equal(parsed.id, 'int-123');
  assert.equal(parsed.status, 'completed');
  assert.ok(parsed.reportText.includes('Section 1: Overview.'));
  assert.ok(parsed.reportText.includes('Section 2: Cost benchmarks'));
  assert.equal(parsed.progressSteps.length, 2);
  assert.equal(parsed.progressSteps[0].kind, 'thought');
  assert.equal(parsed.progressSteps[1].kind, 'search');
  assert.equal(parsed.citations.length, 2);
});

import {
  createCloudCaseStudyModel,
  getCloudCaseStudyCopy,
} from './cloudCaseStudy';

test('Cloud & AI Case Study solves to exact integer optimum (16, 2, 0, Z=1720) with 100% VRAM bottleneck and strict AR/EN isolation', () => {
  const cloudModel = createCloudCaseStudyModel();
  const res = solveORModel(cloudModel);

  assert.equal(res.isIntegerModel, true);
  assert.equal(res.status, 'unique_optimal');
  assert.equal(res.objectiveValue?.exactStr, '1720');
  assert.equal(res.variableValues[0].exactStr, '16');
  assert.equal(res.variableValues[1].exactStr, '2');
  assert.equal(res.variableValues[2].exactStr, '0');

  const insightsAr = computeDecisionInsights({
    effectiveModel: cloudModel,
    result: res,
    solveTimeMs: 5,
    lang: 'ar',
  });
  assert.equal(insightsAr.hasBottleneck, true);
  assert.equal(insightsAr.bottleneckPct, 100);
  assert.ok(insightsAr.bottleneckHeadline.includes('ذاكرة كروت الشاشة'));

  const arCopy = getCloudCaseStudyCopy('ar');
  const enCopy = getCloudCaseStudyCopy('en');

  const arProse = [
    cloudModel.nameAr,
    cloudModel.descriptionAr,
    cloudModel.objectiveNameAr,
    cloudModel.objectiveUnitAr,
    ...cloudModel.variables.map((v) => `${v.nameAr} ${v.unitAr ?? ''}`),
    ...cloudModel.constraints.map((c) => c.nameAr),
    arCopy.pageTitle,
    arCopy.card1Title,
    arCopy.card2Title,
    arCopy.card3Title,
    arCopy.scenarioBrief,
    arCopy.scenarioDilemma,
    arCopy.variablesIntro,
    arCopy.finalDecisionHeading,
    arCopy.totalReturnLabel,
    arCopy.bottleneckTakeaway,
    arCopy.methodology.title,
    ...arCopy.methodology.points.map((p) => `${p.title} ${p.body}`),
    arCopy.formulation.variablesHeading,
    arCopy.formulation.objectiveHeading,
    arCopy.formulation.objectiveWhy,
    arCopy.formulation.constraintsHeading,
    arCopy.formulation.integralityWhy,
    ...arCopy.formulation.variableDefs.map((v) => v.desc),
    ...arCopy.formulation.constraintRows.map((c) => `${c.label} ${c.why}`),
    ...arCopy.summaryPills.map((p) => `${p.label} ${p.value}`),
    ...arCopy.workloads.map((w) => `${w.name} ${w.unit} ${w.resourceSummary} ${w.slaLabel}`),
  ].join(' ');
  assert.equal(/[A-Za-z]/.test(arProse), false, `Found Latin characters in AR Cloud copy: ${arProse}`);
  assert.equal(arCopy.methodology.points.length, 3);
  assert.ok(arCopy.bottleneckTakeaway.includes('ذاكرة كروت الشاشة'));

  const enProse = [
    cloudModel.nameEn,
    cloudModel.descriptionEn,
    cloudModel.objectiveNameEn,
    cloudModel.objectiveUnitEn,
    ...cloudModel.variables.map((v) => `${v.nameEn} ${v.unitEn ?? ''}`),
    ...cloudModel.constraints.map((c) => c.nameEn),
    enCopy.pageTitle,
    enCopy.card1Title,
    enCopy.card2Title,
    enCopy.card3Title,
    enCopy.scenarioBrief,
    enCopy.scenarioDilemma,
    enCopy.variablesIntro,
    enCopy.finalDecisionHeading,
    enCopy.totalReturnLabel,
    enCopy.bottleneckTakeaway,
    enCopy.methodology.title,
    ...enCopy.methodology.points.map((p) => `${p.title} ${p.body}`),
    enCopy.formulation.variablesHeading,
    enCopy.formulation.objectiveHeading,
    enCopy.formulation.objectiveWhy,
    enCopy.formulation.constraintsHeading,
    enCopy.formulation.integralityWhy,
    ...enCopy.formulation.variableDefs.map((v) => v.desc),
    ...enCopy.formulation.constraintRows.map((c) => `${c.label} ${c.why}`),
    ...enCopy.summaryPills.map((p) => `${p.label} ${p.value}`),
    ...enCopy.workloads.map((w) => `${w.name} ${w.unit} ${w.resourceSummary} ${w.slaLabel}`),
  ].join(' ');
  assert.equal(/[\u0600-\u06FF]/.test(enProse), false, `Found Arabic characters in EN Cloud copy: ${enProse}`);
  assert.equal(enCopy.methodology.points.length, 3);
  assert.ok(enCopy.bottleneckTakeaway.includes('GPU VRAM'));
});

import {
  mapSpeechErrorToMessage,
  mergeSpeechTranscript,
} from './speechTranscript';

test('Speech transcript merger and localized error messages work cleanly in AR & EN', () => {
  assert.equal(
    mergeSpeechTranscript('', 'معايا ٢٠ ألف جنيه', 'ومخزني يشيل ١٠٠'),
    'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠'
  );
  assert.equal(
    mergeSpeechTranscript('عندي صيدلية', 'ومعايا ميزانية ٣٠ ألف', ''),
    'عندي صيدلية ومعايا ميزانية ٣٠ ألف'
  );
  assert.equal(mergeSpeechTranscript('   ', '', ''), '   ');

  const arUnsupported = mapSpeechErrorToMessage('unsupported', 'ar');
  const arDenied = mapSpeechErrorToMessage('not-allowed', 'ar');
  const enUnsupported = mapSpeechErrorToMessage('unsupported', 'en');
  assert.equal(/[A-Za-z]/.test(arUnsupported + arDenied), false);
  assert.equal(/[\u0600-\u06FF]/.test(enUnsupported), false);
});

import {
  assessProblemDescriptionCompleteness,
  mergeModelWithDeliveryConfig,
} from './problemValidation';
import { getCloudCaseStudyNaturalPrompt } from './cloudCaseStudy';

test('Problem completeness validator catches missing numbers/items/limits and merges Delivery settings accurately', () => {
  // 1. Empty text
  const emptyCheck = assessProblemDescriptionCompleteness('   ', 'ar');
  assert.equal(emptyCheck.isComplete, false);
  assert.equal(emptyCheck.missingReason, 'empty');
  assert.equal(/[A-Za-z]/.test(emptyCheck.message ?? ''), false);

  // 2. Text without numbers
  const noNumCheck = assessProblemDescriptionCompleteness(
    'عندي صيدلية وعايز أوزع أدوية',
    'ar'
  );
  assert.equal(noNumCheck.isComplete, false);
  assert.equal(noNumCheck.missingReason, 'no_numbers');

  // 3. Budget only (missing item profit/cost)
  const missingItemsCheck = assessProblemDescriptionCompleteness(
    'معايا ٣٠ ألف جنيه وعايز أوزعهم بين مسكنات وفيتامينات',
    'ar'
  );
  assert.equal(missingItemsCheck.isComplete, false);
  assert.equal(missingItemsCheck.missingReason, 'missing_items');
  assert.equal(/[A-Za-z]/.test(missingItemsCheck.message ?? ''), false);

  // 4. Item profits only (missing budget/capacity/limit)
  const missingLimitsCheck = assessProblemDescriptionCompleteness(
    'مسكنات ربحها ٢٠ جنيه وفيتامينات ربحها ٤٥ جنيه',
    'ar'
  );
  assert.equal(missingLimitsCheck.isComplete, false);
  assert.equal(missingLimitsCheck.missingReason, 'missing_limits');

  // 5. Item profits + Delivery daily capacity ON counts as valid limit!
  const withDeliveryCap = assessProblemDescriptionCompleteness(
    'مسكنات ربحها ٢٠ جنيه وفيتامينات ربحها ٤٥ جنيه',
    'ar',
    { enabled: true, costPerUnit: 15, maxDailyCapacity: 80, maxDeliveryBudget: null }
  );
  assert.equal(withDeliveryCap.isComplete, true);

  // 6. Complete problem passes cleanly
  const fullAr = assessProblemDescriptionCompleteness(
    'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠ كرتونة، منتج ١ ربحه ٤٠ وتكلفته ١٥٠ ومنتج ٢ ربحه ٧٠ وتكلفته ٢٥٠',
    'ar'
  );
  assert.equal(fullAr.isComplete, true);

  // 7. Merging with Delivery card settings factors into effective solver model
  const extracted = offlineBuildModelFromText(
    'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠ كرتونة، منتج أ تكلفته ١٥٠ وربحه ٤٠، ومنتج ب تكلفته ٢٥٠ وربحه ٧٠',
    { businessName: 'سوبر ماركت', pillar: 'inventory' }
  );
  const merged = mergeModelWithDeliveryConfig(extracted, {
    businessName: 'سوبر ماركت',
    pillar: 'inventory',
    pillars: ['inventory', 'logistics'],
    delivery: {
      enabled: true,
      costPerUnit: 10,
      maxDailyCapacity: 70,
      maxDeliveryBudget: null,
    },
  });
  const eff = buildEffectiveSolverModel(merged);
  assert.equal(eff.variables[0].coefficient, 30);
  assert.equal(eff.variables[1].coefficient, 60);
  assert.ok(eff.constraints.some((c) => c.id === 'delivery-max-cap' && c.rhs === 70));

  // 8. Cloud natural prompts maintain strict single-language isolation
  const cloudPromptAr = getCloudCaseStudyNaturalPrompt('ar');
  const cloudPromptEn = getCloudCaseStudyNaturalPrompt('en');
  assert.equal(/[A-Za-z]/.test(cloudPromptAr), false);
  assert.equal(/[\u0600-\u06FF]/.test(cloudPromptEn), false);
});

import { buildModelFromPlainText } from './aiClient';
import { parseDecisionHistoryFromRaw } from './decisionHistory';
import { COPY } from './i18n';

test('Reliability guards: AbortController fallback, corrupted history sanitization, NaN solver safety, delivery label, and infeasible copy', async () => {
  // 1. Delivery toggle off label is crisp Arabic 'مقفول'
  assert.equal(COPY.ar.deliveryOffLabel, 'مقفول');
  assert.equal(COPY.ar.deliveryOnLabel, 'شغّال');

  // 2. Friendly Egyptian Arabic infeasible guidance in executive report & text export
  const infeasModel: ORModel = {
    ...PRESET_MODELS[2],
    constraints: [
      { id: 'c1', nameAr: 'حد أقصى', nameEn: 'Max', coefficients: [1, 1], operator: '<=', rhs: 2 },
      { id: 'c2', nameAr: 'حد أدنى', nameEn: 'Min', coefficients: [1, 1], operator: '>=', rhs: 5 },
    ],
  };
  const infeasRes = solveORModel(infeasModel);
  const infeasReport = buildExecutiveReportData({
    model: infeasModel,
    result: infeasRes,
    lang: 'ar',
  });
  assert.equal(
    infeasReport.topSummaryMixLine,
    'القيود دي صعبة تتحقق مع بعض، جرّب تزود الميزانية أو تقلل الحد الأدنى'
  );

  // 3. Solver handles empty variables and NaN numbers safely without throwing
  const emptySolve = solveORModel({ ...infeasModel, variables: [], constraints: [] });
  assert.equal(emptySolve.status, 'infeasible');

  const nanSolve = solveORModel({
    ...infeasModel,
    variables: [
      { ...infeasModel.variables[0], coefficient: Number.NaN },
      { ...infeasModel.variables[1], coefficient: 20 },
    ],
    constraints: [
      { id: 'c1', nameAr: 'سقف', nameEn: 'Cap', coefficients: [1, 1], operator: '<=', rhs: 10 },
    ],
  });
  assert.equal(nanSolve.status, 'unique_optimal');

  // 4. Corrupted & legacy localStorage history entries never crash
  assert.deepEqual(parseDecisionHistoryFromRaw('{broken json'), []);
  assert.deepEqual(parseDecisionHistoryFromRaw('{"not":"array"}'), []);
  const sanitized = parseDecisionHistoryFromRaw(
    JSON.stringify([
      null,
      { id: 'bad-no-vars', timestampIso: '2026-12-01T10:00:00Z', model: {} },
      {
        id: 'legacy-valid',
        timestampIso: '2026-12-01T10:00:00Z',
        businessName: 'صيدلية قديمة',
        objectiveType: 'maximize',
        status: 'unique_optimal',
        optimalValue: 1500,
        model: {
          variables: [
            { nameAr: 'صنف ١', coefficient: 50, type: 'integer' },
          ],
          // constraints deliberately missing to test legacy resilience
        },
      },
    ])
  );
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].id, 'legacy-valid');
  assert.equal(Array.isArray(sanitized[0].model.constraints), true);

  // 5. buildModelFromPlainText aborts slow fetch via AbortController and falls back instantly
  const originalFetch = globalThis.fetch;
  let sawAbortSignal = false;
  globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      const sig = init?.signal;
      if (sig) {
        sig.addEventListener('abort', () => {
          sawAbortSignal = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      }
    })) as typeof fetch;

  try {
    const start = Date.now();
    const res = await buildModelFromPlainText(
      'معايا ٢٠ ألف جنيه ومخزني يشيل ١٠٠ كرتونة، منتج أ تكلفته ١٥٠ وربحه ٤٠، ومنتج ب تكلفته ٢٥٠ وربحه ٧٠',
      'ar',
      undefined,
      60
    );
    const elapsed = Date.now() - start;
    assert.equal(sawAbortSignal, true);
    assert.equal(res.status, 'ok');
    assert.equal(res.usedGemini, false);
    assert.ok(elapsed < 500, `Expected fast fallback, took ${elapsed}ms`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import {
  buildPlanLocallyInstant,
  isVaguePlanRequest,
  runLocalChatTurn,
} from './localSolver';
import { getNeutralInitialModel } from './domainGenerator';

test('Client-side localSolver executes instantly (< 200ms) for specific scenarios, vague prompts ("اديني خطة"), and chat turns', () => {
  // 1. Specific Arabic prompt with numbers & item names
  const specRes = buildPlanLocallyInstant(
    'معايا 30 ألف جنيه عايز أوزعهم بين صنف أ ربحه 50 وصنف ب ربحه 80',
    'ar',
    { businessName: 'متجر تجزئة', pillar: 'inventory', pillars: ['inventory'] }
  );
  assert.equal(specRes.status, 'ok');
  assert.equal(specRes.usedDomainFallback, false);
  assert.ok(specRes.elapsedMs < 200, `Expected <200ms, got ${specRes.elapsedMs}ms`);
  assert.equal(specRes.model.variables[0].nameAr, 'صنف أ');
  assert.equal(specRes.model.variables[1].nameAr, 'صنف ب');
  assert.equal(specRes.model.variables[0].coefficient, 50);
  assert.equal(specRes.model.variables[1].coefficient, 80);
  assert.equal(specRes.model.constraints[0].rhs, 30000);
  assert.ok(
    specRes.solveResult.status === 'unique_optimal' ||
      specRes.solveResult.status === 'multiple_optimal'
  );
  assert.ok((specRes.solveResult.objectiveValue?.decimal ?? 0) > 0);

  // 2. Vague prompt "اديني خطة" for recognized domain "صيدلية"
  assert.equal(isVaguePlanRequest('اديني خطة'), true);
  assert.equal(isVaguePlanRequest('اعمل لي خطة'), true);
  const pharmaVague = buildPlanLocallyInstant('اديني خطة', 'ar', {
    businessName: 'صيدلية',
    pillar: 'inventory',
    pillars: ['inventory', 'logistics'],
    delivery: {
      enabled: true,
      costPerUnit: 0,
      maxDailyCapacity: 0,
      maxDeliveryBudget: null,
      costBlank: true,
      capBlank: true,
    },
  });
  assert.equal(pharmaVague.usedDomainFallback, true);
  assert.ok(pharmaVague.elapsedMs < 200);
  assert.equal(pharmaVague.model.businessName, 'صيدلية');
  assert.equal(pharmaVague.model.delivery?.enabled, true);
  assert.ok((pharmaVague.solveResult.objectiveValue?.decimal ?? 0) > 0);

  // 3. Vague prompt "اعمل لي خطة" for unrecognized custom business "مغسلة سيارات"
  const customVague = buildPlanLocallyInstant('اعمل لي خطة', 'ar', {
    businessName: 'مغسلة سيارات',
    pillar: 'scheduling',
    pillars: ['scheduling'],
  });
  assert.equal(customVague.usedDomainFallback, true);
  assert.equal(customVague.model.businessName, 'مغسلة سيارات');
  assert.equal(customVague.model.objectiveType, 'minimize');
  assert.ok((customVague.solveResult.objectiveValue?.decimal ?? 0) > 0);

  // 4. Local chat turn handles "اديني خطة" & "give me a plan" instantly without backend
  const neutralAr = { ...getNeutralInitialModel(), businessName: 'صيدلية' };
  const chatAr = runLocalChatTurn('اديني خطة', neutralAr, 'ar');
  assert.equal(chatAr.shouldUpdateModel, true);
  assert.ok(chatAr.updatedModel);
  assert.equal(/[A-Za-z]/.test(chatAr.reply), false, `Found English in AR chat reply: ${chatAr.reply}`);

  const neutralEn = { ...getNeutralInitialModel(), businessName: 'Pharmacy' };
  const chatEn = runLocalChatTurn('give me a plan', neutralEn, 'en');
  assert.equal(chatEn.shouldUpdateModel, true);
  assert.ok(chatEn.updatedModel);
  assert.equal(/[\u0600-\u06FF]/.test(chatEn.reply), false, `Found Arabic in EN chat reply: ${chatEn.reply}`);
});




