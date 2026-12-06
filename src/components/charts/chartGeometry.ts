/**
 * Pure geometry helpers for LineChart and GroupedBarChart.
 * Pixel geometry may use floating point; all monetary values remain integers.
 */

export interface ChartPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LineChartGeometryPoint {
  index: number;
  x: number;
  y: number;
  value: number;
  isLast: boolean;
  isNegative: boolean;
}

export interface LineChartGeometry {
  points: LineChartGeometryPoint[];
  polylinePoints: string;
  zeroY: number | null;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
}

const DEFAULT_LINE_PADDING: ChartPadding = {
  top: 14,
  right: 16,
  bottom: 26,
  left: 16,
};

/**
 * Computes pixel coordinates for LineChart points and optional zero baseline.
 * Safely handles empty arrays, single point, all-zero, all-equal, negative-only,
 * mixed signs, and huge values without NaN or divide-by-zero.
 */
export function computeLineChartGeometry(
  values: readonly number[],
  width: number,
  height: number,
  padding: Partial<ChartPadding> = {}
): LineChartGeometry {
  const pad: ChartPadding = { ...DEFAULT_LINE_PADDING, ...padding };
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;

  const plotLeft = pad.left;
  const plotRight = Math.max(plotLeft, safeWidth - pad.right);
  const plotTop = pad.top;
  const plotBottom = Math.max(plotTop, safeHeight - pad.bottom);

  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  if (values.length === 0 || safeWidth <= 0 || safeHeight <= 0) {
    return {
      points: [],
      polylinePoints: '',
      zeroY: null,
      plotLeft,
      plotRight,
      plotTop,
      plotBottom,
    };
  }

  const sanitized = values.map((v) => (Number.isFinite(v) ? v : 0));
  const hasNegative = sanitized.some((v) => v < 0);

  let rawMin = sanitized[0];
  let rawMax = sanitized[0];
  for (let i = 1; i < sanitized.length; i++) {
    if (sanitized[i] < rawMin) rawMin = sanitized[i];
    if (sanitized[i] > rawMax) rawMax = sanitized[i];
  }

  // When any value is negative, include 0 in the domain so a horizontal 0 baseline
  // can always be drawn inside the plot area.
  const domainMin = hasNegative ? Math.min(0, rawMin) : rawMin;
  const domainMax = hasNegative ? Math.max(0, rawMax) : rawMax;

  // Divide by 2 before subtracting so extreme values (e.g. +MAX_AMOUNT and -MAX_AMOUNT)
  // stay well within finite precision without overflow.
  const halfSpan = domainMax / 2 - domainMin / 2;

  const mapY = (val: number): number => {
    if (halfSpan <= 0 || !Number.isFinite(halfSpan)) {
      return plotTop + plotHeight / 2;
    }
    const ratio = (domainMax / 2 - val / 2) / halfSpan;
    const clampedRatio = Math.min(1, Math.max(0, ratio));
    return plotTop + clampedRatio * plotHeight;
  };

  const zeroY = hasNegative ? mapY(0) : null;
  const count = sanitized.length;

  const points: LineChartGeometryPoint[] = sanitized.map((value, index) => {
    const x =
      count === 1
        ? plotLeft + plotWidth / 2
        : plotLeft + (index / (count - 1)) * plotWidth;
    const y = mapY(value);

    return {
      index,
      x,
      y,
      value,
      isLast: index === count - 1,
      isNegative: value < 0,
    };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  return {
    points,
    polylinePoints,
    zeroY,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
  };
}

export interface GroupedBarInput {
  income: number;
  spent: number;
}

export interface GroupedBarGeometryItem {
  index: number;
  slotX: number;
  slotWidth: number;
  centerX: number;
  barWidth: number;
  incomeX: number;
  incomeY: number;
  incomeHeight: number;
  spentX: number;
  spentY: number;
  spentHeight: number;
  baselineY: number;
}

export interface GroupedBarGeometry {
  items: GroupedBarGeometryItem[];
  baselineY: number;
  maxValue: number;
}

const DEFAULT_GROUPED_BAR_PADDING: ChartPadding = {
  top: 12,
  right: 8,
  bottom: 24,
  left: 8,
};

/**
 * Computes pixel coordinates for GroupedBarChart (income left, spent right per month).
 * Safely handles empty arrays, single month, all-zero, equal values, and huge values
 * without NaN or divide-by-zero.
 */
export function computeGroupedBarGeometry(
  entries: readonly GroupedBarInput[],
  width: number,
  height: number,
  padding: Partial<ChartPadding> = {}
): GroupedBarGeometry {
  const pad: ChartPadding = { ...DEFAULT_GROUPED_BAR_PADDING, ...padding };
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;

  const plotLeft = pad.left;
  const plotRight = Math.max(plotLeft, safeWidth - pad.right);
  const plotTop = pad.top;
  const baselineY = Math.max(plotTop, safeHeight - pad.bottom);

  const plotWidth = plotRight - plotLeft;
  const maxBarHeight = baselineY - plotTop;

  if (entries.length === 0 || safeWidth <= 0 || safeHeight <= 0) {
    return {
      items: [],
      baselineY,
      maxValue: 0,
    };
  }

  let maxValue = 0;
  for (const entry of entries) {
    const inc = Number.isFinite(entry.income) && entry.income > 0 ? entry.income : 0;
    const sp = Number.isFinite(entry.spent) && entry.spent > 0 ? entry.spent : 0;
    if (inc > maxValue) maxValue = inc;
    if (sp > maxValue) maxValue = sp;
  }

  const count = entries.length;
  const slotWidth = plotWidth / count;
  const innerGap = Math.max(2, Math.min(4, slotWidth * 0.08));
  const maxPairWidth = Math.max(4, slotWidth - Math.max(4, slotWidth * 0.2));
  const barWidth = Math.min(18, Math.max(2, (maxPairWidth - innerGap) / 2));
  const pairWidth = barWidth * 2 + innerGap;

  const calcBarHeight = (value: number): number => {
    if (maxValue <= 0 || value <= 0 || maxBarHeight <= 0) {
      return 0;
    }
    const rawHeight = (value / maxValue) * maxBarHeight;
    return Math.min(maxBarHeight, Math.max(4, rawHeight));
  };

  const items: GroupedBarGeometryItem[] = entries.map((entry, index) => {
    const inc = Number.isFinite(entry.income) && entry.income > 0 ? entry.income : 0;
    const sp = Number.isFinite(entry.spent) && entry.spent > 0 ? entry.spent : 0;

    const slotX = plotLeft + index * slotWidth;
    const centerX = slotX + slotWidth / 2;
    const pairLeft = centerX - pairWidth / 2;

    const incomeHeight = calcBarHeight(inc);
    const spentHeight = calcBarHeight(sp);

    const incomeX = pairLeft;
    const spentX = pairLeft + barWidth + innerGap;

    return {
      index,
      slotX,
      slotWidth,
      centerX,
      barWidth,
      incomeX,
      incomeY: baselineY - incomeHeight,
      incomeHeight,
      spentX,
      spentY: baselineY - spentHeight,
      spentHeight,
      baselineY,
    };
  });

  return {
    items,
    baselineY,
    maxValue,
  };
}
