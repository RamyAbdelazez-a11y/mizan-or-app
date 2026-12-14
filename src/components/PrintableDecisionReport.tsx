import React from 'react';
import { ExecutiveReportData } from '../utils/exportReport';
import { Lang } from '../utils/i18n';

interface PrintableDecisionReportProps {
  lang: Lang;
  data: ExecutiveReportData;
}

export const PrintableDecisionReport = React.forwardRef<
  HTMLElement,
  PrintableDecisionReportProps
>(({ lang, data }, ref) => {
  const isAr = lang === 'ar';

  return (
    <article
      ref={ref}
      dir={isAr ? 'rtl' : 'ltr'}
      data-testid="printable-decision-report"
      style={{
        position: 'fixed',
        left: '-10000px',
        top: 0,
        width: '794px',
        backgroundColor: '#FFFFFF',
        color: '#1C1917',
        padding: '32px',
        fontFamily: isAr
          ? "'IBM Plex Sans Arabic', system-ui, sans-serif"
          : "system-ui, -apple-system, 'Segoe UI', sans-serif",
        boxSizing: 'border-box',
        zIndex: -1,
      }}
    >
      {/* Top Executive Summary Banner */}
      <div
        data-testid="pdf-top-summary-banner"
        style={{
          backgroundColor: data.isFeasible ? '#1B4332' : '#FDF3EE',
          color: data.isFeasible ? '#FFFFFF' : '#1C1917',
          border: data.isFeasible ? 'none' : '1px solid #C85A32',
          borderRadius: '10px',
          padding: '16px 20px',
          marginBottom: '18px',
        }}
      >
        <div
          style={{
            fontSize: '17px',
            fontWeight: 700,
            lineHeight: 1.4,
          }}
        >
          {data.topSummaryHeadline}
        </div>
        {data.topSummaryMixLine && (
          <div
            style={{
              fontSize: '13px',
              marginTop: '6px',
              lineHeight: 1.5,
              color: data.isFeasible ? 'rgba(255,255,255,0.9)' : '#57534E',
            }}
          >
            {data.topSummaryMixLine}
          </div>
        )}
      </div>

      {/* Report Header */}
      <header
        style={{
          paddingBottom: '16px',
          borderBottom: '2px solid #1B4332',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '24px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#1B4332',
            }}
          >
            {data.brand}
          </div>
          <h1
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#1C1917',
              margin: '6px 0 0 0',
              lineHeight: 1.3,
            }}
          >
            {data.reportHeading}
          </h1>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#1B4332',
              marginTop: '6px',
            }}
          >
            {isAr ? `النشاط التجاري: ${data.businessName}` : `Business: ${data.businessName}`}
          </div>
          <p
            style={{
              fontSize: '14px',
              fontWeight: 600,
              color: '#57534E',
              margin: '4px 0 0 0',
            }}
          >
            {data.modelTitle}
          </p>
        </div>
        <div
          style={{
            textAlign: isAr ? 'left' : 'right',
            fontSize: '12px',
            color: '#57534E',
            flexShrink: 0,
          }}
        >
          <div>{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</div>
          <div
            style={{
              fontWeight: 700,
              color: '#1C1917',
              marginTop: '4px',
            }}
          >
            {data.dateFormatted}
          </div>
        </div>
      </header>

      {data.modelDescription && (
        <p
          style={{
            fontSize: '12px',
            color: '#57534E',
            lineHeight: 1.65,
            margin: '16px 0 0 0',
          }}
        >
          {data.modelDescription}
        </p>
      )}

      {/* Executive Summary Cards */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: data.delivery.enabled ? '1fr 1fr 1fr' : '1fr 1fr',
          gap: '14px',
          marginTop: '20px',
        }}
      >
        <div
          style={{
            padding: '16px',
            border: '1px solid #E5E2DC',
            borderRadius: '10px',
            backgroundColor: '#F7F6F2',
          }}
        >
          <div style={{ fontSize: '12px', color: '#57534E' }}>
            {data.objectiveTitle}
          </div>
          <div
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#1B4332',
              marginTop: '6px',
            }}
          >
            {data.objectiveValueFormatted}
          </div>
          <div style={{ fontSize: '11px', color: '#57534E', marginTop: '6px' }}>
            {data.objectiveSubtitle}
          </div>
        </div>

        <div
          style={{
            padding: '16px',
            border: '1px solid #E5E2DC',
            borderRadius: '10px',
            backgroundColor: '#F7F6F2',
          }}
        >
          <div style={{ fontSize: '12px', color: '#57534E' }}>
            {isAr ? 'حالة الخطة' : 'Plan Status'}
          </div>
          <div
            style={{
              fontSize: '18px',
              fontWeight: 700,
              color: '#1C1917',
              marginTop: '8px',
            }}
          >
            {data.statusLabel}
          </div>
          <div style={{ fontSize: '11px', color: '#57534E', marginTop: '8px' }}>
            {isAr
              ? 'ملخص تنفيذي معتمد للكميات والموارد'
              : 'Verified allocation and resource feasibility summary'}
          </div>
        </div>

        {data.delivery.enabled && (
          <div
            style={{
              padding: '16px',
              border: '1px solid #E5E2DC',
              borderRadius: '10px',
              backgroundColor: '#F7F6F2',
            }}
          >
            <div style={{ fontSize: '12px', color: '#57534E' }}>
              {isAr
                ? 'إجمالي تكلفة التوصيل المتوقعة'
                : 'Total Expected Delivery Cost'}
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 700,
                color: '#C85A32',
                marginTop: '6px',
              }}
            >
              {data.delivery.totalDeliveryCostFormatted}
            </div>
            <div style={{ fontSize: '11px', color: '#57534E', marginTop: '6px' }}>
              {isAr
                ? `بمتوسط ${data.delivery.costPerUnitFormatted} للوحدة`
                : `At ${data.delivery.costPerUnitFormatted} per unit`}
            </div>
          </div>
        )}
      </section>

      {/* Decision Impact & Bottleneck Insights */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '14px',
          marginTop: '16px',
        }}
      >
        <div
          style={{
            padding: '14px 16px',
            border: '1px solid #1B4332',
            borderRadius: '10px',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#1B4332',
              }}
            >
              {isAr ? 'مؤشر كفاءة القرار' : 'Optimization Gain & ROI'}
            </span>
            <span style={{ fontSize: '10px', color: '#57534E' }}>
              {data.insights.timingLabel}
            </span>
          </div>
          <div
            style={{
              fontSize: '14px',
              fontWeight: 700,
              color: '#1C1917',
              marginTop: '6px',
              lineHeight: 1.4,
            }}
          >
            {data.insights.roiHeadline}
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#57534E',
              marginTop: '4px',
              lineHeight: 1.5,
            }}
          >
            {data.insights.roiSubtext}
          </div>
        </div>

        <div
          style={{
            padding: '14px 16px',
            border: data.insights.hasBottleneck
              ? '1px solid #C85A32'
              : '1px solid #E5E2DC',
            borderRadius: '10px',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: data.insights.hasBottleneck ? '#C85A32' : '#1B4332',
            }}
          >
            {isAr ? 'تحليل عنق الزجاجة والموارد' : 'Resource Bottleneck Alert'}
          </div>
          <div
            style={{
              fontSize: '14px',
              fontWeight: 700,
              color: '#1C1917',
              marginTop: '6px',
              lineHeight: 1.4,
            }}
          >
            {data.insights.bottleneckHeadline}
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#57534E',
              marginTop: '4px',
              lineHeight: 1.5,
            }}
          >
            {data.insights.bottleneckDetail}
          </div>
        </div>
      </section>

      {/* Recommended Quantities Table */}
      <section style={{ marginTop: '24px' }}>
        <h2
          style={{
            fontSize: '15px',
            fontWeight: 700,
            color: '#1B4332',
            margin: '0 0 10px 0',
          }}
        >
          {isAr
            ? 'التخصيص الأمثل للكميات والعائد'
            : 'Recommended Allocations & Financial Impact'}
        </h2>
        <table
          style={{
            width: '100%',
            fontSize: '13px',
            borderCollapse: 'collapse',
            border: '1px solid #E5E2DC',
          }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: '#F7F6F2',
                borderBottom: '1px solid #E5E2DC',
                fontSize: '11px',
                color: '#57534E',
              }}
            >
              <th
                style={{
                  padding: '10px 12px',
                  textAlign: isAr ? 'right' : 'left',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'البند / المنتج' : 'Item / Product'}
              </th>
              <th
                style={{
                  padding: '10px 12px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'الكمية الموصى بها' : 'Recommended Quantity'}
              </th>
              <th
                style={{
                  padding: '10px 12px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'الأثر المالي المباشر' : 'Direct Financial Impact'}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.allocations.map((item, idx) => (
              <tr
                key={`pdf-alloc-${idx}`}
                style={{ borderBottom: '1px solid #E5E2DC' }}
              >
                <td
                  style={{
                    padding: '10px 12px',
                    fontWeight: 600,
                    color: '#1C1917',
                  }}
                >
                  {item.name}
                </td>
                <td
                  style={{
                    padding: '10px 12px',
                    textAlign: isAr ? 'left' : 'right',
                    fontWeight: 700,
                    color: '#1B4332',
                  }}
                >
                  {item.quantityFormatted} {item.unit}
                </td>
                <td
                  style={{
                    padding: '10px 12px',
                    textAlign: isAr ? 'left' : 'right',
                    color: '#57534E',
                  }}
                >
                  {item.contributionFormatted}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Resource Utilization Summary */}
      <section style={{ marginTop: '24px' }}>
        <h2
          style={{
            fontSize: '15px',
            fontWeight: 700,
            color: '#1B4332',
            margin: '0 0 10px 0',
          }}
        >
          {isAr
            ? 'ملخص استخدام الموارد والالتزامات'
            : 'Resource & Commitment Usage Summary'}
        </h2>
        <table
          style={{
            width: '100%',
            fontSize: '12px',
            borderCollapse: 'collapse',
            border: '1px solid #E5E2DC',
          }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: '#F7F6F2',
                borderBottom: '1px solid #E5E2DC',
                fontSize: '11px',
                color: '#57534E',
              }}
            >
              <th
                style={{
                  padding: '9px 10px',
                  textAlign: isAr ? 'right' : 'left',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'المورد / الالتزام' : 'Resource / Rule'}
              </th>
              <th
                style={{
                  padding: '9px 10px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'المتاح / المطلوب' : 'Limit / Target'}
              </th>
              <th
                style={{
                  padding: '9px 10px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'المستخدم فعلياً' : 'Actual Used'}
              </th>
              <th
                style={{
                  padding: '9px 10px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'المتبقي / الفائض' : 'Remaining / Surplus'}
              </th>
              <th
                style={{
                  padding: '9px 10px',
                  textAlign: isAr ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {isAr ? 'الحالة' : 'Status'}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.resources.map((res, idx) => (
              <tr
                key={`pdf-res-${idx}`}
                style={{ borderBottom: '1px solid #E5E2DC' }}
              >
                <td
                  style={{
                    padding: '9px 10px',
                    fontWeight: 600,
                    color: '#1C1917',
                  }}
                >
                  {res.name}
                  <div
                    style={{
                      fontSize: '10px',
                      fontWeight: 400,
                      color: '#57534E',
                      marginTop: '2px',
                    }}
                  >
                    {res.relationLabel}
                  </div>
                </td>
                <td
                  style={{
                    padding: '9px 10px',
                    textAlign: isAr ? 'left' : 'right',
                    color: '#1C1917',
                  }}
                >
                  {res.targetFormatted}
                </td>
                <td
                  style={{
                    padding: '9px 10px',
                    textAlign: isAr ? 'left' : 'right',
                    fontWeight: 700,
                    color: '#1B4332',
                  }}
                >
                  {res.actualFormatted}
                </td>
                <td
                  style={{
                    padding: '9px 10px',
                    textAlign: isAr ? 'left' : 'right',
                    color: '#57534E',
                  }}
                >
                  {res.remainingFormatted}
                </td>
                <td
                  style={{
                    padding: '9px 10px',
                    textAlign: isAr ? 'left' : 'right',
                    fontSize: '11px',
                    color: '#57534E',
                  }}
                >
                  {res.utilizationNote}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Footer */}
      <footer
        style={{
          marginTop: '24px',
          paddingTop: '12px',
          borderTop: '1px solid #E5E2DC',
          fontSize: '11px',
          color: '#57534E',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span>
          {isAr
            ? 'تم إعداد التقرير آلياً عبر منصة ميزان بدقة حسابية كاملة.'
            : 'Generated automatically by Mizan Decision & Resource Optimization.'}
        </span>
        <span>{data.dateFormatted}</span>
      </footer>
    </article>
  );
});

PrintableDecisionReport.displayName = 'PrintableDecisionReport';
