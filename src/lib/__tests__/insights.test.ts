import { CategoryBreakdownRow } from '../../db/repositories/transactions';
import { changePercent, isMonthToDate } from '../calculations';
import {
  allocatePercentages,
  bucketCategoryBreakdown,
  buildComparisonSummary,
} from '../insights';
import { MAX_AMOUNT } from '../money';

describe('Insights Pure Helpers', () => {
  describe('allocatePercentages (largest-remainder method)', () => {
    it('sums to 100 for 3 equal thirds and breaks ties deterministically by name', () => {
      const result = allocatePercentages([
        { name: 'Charlie', amount: 100 },
        { name: 'Alpha', amount: 100 },
        { name: 'Bravo', amount: 100 },
      ]);
      const sum = result.reduce((acc, r) => acc + r.percent, 0);
      expect(sum).toBe(100);
      // Alpha comes first alphabetically -> gets 34%, others 33%
      expect(result.find((r) => r.name === 'Alpha')?.percent).toBe(34);
      expect(result.find((r) => r.name === 'Bravo')?.percent).toBe(33);
      expect(result.find((r) => r.name === 'Charlie')?.percent).toBe(33);
    });

    it('sums to 100 for 1/3-1/3-1/3 plus Other', () => {
      const result = allocatePercentages([
        { name: 'Dining', amount: 333 },
        { name: 'Groceries', amount: 333 },
        { name: 'Rent', amount: 333 },
        { name: 'Other', amount: 1 },
      ]);
      const sum = result.reduce((acc, r) => acc + r.percent, 0);
      expect(sum).toBe(100);
      expect(result.map((r) => r.percent)).toEqual([34, 33, 33, 0]);
    });

    it('gives 100% for a single category', () => {
      const result = allocatePercentages([{ name: 'Rent', amount: 45000 }]);
      expect(result).toEqual([{ name: 'Rent', amount: 45000, percent: 100 }]);
    });

    it('breaks equal remainder ties by amount desc then name asc', () => {
      // Total = 8: 3/8 = 37.5%, 3/8 = 37.5%, 2/8 = 25% -> rem=4 for both 3s
      const result = allocatePercentages([
        { name: 'Zebra', amount: 3 },
        { name: 'Apple', amount: 3 },
        { name: 'Middle', amount: 2 },
      ]);
      const sum = result.reduce((acc, r) => acc + r.percent, 0);
      expect(sum).toBe(100);
      expect(result.find((r) => r.name === 'Apple')?.percent).toBe(38);
      expect(result.find((r) => r.name === 'Zebra')?.percent).toBe(37);
      expect(result.find((r) => r.name === 'Middle')?.percent).toBe(25);
    });
  });

  describe('bucketCategoryBreakdown (top 6 + Other bucket)', () => {
    const makeRow = (idx: number, amount: number): CategoryBreakdownRow => ({
      categoryId: `cat-${idx}`,
      name: `Category ${String(idx).padStart(2, '0')}`,
      icon: 'tag',
      color: '#FFE600',
      amount,
      exceedsMax: false,
    });

    it('buckets 7 categories into top 6 plus Other with percentages summing to 100', () => {
      const rows = [
        makeRow(1, 700),
        makeRow(2, 600),
        makeRow(3, 500),
        makeRow(4, 400),
        makeRow(5, 300),
        makeRow(6, 200),
        makeRow(7, 100),
      ];
      const res = bucketCategoryBreakdown(rows, 6);
      expect(res.exceedsMax).toBe(false);
      expect(res.totalSpent).toBe(2800);
      expect(res.items).toHaveLength(7);
      expect(res.items[6].name).toBe('Other');
      expect(res.items[6].isOther).toBe(true);
      expect(res.items[6].amount).toBe(100);
      expect(res.items.reduce((acc, i) => acc + i.percent, 0)).toBe(100);
    });

    it('buckets 20 categories into top 6 plus one Other row with percentages summing to 100', () => {
      const rows = Array.from({ length: 20 }, (_, idx) =>
        makeRow(idx + 1, (20 - idx) * 100)
      );
      const res = bucketCategoryBreakdown(rows, 6);
      expect(res.exceedsMax).toBe(false);
      expect(res.items).toHaveLength(7);
      expect(res.items.slice(0, 6).map((i) => i.amount)).toEqual([
        2000, 1900, 1800, 1700, 1600, 1500,
      ]);
      // Remaining 14 categories: 1400 + 1300 + ... + 100 = 10500
      expect(res.items[6].name).toBe('Other');
      expect(res.items[6].amount).toBe(10500);
      expect(res.totalSpent).toBe(21000);
      expect(res.items.reduce((acc, i) => acc + i.percent, 0)).toBe(100);
    });

    it('flags exceedsMax when category sum exceeds MAX_AMOUNT', () => {
      const rows = [makeRow(1, MAX_AMOUNT), makeRow(2, 1)];
      const res = bucketCategoryBreakdown(rows, 6);
      expect(res.exceedsMax).toBe(true);
    });
  });

  describe('changePercent & buildComparisonSummary', () => {
    it('computes changePercent correctly (up, down, equal, previous 0 -> null)', () => {
      expect(changePercent(150, 100)).toBe(50);
      expect(changePercent(50, 100)).toBe(-50);
      expect(changePercent(100, 100)).toBe(0);
      expect(changePercent(100, 0)).toBeNull();
      expect(changePercent(0, 0)).toBeNull();
    });

    it('builds comparison sentences with 1/3 half-up rounding and >999 rule', () => {
      // 1/3 more: 400 vs 300 -> +33.333% -> 33% more
      const upThird = buildComparisonSummary(400, 300, false);
      expect(upThird.direction).toBe('more');
      expect(upThird.sentence).toBe('33% more than last month');

      // 2/3 more: 500 vs 300 -> +66.666% -> 67% more
      const upTwoThirds = buildComparisonSummary(500, 300, false);
      expect(upTwoThirds.direction).toBe('more');
      expect(upTwoThirds.sentence).toBe('67% more than last month');

      // 0.5% half-up: 201 vs 200 -> 0.5% -> 1% more
      const halfUp = buildComparisonSummary(201, 200, false);
      expect(halfUp.sentence).toBe('1% more than last month');

      // 1/3 less: 200 vs 300 -> -33.333% -> 33% less
      const downThird = buildComparisonSummary(200, 300, false);
      expect(downThird.direction).toBe('less');
      expect(downThird.sentence).toBe('33% less than last month');

      // Equal
      const same = buildComparisonSummary(500, 500, false);
      expect(same.direction).toBe('same');
      expect(same.sentence).toBe('Same as last month');

      // Previous 0
      const noPrev = buildComparisonSummary(500, 0, false);
      expect(noPrev.direction).toBe('no_previous');
      expect(noPrev.rawPercent).toBeNull();
      expect(noPrev.sentence).toBe('No spending last month');

      // Above 999% -> 999%+
      const huge = buildComparisonSummary(12000, 100, false);
      expect(huge.direction).toBe('more');
      expect(huge.percentDisplay).toBe('999%+');
      expect(huge.sentence).toBe('999%+ more than last month');
    });

    it('applies month-to-date label rule for ongoing month vs past month', () => {
      const ongoing = isMonthToDate('2026-12-01', '2026-12-06');
      expect(ongoing).toBe(true);
      const ongoingSummary = buildComparisonSummary(400, 300, ongoing);
      expect(ongoingSummary.monthToDateLabel).toBe('month to date');
      expect(ongoingSummary.comparisonNote).toBe(
        'Compared with the full last month.'
      );

      const past = isMonthToDate('2026-11-01', '2026-12-06');
      expect(past).toBe(false);
      const pastSummary = buildComparisonSummary(400, 300, past);
      expect(pastSummary.monthToDateLabel).toBeNull();
      expect(pastSummary.comparisonNote).toBeNull();
    });
  });
});
