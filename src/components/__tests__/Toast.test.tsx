import React, { act, useEffect } from 'react';
// @ts-ignore
import { createRoot } from 'test-renderer';
import { ToastProvider, useToast } from '../Toast';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
    },
    useSharedValue: (init: unknown) => ({ value: init }),
    useAnimatedStyle: () => ({}),
    withTiming: (toValue: unknown, _config: unknown, callback?: (finished?: boolean) => void) => {
      callback?.(true);
      return toValue;
    },
    withSpring: (toValue: unknown) => toValue,
    runOnJS: (fn: (...args: unknown[]) => void) => fn,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('ToastProvider mount and render stability', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('mounts child exactly once and render count does not grow when only toast changes', () => {
    let mountCount = 0;
    let renderCount = 0;
    let toastHandle: { showToast: (msg: string) => void } | null = null;

    const ChildWithCounter: React.FC = () => {
      renderCount++;
      const { showToast } = useToast();

      useEffect(() => {
        mountCount++;
      }, []);

      toastHandle = { showToast };
      return null;
    };

    const root = createRoot();

    act(() => {
      root.render(
        <ToastProvider>
          <ChildWithCounter />
        </ToastProvider>
      );
    });

    expect(mountCount).toBe(1);
    expect(renderCount).toBe(1);

    // Call showToast multiple times
    act(() => {
      toastHandle?.showToast('Toast message 1');
    });

    expect(mountCount).toBe(1);
    expect(renderCount).toBe(1);

    act(() => {
      toastHandle?.showToast('Toast message 2');
    });

    expect(mountCount).toBe(1);
    expect(renderCount).toBe(1);

    act(() => {
      toastHandle?.showToast('Toast message 3');
    });

    // Assert that mountCount is exactly 1 and renderCount did not grow
    expect(mountCount).toBe(1);
    expect(renderCount).toBe(1);

    // Let the auto-dismiss timer expire inside act
    act(() => {
      jest.advanceTimersByTime(5000);
    });

    // Even after dismissal, child mount count is 1 and render count does not grow
    expect(mountCount).toBe(1);
    expect(renderCount).toBe(1);

    act(() => {
      root.unmount();
    });
  });
});
