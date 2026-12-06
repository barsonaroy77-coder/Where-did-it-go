import { MAX_AMOUNT } from '../../../lib/money';
import {
  computeGroupedBarGeometry,
  computeLineChartGeometry,
} from '../chartGeometry';
import {
  CategoryChartItem,
  MonthlyChartPoint,
  buildCategoryBreakdownAccessibilityLabel,
  buildCategoryBreakdownCaption,
  buildCategoryTableRows,
  buildIncomeSpentAccessibilityLabel,
  buildIncomeSpentCaption,
  buildMonthlyChartTableRows,
  buildSavingsTrendAccessibilityLabel,
  buildSavingsTrendCaption,
} from '../chartText';

function assertAllFinite(nums: number[]): void {
  for (const n of nums) {
    expect(Number.isFinite(n)).toBe(true);
    expect(Number.isNaN(n)).toBe(false);
  }
}

describe('Chart Geometry & Text Builders', () => {
  describe('computeLineChartGeometry', () => {
    it('handles all-zero values without NaN or divide-by-zero', () => {
      const geo = computeLineChartGeometry([0, 0, 0, 0], 300, 140);
      expect(geo.points).toHaveLength(4);
      expect(geo.zeroY).toBeNull();
      const ys = geo.points.map((p) => p.y);
      assertAllFinite([...ys, ...geo.points.map((p) => p.x)]);
      expect(new Set(ys).size).toBe(1);
      expect(geo.points[3].isLast).toBe(true);
    });

    it('handles single point centered horizontally', () => {
      const geo = computeLineChartGeometry([5000], 300, 140);
      expect(geo.points).toHaveLength(1);
      expect(geo.points[0].x).toBe(150);
      expect(geo.points[0].isLast).toBe(true);
      assertAllFinite([geo.points[0].x, geo.points[0].y]);
    });

    it('handles equal positive values without NaN', () => {
      const geo = computeLineChartGeometry([2500, 2500, 2500], 300, 140);
      expect(geo.points).toHaveLength(3);
      expect(geo.zeroY).toBeNull();
      assertAllFinite(geo.points.flatMap((p) => [p.x, p.y]));
    });

    it('handles negative-only values with horizontal baseline at 0', () => {
      const geo = computeLineChartGeometry([-5000, -2000, -8000], 300, 140);
      expect(geo.zeroY).not.toBeNull();
      assertAllFinite([geo.zeroY as number]);
      expect(geo.zeroY).toBe(geo.plotTop);
      expect(geo.points.every((p) => p.isNegative)).toBe(true);
      assertAllFinite(geo.points.flatMap((p) => [p.x, p.y]));
    });

    it('handles mixed signs with horizontal baseline at 0 inside plot bounds', () => {
      const geo = computeLineChartGeometry([5000, -5000, 0], 300, 140);
      expect(geo.zeroY).not.toBeNull();
      const zeroY = geo.zeroY as number;
      expect(zeroY).toBeGreaterThan(geo.plotTop);
      expect(zeroY).toBeLessThan(geo.plotBottom);
      expect(geo.points[0].y).toBe(geo.plotTop);
      expect(geo.points[1].y).toBe(geo.plotBottom);
      expect(geo.points[2].y).toBeCloseTo(zeroY, 5);
    });

    it('handles huge values near MAX_AMOUNT without NaN or Infinity', () => {
      const geo = computeLineChartGeometry(
        [MAX_AMOUNT, -MAX_AMOUNT, 0, MAX_AMOUNT],
        320,
        140
      );
      expect(geo.zeroY).not.toBeNull();
      assertAllFinite([
        geo.zeroY as number,
        ...geo.points.flatMap((p) => [p.x, p.y]),
      ]);
    });
  });

  describe('computeGroupedBarGeometry', () => {
    it('handles all-zero entries without NaN or divide-by-zero', () => {
      const geo = computeGroupedBarGeometry(
        [
          { income: 0, spent: 0 },
          { income: 0, spent: 0 },
        ],
        300,
        160
      );
      expect(geo.maxValue).toBe(0);
      expect(geo.items).toHaveLength(2);
      for (const item of geo.items) {
        expect(item.incomeHeight).toBe(0);
        expect(item.spentHeight).toBe(0);
        assertAllFinite([
          item.incomeX,
          item.incomeY,
          item.spentX,
          item.spentY,
          item.centerX,
        ]);
      }
    });

    it('handles single month, equal values, and huge MAX_AMOUNT values', () => {
      const single = computeGroupedBarGeometry(
        [{ income: 5000, spent: 5000 }],
        300,
        160
      );
      expect(single.items).toHaveLength(1);
      expect(single.items[0].incomeHeight).toBe(single.items[0].spentHeight);
      expect(single.items[0].incomeX).toBeLessThan(single.items[0].spentX);

      const huge = computeGroupedBarGeometry(
        [
          { income: MAX_AMOUNT, spent: 1 },
          { income: 0, spent: MAX_AMOUNT },
        ],
        320,
        160
      );
      expect(huge.maxValue).toBe(MAX_AMOUNT);
      for (const item of huge.items) {
        assertAllFinite([
          item.incomeX,
          item.incomeY,
          item.incomeHeight,
          item.spentX,
          item.spentY,
          item.spentHeight,
        ]);
      }
    });
  });

  describe('Captions, accessibility text, and Show numbers table rows', () => {
    const sampleMonths: MonthlyChartPoint[] = [
      { month: '2026-10-01', income: 10000, spent: 4000, saved: 6000 },
      { month: '2026-11-01', income: 5000, spent: 8000, saved: -3000 },
      {
        month: '2026-12-01',
        income: 12000,
        spent: 12000,
        saved: 0,
        isMonthToDate: true,
      },
    ];

    it('builds Savings Trend caption and accessibility text with month-to-date marker', () => {
      expect(buildSavingsTrendCaption(sampleMonths)).toBe(
        'Saved each month (Dec is month to date)'
      );

      const pastOnly = sampleMonths.slice(0, 2);
      expect(buildSavingsTrendCaption(pastOnly)).toBe('Saved each month');

      const a11y = buildSavingsTrendAccessibilityLabel(sampleMonths, 'USD', 2);
      expect(a11y).toContain('October 2026 +$60.00');
      expect(a11y).toContain('November 2026 -$30.00');
      expect(a11y).toContain('December 2026 month to date $0.00');
    });

    it('builds Income vs Spent caption and accessibility text', () => {
      expect(buildIncomeSpentCaption(sampleMonths, 'USD', 2)).toBe(
        'Total income $270.00, spent $240.00'
      );
      const a11y = buildIncomeSpentAccessibilityLabel(sampleMonths, 'USD', 2);
      expect(a11y).toContain('October 2026: income $100.00, spent $40.00');
      expect(a11y).toContain('November 2026: income $50.00, spent $80.00');
      expect(a11y).toContain(
        'December 2026 month to date: income $120.00, spent $120.00'
      );
    });

    it('builds Category Breakdown caption and accessibility text', () => {
      const cats: CategoryChartItem[] = [
        {
          categoryId: '1',
          name: 'Food',
          icon: 'utensils',
          color: '#FFE600',
          amount: 7500,
          percent: 75,
        },
        {
          categoryId: '2',
          name: 'Bills',
          icon: 'receipt',
          color: '#38BDF8',
          amount: 2500,
          percent: 25,
        },
      ];
      expect(
        buildCategoryBreakdownCaption(cats, 'USD', 2, 'December')
      ).toBe('Top category: Food 75% ($75.00)');
      expect(
        buildCategoryBreakdownAccessibilityLabel(cats, 'USD', 2, 'December')
      ).toBe('Spending breakdown in December: Food $75.00 (75%), Bills $25.00 (25%)');

      expect(
        buildCategoryBreakdownCaption([], 'USD', 2, 'December')
      ).toBe('No spending in December.');
    });

    it('builds "Show numbers" table rows formatted with account currency', () => {
      const monthlyRows = buildMonthlyChartTableRows(sampleMonths, 'JPY', 0);
      expect(monthlyRows).toEqual([
        {
          key: '2026-10-01',
          monthLabel: 'Oct 2026',
          income: '¥10,000',
          spent: '¥4,000',
          saved: '+¥6,000',
          isMonthToDate: false,
        },
        {
          key: '2026-11-01',
          monthLabel: 'Nov 2026',
          income: '¥5,000',
          spent: '¥8,000',
          saved: '-¥3,000',
          isMonthToDate: false,
        },
        {
          key: '2026-12-01',
          monthLabel: 'Dec 2026 (MTD)',
          income: '¥12,000',
          spent: '¥12,000',
          saved: '¥0',
          isMonthToDate: true,
        },
      ]);

      const catRows = buildCategoryTableRows(
        [
          {
            categoryId: '1',
            name: 'Food',
            icon: 'utensils',
            color: '#FFE600',
            amount: 12500,
            percent: 100,
          },
        ],
        'INR',
        2
      );
      expect(catRows).toEqual([
        {
          key: '1',
          name: 'Food',
          amount: '₹125.00',
          percent: '100%',
        },
      ]);
    });
  });
});
