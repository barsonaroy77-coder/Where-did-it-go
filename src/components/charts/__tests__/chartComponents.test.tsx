import React, { act, useState } from 'react';
import { createRoot, TestInstance } from 'test-renderer';
import { LineChart } from '../LineChart';
import { GroupedBarChart } from '../GroupedBarChart';
import { HorizontalBarList } from '../HorizontalBarList';
import { CategoryChartItem, MonthlyChartPoint } from '../chartText';

const sampleMonths: MonthlyChartPoint[] = [
  { month: '2026-10-01', income: 10000, spent: 4000, saved: 6000 },
  { month: '2026-11-01', income: 5000, spent: 8000, saved: -3000 },
  {
    month: '2026-12-01',
    income: 12000,
    spent: 10000,
    saved: 2000,
    isMonthToDate: true,
  },
];

const sampleCategories: CategoryChartItem[] = [
  {
    categoryId: 'c1',
    name: 'Food',
    icon: 'utensils',
    color: '#FFE600',
    amount: 6000,
    percent: 60,
  },
  {
    categoryId: 'c2',
    name: 'Bills',
    icon: 'receipt',
    color: '#38BDF8',
    amount: 4000,
    percent: 40,
  },
];

function findByTestID(container: TestInstance, testID: string): TestInstance[] {
  return container.queryAll((inst) => inst.props.testID === testID, {
    matchDeepestOnly: true,
  });
}

function pressInstance(inst: TestInstance): void {
  const direct = inst.props.onPress as (() => void) | undefined;
  if (typeof direct === 'function') {
    direct();
    return;
  }
  let fiber = inst.unstable_fiber?.return ?? null;
  while (fiber) {
    const maybeOnPress = (
      fiber.memoizedProps as { onPress?: () => void } | null | undefined
    )?.onPress;
    if (typeof maybeOnPress === 'function') {
      maybeOnPress();
      return;
    }
    fiber = fiber.return;
  }
  throw new Error('Could not find onPress handler on instance');
}

describe('Chart Components rendering, Show numbers toggle, and memoization', () => {
  it('renders LineChart, GroupedBarChart, and HorizontalBarList and toggles Show numbers tables', () => {
    const root = createRoot();

    act(() => {
      root.render(
        <>
          <LineChart
            items={sampleMonths}
            currencyCode="USD"
            currencyDecimals={2}
            width={300}
            testID="line-chart"
          />
          <GroupedBarChart
            items={sampleMonths}
            currencyCode="USD"
            currencyDecimals={2}
            width={300}
            testID="grouped-chart"
          />
          <HorizontalBarList
            items={sampleCategories}
            currencyCode="USD"
            currencyDecimals={2}
            monthName="December"
            testID="hbar-chart"
          />
        </>
      );
    });

    // Initially tables are collapsed
    expect(findByTestID(root.container, 'line-chart-table')).toHaveLength(0);
    expect(findByTestID(root.container, 'grouped-chart-table')).toHaveLength(0);
    expect(findByTestID(root.container, 'hbar-chart-table')).toHaveLength(0);

    // Toggle LineChart "Show numbers"
    const [lineToggle] = findByTestID(root.container, 'line-chart-toggle');
    expect(lineToggle).toBeDefined();
    act(() => {
      pressInstance(lineToggle);
    });
    expect(findByTestID(root.container, 'line-chart-table')).toHaveLength(1);
    expect(findByTestID(root.container, 'grouped-chart-table')).toHaveLength(0);

    // Toggle GroupedBarChart "Show numbers"
    const [groupedToggle] = findByTestID(root.container, 'grouped-chart-toggle');
    expect(groupedToggle).toBeDefined();
    act(() => {
      pressInstance(groupedToggle);
    });
    expect(findByTestID(root.container, 'grouped-chart-table')).toHaveLength(1);

    // Toggle HorizontalBarList "Show numbers"
    const [hbarToggle] = findByTestID(root.container, 'hbar-chart-toggle');
    expect(hbarToggle).toBeDefined();
    act(() => {
      pressInstance(hbarToggle);
    });
    expect(findByTestID(root.container, 'hbar-chart-table')).toHaveLength(1);

    act(() => {
      root.unmount();
    });
  });

  it('memoizes charts so unrelated parent state updates do not re-render them', () => {
    let setUnrelated: React.Dispatch<React.SetStateAction<number>> | null = null;
    let wrapperRenders = 0;

    const TrackedParent: React.FC = () => {
      const [unrelatedCount, setCount] = useState(0);
      setUnrelated = setCount;
      wrapperRenders++;

      return (
        <>
          <LineChart
            items={sampleMonths}
            currencyCode="USD"
            currencyDecimals={2}
            width={300}
            testID="memo-line"
          />
          <GroupedBarChart
            items={sampleMonths}
            currencyCode="USD"
            currencyDecimals={2}
            width={300}
            testID="memo-grouped"
          />
          <HorizontalBarList
            items={sampleCategories}
            currencyCode="USD"
            currencyDecimals={2}
            monthName="December"
            testID="memo-hbar"
          />
          {unrelatedCount > 0 ? null : null}
        </>
      );
    };

    const root = createRoot();
    act(() => {
      root.render(<TrackedParent />);
    });

    const lineBefore = findByTestID(root.container, 'memo-line')[0]?.toJSON();
    const groupedBefore = findByTestID(root.container, 'memo-grouped')[0]?.toJSON();
    const hbarBefore = findByTestID(root.container, 'memo-hbar')[0]?.toJSON();

    act(() => {
      setUnrelated?.(1);
    });

    expect(wrapperRenders).toBe(2);
    expect(findByTestID(root.container, 'memo-line')[0]?.toJSON()).toEqual(lineBefore);
    expect(findByTestID(root.container, 'memo-grouped')[0]?.toJSON()).toEqual(groupedBefore);
    expect(findByTestID(root.container, 'memo-hbar')[0]?.toJSON()).toEqual(hbarBefore);

    act(() => {
      root.unmount();
    });
  });
});
