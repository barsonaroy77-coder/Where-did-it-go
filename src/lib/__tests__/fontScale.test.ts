import React, { act } from 'react';
// @ts-ignore
import { createRoot } from 'test-renderer';
import * as ReactNative from 'react-native';
import { getLayoutMode, useLayoutMode, LayoutMode } from '../fontScale';

describe('fontScale.ts', () => {
  describe('getLayoutMode', () => {
    it('returns "normal" for fontScale below 1.3', () => {
      expect(getLayoutMode(0.8)).toBe('normal');
      expect(getLayoutMode(1.0)).toBe('normal');
      expect(getLayoutMode(1.29)).toBe('normal');
      expect(getLayoutMode(1.2999)).toBe('normal');
    });

    it('returns "normal" for invalid or missing fontScale values', () => {
      expect(getLayoutMode(NaN)).toBe('normal');
      // @ts-expect-error test invalid type
      expect(getLayoutMode(undefined)).toBe('normal');
    });

    it('returns "large" for fontScale between 1.3 and below 1.7', () => {
      expect(getLayoutMode(1.3)).toBe('large');
      expect(getLayoutMode(1.4)).toBe('large');
      expect(getLayoutMode(1.5)).toBe('large');
      expect(getLayoutMode(1.69)).toBe('large');
      expect(getLayoutMode(1.6999)).toBe('large');
    });

    it('returns "xlarge" for fontScale 1.7 and above', () => {
      expect(getLayoutMode(1.7)).toBe('xlarge');
      expect(getLayoutMode(1.85)).toBe('xlarge');
      expect(getLayoutMode(2.0)).toBe('xlarge');
      expect(getLayoutMode(2.5)).toBe('xlarge');
      expect(getLayoutMode(3.0)).toBe('xlarge');
    });
  });

  describe('useLayoutMode', () => {
    it('uses window dimensions fontScale to determine layout mode', () => {
      const spy = jest.spyOn(ReactNative.Dimensions, 'get');

      const testWithFontScale = (scale: number): LayoutMode | null => {
        let result: LayoutMode | null = null;
        const TestComponent = () => {
          result = useLayoutMode();
          return null;
        };

        spy.mockReturnValue({
          width: 390,
          height: 844,
          scale: 3,
          fontScale: scale,
        });

        const root = createRoot();
        act(() => {
          root.render(React.createElement(TestComponent));
        });
        act(() => {
          root.unmount();
        });
        return result;
      };

      expect(testWithFontScale(1.0)).toBe('normal');
      expect(testWithFontScale(1.4)).toBe('large');
      expect(testWithFontScale(2.0)).toBe('xlarge');

      spy.mockRestore();
    });
  });
});
