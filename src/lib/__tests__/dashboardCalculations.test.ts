import {
  calculateSavingsRate,
  getDeficitDisplayMessage,
  getGoalCardState,
  formatPercentage,
} from '../calculations';
import { calculateFilledSegments } from '../../components/SegmentedProgress';
import {
  buildChartCaption,
  buildChartAccessibilityLabel,
  resolveBarValueLabel,
  BarChartItem,
} from '../../components/charts';

describe('Dashboard Calculations & Helpers', () => {
  describe('savings-rate rule', () => {
    it('returns null when income is 0', () => {
      expect(calculateSavingsRate(0, 500)).toBeNull();
      expect(calculateSavingsRate(0, 0)).toBeNull();
    });

    it('returns null when saved is 0 or negative', () => {
      expect(calculateSavingsRate(1000, 0)).toBeNull();
      expect(calculateSavingsRate(1000, -200)).toBeNull();
    });

    it('returns percentage when income > 0 and saved > 0', () => {
      // 500 saved out of 1000 income -> 50%
      expect(calculateSavingsRate(1000, 500)).toBe(50);
      // 687 out of 1000 -> 69% (rounded)
      expect(calculateSavingsRate(1000, 687)).toBe(69);
    });

    it('handles saved above income correctly', () => {
      // e.g. 1200 saved out of 1000 income -> 120%
      expect(calculateSavingsRate(1000, 1200)).toBe(120);
    });
  });

  describe('negative-month message', () => {
    it('appears only when saved < 0 and never contains the word "debt"', () => {
      const msg = getDeficitDisplayMessage(-120000, 2, '$');
      expect(msg).toBe('Spent $1200.00 more than earned.');
      expect(msg?.toLowerCase()).not.toContain('debt');

      // Zero and positive: returns null
      expect(getDeficitDisplayMessage(0, 2, '$')).toBeNull();
      expect(getDeficitDisplayMessage(50000, 2, '$')).toBeNull();
    });
  });

  describe('segment filling', () => {
    it('fills correct number of segments for 0, 79, 80, 100, above 100 percent and negative saved', () => {
      // 0%: 0 segments
      expect(calculateFilledSegments(0.0)).toBe(0);
      expect(getGoalCardState(0, 1000).filledSegments).toBe(0);

      // 79%: 7 segments (floor(0.79 * 10) = 7)
      expect(calculateFilledSegments(0.79)).toBe(7);
      expect(getGoalCardState(790, 1000).filledSegments).toBe(7);

      // 80%: 8 segments (floor(0.80 * 10) = 8)
      expect(calculateFilledSegments(0.80)).toBe(8);
      expect(getGoalCardState(800, 1000).filledSegments).toBe(8);

      // 100%: 10 segments
      expect(calculateFilledSegments(1.0)).toBe(10);
      expect(getGoalCardState(1000, 1000).filledSegments).toBe(10);

      // Above 100%: clamped to 1.0 -> 10 segments
      expect(calculateFilledSegments(1.25)).toBe(10);
      expect(getGoalCardState(1250, 1000).filledSegments).toBe(10);

      // Negative saved: 0 segments, "0% reached"
      expect(calculateFilledSegments(-0.5)).toBe(0);
      const negState = getGoalCardState(-500, 1000);
      expect(negState.filledSegments).toBe(0);
      expect(negState.percentText).toBe('0% reached');
    });

    it('shows "Goal reached" when saved >= target and "N% reached" when saved < target', () => {
      const reachedState = getGoalCardState(1000, 1000);
      expect(reachedState.isGoalReached).toBe(true);
      expect(reachedState.statusChipText).toBe('Goal reached');

      const overReachedState = getGoalCardState(1500, 1000);
      expect(overReachedState.isGoalReached).toBe(true);
      expect(overReachedState.statusChipText).toBe('Goal reached');

      const inProgressState = getGoalCardState(800, 1000);
      expect(inProgressState.isGoalReached).toBe(false);
      expect(inProgressState.statusChipText).toBe('80% reached');
    });
  });

  describe('chart caption and accessibility text builder', () => {
    const mockItems: BarChartItem[] = [
      { date: '2026-11-22', dayInitial: 'S', dayName: 'Sunday', amount: 4500 },
      { date: '2026-11-23', dayInitial: 'M', dayName: 'Monday', amount: 3000 },
      { date: '2026-11-24', dayInitial: 'T', dayName: 'Tuesday', amount: 6500 },
      { date: '2026-11-25', dayInitial: 'W', dayName: 'Wednesday', amount: 2000 },
      { date: '2026-11-26', dayInitial: 'T', dayName: 'Thursday', amount: 11000 },
      { date: '2026-11-27', dayInitial: 'F', dayName: 'Friday', amount: 14200 },
      { date: '2026-11-28', dayInitial: 'S', dayName: 'Saturday', amount: 3800 },
    ];

    it('builds visible caption with total and highest day', () => {
      // Total = 45+30+65+20+110+142+38 = 450.00. Highest = Friday 142.00
      const caption = buildChartCaption(mockItems, 'USD', 2);
      expect(caption).toBe('Total $450.00, highest day Friday $142.00');
    });

    it('builds chart caption as "No spending in these days" when all days are 0', () => {
      const zeroItems = mockItems.map((i) => ({ ...i, amount: 0 }));
      expect(buildChartCaption(zeroItems, 'USD', 2)).toBe('No spending in these days');
    });

    it('builds accessibility text listing all 7 days and amounts', () => {
      const a11y = buildChartAccessibilityLabel(mockItems, 'USD', 2);
      expect(a11y).toContain('Daily spending last 7 days:');
      expect(a11y).toContain('Sunday $45.00');
      expect(a11y).toContain('Monday $30.00');
      expect(a11y).toContain('Friday $142.00');
    });
  });

  describe('percentage formatter (formatPercentage)', () => {
    it('formats 0, 10, 999, 1000, 11776 correctly with "999%+" rule', () => {
      expect(formatPercentage(0)).toBe('0%');
      expect(formatPercentage(10)).toBe('10%');
      expect(formatPercentage(999)).toBe('999%');
      expect(formatPercentage(1000)).toBe('999%+');
      expect(formatPercentage(11776)).toBe('999%+');
    });

    it('formats Spent sub-card caption with 999%+ rule', () => {
      expect(`${formatPercentage(10)} of income`).toBe('10% of income');
      expect(`${formatPercentage(999)} of income`).toBe('999% of income');
      expect(`${formatPercentage(1000)} of income`).toBe('999%+ of income');
      expect(`${formatPercentage(11776)} of income`).toBe('999%+ of income');
    });

    it('formats "% of income saved" chip with 999%+ rule', () => {
      expect(`${formatPercentage(50)} of income saved`).toBe('50% of income saved');
      expect(`${formatPercentage(999)} of income saved`).toBe('999% of income saved');
      expect(`${formatPercentage(1000)} of income saved`).toBe('999%+ of income saved');
      expect(`${formatPercentage(11776)} of income saved`).toBe('999%+ of income saved');
    });
  });

  describe('Bar chart value label clamping and alignment', () => {
    it('right-aligns and clamps label when bar is near right edge', () => {
      // Last bar on 320px chart width: barX = 282, barWidth = 30
      const layout = resolveBarValueLabel(14200, 2, 'USD', 282, 30, 320);
      expect(layout.textAnchor).toBe('end');
      expect(layout.x).toBeLessThanOrEqual(316); // inside [4, 316]
      expect(layout.x).toBeGreaterThan(250);
    });

    it('left-aligns and clamps label when bar is near left edge', () => {
      // First bar on 320px chart width: barX = 6, barWidth = 30
      const layout = resolveBarValueLabel(14200, 2, 'USD', 6, 30, 320);
      expect(layout.textAnchor).toBe('start');
      expect(layout.x).toBeGreaterThanOrEqual(4);
    });

    it('middle-aligns label when bar is in the middle', () => {
      // Middle bar: barX = 140, barWidth = 30 (centerX = 155)
      const layout = resolveBarValueLabel(14200, 2, 'USD', 140, 30, 320);
      expect(layout.textAnchor).toBe('middle');
      expect(layout.x).toBe(155);
      expect(layout.text).toBe('$142.00');
    });

    it('shows amount without decimals at narrow widths if full text does not fit', () => {
      // Narrow width = 200, large amount 14250 (142.50)
      const layout = resolveBarValueLabel(14250, 2, 'USD', 170, 26, 200);
      expect(layout.text).toBe('$142');
      expect(layout.textAnchor).toBe('end');
      expect(layout.x).toBeLessThanOrEqual(196);
    });
  });
});
