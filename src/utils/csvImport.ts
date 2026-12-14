import { DecisionVariable, VariableType } from '../types/or';

function normalizeDigits(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternIndic = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternIndic.indexOf(d)))
    .replace(/٫/g, '.');
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5).join('\n');
  const tabCount = (sample.match(/\t/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const arabicCommaCount = (sample.match(/،/g) || []).length;

  if (tabCount >= Math.max(commaCount, semiCount, arabicCommaCount) && tabCount > 0) {
    return '\t';
  }
  if (semiCount > commaCount && semiCount >= arabicCommaCount) {
    return ';';
  }
  if (arabicCommaCount > commaCount) {
    return '،';
  }
  return ',';
}

function parseVariableType(rawType: string | undefined, fallback: VariableType): VariableType {
  if (!rawType) return fallback;
  const lower = rawType.trim().toLowerCase();
  if (
    /(صحيح|بدون كسور|أعداد صحيحة|اعداد صحيحة|integer|int\b|whole)/i.test(lower)
  ) {
    return 'integer';
  }
  if (/(ثنائي|نعم|binary|bool|0\/1)/i.test(lower)) {
    return 'binary';
  }
  if (/(كسور|مستمر|عشري|continuous|decimal|float)/i.test(lower)) {
    return 'continuous';
  }
  return fallback;
}

export interface CsvImportParseResult {
  items: DecisionVariable[];
  skippedRows: number;
  delimiter: string;
}

export function parseItemsFromSpreadsheetText(
  rawText: string,
  defaults: {
    defaultVarType: VariableType;
    unitAr: string;
    unitEn: string;
    startSymbolIndex?: number;
  }
): CsvImportParseResult {
  const cleanLines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (cleanLines.length === 0) {
    return { items: [], skippedRows: 0, delimiter: ',' };
  }

  const delimiter = detectDelimiter(cleanLines);
  const items: DecisionVariable[] = [];
  let skippedRows = 0;
  const startIdx = defaults.startSymbolIndex ?? 1;

  cleanLines.forEach((line, rowIdx) => {
    const cols = splitDelimitedLine(line, delimiter);
    if (cols.length < 2) {
      skippedRows++;
      return;
    }

    const rawName = cols[0].replace(/^["']|["']$/g, '').trim();
    const rawNum = normalizeDigits(cols[1])
      .replace(/,/g, '')
      .replace(/[^\d.-]/g, '');
    const parsedCoeff = parseFloat(rawNum);

    // Automatically skip header rows like "اسم الصنف, الربح أو التكلفة, طبيعة الكمية"
    if (
      rowIdx === 0 &&
      (!Number.isFinite(parsedCoeff) ||
        /(الاسم|اسم|الصنف|البند|الربح|التكلفة|السعر|name|item|product|profit|cost)/i.test(
          cols[1]
        ))
    ) {
      return;
    }

    if (!rawName || !Number.isFinite(parsedCoeff)) {
      skippedRows++;
      return;
    }

    const varType = parseVariableType(cols[2], defaults.defaultVarType);
    const seq = startIdx + items.length;

    items.push({
      id: `imp-${Date.now()}-${items.length}`,
      symbol: `x${seq}`,
      nameAr: rawName,
      nameEn: rawName,
      coefficient: parsedCoeff,
      type: varType,
      unitAr: defaults.unitAr,
      unitEn: defaults.unitEn,
    });
  });

  return { items, skippedRows, delimiter };
}
