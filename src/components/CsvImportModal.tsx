import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { DecisionVariable, VariableType } from '../types/or';
import { parseItemsFromSpreadsheetText } from '../utils/csvImport';
import { COPY, formatNum, Lang } from '../utils/i18n';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Lang;
  defaultVarType: VariableType;
  unitAr: string;
  unitEn: string;
  existingCount: number;
  onImportItems: (items: DecisionVariable[], mode: 'replace' | 'append') => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  lang,
  defaultVarType,
  unitAr,
  unitEn,
  existingCount,
  onImportItems,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';

  const [rawText, setRawText] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewResult = useMemo(() => {
    if (!rawText.trim()) {
      return { items: [], skippedRows: 0, delimiter: ',' };
    }
    return parseItemsFromSpreadsheetText(rawText, {
      defaultVarType,
      unitAr,
      unitEn,
      startSymbolIndex: importMode === 'append' ? existingCount + 1 : 1,
    });
  }, [rawText, defaultVarType, unitAr, unitEn, importMode, existingCount]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawText(content);
      setErrorMsg(null);
    } catch {
      setErrorMsg(t.importCsvEmptyError);
    }
  };

  const handleFillSample = () => {
    const sample = isAr
      ? [
          'اسم الصنف, الربح أو التكلفة, طبيعة الكمية',
          'صنف أساسي أ, 65, أعداد صحيحة',
          'صنف رئيسي ب, 140, أعداد صحيحة',
          'صنف إضافي ج, 85, أعداد صحيحة',
        ].join('\n')
      : [
          'Item Name, Profit or Cost, Quantity Type',
          'Primary Item A, 65, Integer',
          'Core Item B, 140, Integer',
          'Supplemental Item C, 85, Integer',
        ].join('\n');
    setRawText(sample);
    setErrorMsg(null);
  };

  const handleConfirm = () => {
    if (previewResult.items.length === 0) {
      setErrorMsg(t.importCsvEmptyError);
      return;
    }
    onImportItems(previewResult.items, importMode);
    setRawText('');
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1917]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      data-testid="csv-import-modal"
    >
      <div className="w-full max-w-xl bg-white border border-[#E5E2DC] rounded-2xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2DC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2
              id="csv-import-title"
              className="text-base font-bold text-[#1C1917]"
            >
              {t.importCsvTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.importCsvCancel}
            className="p-1.5 text-[#57534E] hover:text-[#1C1917] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* File upload + Fill sample row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg hover:border-[#1B4332] transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.importCsvUploadLabel}</span>
              <input
                data-testid="csv-file-input"
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              data-testid="csv-fill-sample-btn"
              onClick={handleFillSample}
              className="text-xs font-semibold text-[#C85A32] hover:underline cursor-pointer"
            >
              {t.importCsvFillSample}
            </button>
          </div>

          {/* Paste Textarea */}
          <div>
            <label
              htmlFor="csv-paste-textarea"
              className="block text-xs font-semibold text-[#1C1917] mb-1.5"
            >
              {t.importCsvPasteLabel}
            </label>
            <textarea
              id="csv-paste-textarea"
              data-testid="csv-paste-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={t.importCsvPlaceholder}
              className="w-full px-3.5 py-2.5 text-xs font-math bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl text-[#1C1917] placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#1B4332] resize-y"
            />
          </div>

          {/* Import Mode + Preview Count */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium text-[#57534E]">
                {t.importCsvModeLabel}:
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="csv-import-mode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="accent-[#1B4332]"
                />
                <span>{t.importCsvModeReplace}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="csv-import-mode"
                  checked={importMode === 'append'}
                  onChange={() => setImportMode('append')}
                  className="accent-[#1B4332]"
                />
                <span>{t.importCsvModeAppend}</span>
              </label>
            </div>

            {previewResult.items.length > 0 && (
              <div
                data-testid="csv-preview-count"
                className="text-xs font-semibold text-[#1B4332]"
              >
                {t.importCsvPreviewCount}{' '}
                {formatNum(previewResult.items.length, lang, 0)}
              </div>
            )}
          </div>

          {errorMsg && (
            <p
              data-testid="csv-import-error"
              className="text-xs font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-[#F7F6F2] border-t border-[#E5E2DC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#57534E] bg-white border border-[#E5E2DC] rounded-lg hover:text-[#1C1917] cursor-pointer"
          >
            {t.importCsvCancel}
          </button>
          <button
            type="button"
            data-testid="csv-confirm-import-btn"
            onClick={handleConfirm}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
          >
            {t.importCsvConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};
