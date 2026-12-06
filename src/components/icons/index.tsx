import React from 'react';
import Svg, { Path, SvgProps } from 'react-native-svg';
import { colors } from '@/theme';

export interface IconProps extends SvgProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

const DEFAULT_SIZE = 24;
const DEFAULT_COLOR = colors.text;
const DEFAULT_STROKE_WIDTH = 2;

/**
 * Neobrutalist Home icon.
 */
export const HomeIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z" />
  </Svg>
);

/**
 * Neobrutalist Receipt (Transact) icon.
 */
export const ReceiptIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 2v20l3-2 3 2 3-2 3 2 4-2V2l-4 2-3-2-3 2-3-2-3 2z" />
    <Path d="M8 8h8" />
    <Path d="M8 12h8" />
    <Path d="M8 16h5" />
  </Svg>
);

/**
 * Neobrutalist Flag (Goals) icon.
 */
export const FlagIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <Path d="M4 22v-7" />
  </Svg>
);

/**
 * Neobrutalist Chart (Insights) icon.
 */
export const ChartIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M3 3v18h18" />
    <Path d="M18 17V9" />
    <Path d="M13 17V5" />
    <Path d="M8 17v-3" />
  </Svg>
);

/**
 * Neobrutalist Plus (+) Add icon.
 */
export const PlusIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M12 5v14" />
    <Path d="M5 12h14" />
  </Svg>
);

/**
 * Neobrutalist Person (Profile / Settings) icon.
 */
export const PersonIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <Path d="M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
  </Svg>
);

/**
 * Neobrutalist Chevron-Left icon.
 */
export const ChevronLeftIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M15 18l-6-6 6-6" />
  </Svg>
);

/**
 * Neobrutalist Chevron-Right icon.
 */
export const ChevronRightIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M9 18l6-6-6-6" />
  </Svg>
);

/**
 * Neobrutalist Check icon.
 */
export const CheckIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M20 6L9 17l-5-5" />
  </Svg>
);

/**
 * Neobrutalist Warning icon.
 */
export const WarningIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <Path d="M12 9v4" />
    <Path d="M12 17h.01" />
  </Svg>
);

/**
 * Neobrutalist Download icon.
 */
export const DownloadIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <Path d="M7 10l5 5 5-5" />
    <Path d="M12 15V3" />
  </Svg>
);

/**
 * Standard 4-color Google G icon in SVG.
 */
export const GoogleIcon: React.FC<SvgProps & { size?: number }> = ({
  size = 20,
  ...props
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
    <Path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <Path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <Path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      fill="#FBBC05"
    />
    <Path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      fill="#EA4335"
    />
  </Svg>
);

/**
 * Mail / envelope icon.
 */
export const MailIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
    <Path d="M22 6l-10 7L2 6" />
  </Svg>
);

/**
 * Eye icon (show password).
 */
export const EyeIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <Path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
  </Svg>
);

/**
 * Eye off icon (hide password).
 */
export const EyeOffIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <Path d="M1 1l22 22" />
  </Svg>
);

/**
 * Plain back arrow icon.
 */
export const ArrowLeftIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M19 12H5" />
    <Path d="M12 19l-7-7 7-7" />
  </Svg>
);

/**
 * Upward arrow icon (spending increase indicator).
 */
export const ArrowUpIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M12 19V5" />
    <Path d="M5 12l7-7 7 7" />
  </Svg>
);

/**
 * Downward arrow icon (spending decrease indicator).
 */
export const ArrowDownIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M12 5v14" />
    <Path d="M19 12l-7 7-7-7" />
  </Svg>
);

/**
 * Hand-drawn squiggle underline SVG component.
 */
export interface SquiggleProps extends SvgProps {
  width?: number;
  height?: number;
  color?: string;
  strokeWidth?: number;
}

export const SquiggleUnderline: React.FC<SquiggleProps> = ({
  width = 140,
  height = 14,
  color = colors.border,
  strokeWidth = 3.5,
  ...props
}) => (
  <Svg
    width={width}
    height={height}
    viewBox="0 0 140 14"
    fill="none"
    accessible={false}
    {...props}
  >
    <Path
      d="M3 8 C 18 2, 34 13, 52 7 C 70 1, 86 13, 104 7 C 116 3, 126 10, 137 7"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

/**
 * Search (magnifying glass) icon.
 */
export const SearchIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z" />
    <Path d="M21 21l-4.35-4.35" />
  </Svg>
);

/**
 * Filter (sliders) icon.
 */
export const FilterIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 21v-7" />
    <Path d="M4 10V3" />
    <Path d="M12 21v-9" />
    <Path d="M12 8V3" />
    <Path d="M20 21v-5" />
    <Path d="M20 12V3" />
    <Path d="M1 14h6" />
    <Path d="M9 8h6" />
    <Path d="M17 16h6" />
  </Svg>
);

/**
 * Trash (delete) icon.
 */
export const TrashIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M3 6h18" />
    <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <Path d="M10 11v6" />
    <Path d="M14 11v6" />
  </Svg>
);

/**
 * X (close/remove) icon.
 */
export const XIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M18 6L6 18" />
    <Path d="M6 6l12 12" />
  </Svg>
);

/**
 * Utensils / cutlery icon.
 */
export const UtensilsIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" />
    <Path d="M15 11v11" />
    <Path d="M6 2v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V2" />
    <Path d="M8 11v11" />
  </Svg>
);

/**
 * Car / transport icon.
 */
export const CarIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M5 17h14v2a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-2H8v2a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-2z" />
    <Path d="M3 11l2-5h14l2 5v6H3v-6z" />
    <Path d="M7 14h.01" />
    <Path d="M17 14h.01" />
  </Svg>
);

/**
 * Shopping bag icon.
 */
export const ShoppingBagIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <Path d="M3 6h18" />
    <Path d="M16 10a4 4 0 0 1-8 0" />
  </Svg>
);

/**
 * Heart / health icon.
 */
export const HeartIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </Svg>
);

/**
 * Film / entertainment icon.
 */
export const FilmIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M2 4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4z" />
    <Path d="M7 2v20" />
    <Path d="M17 2v20" />
    <Path d="M2 12h20" />
    <Path d="M2 7h5" />
    <Path d="M2 17h5" />
    <Path d="M17 17h5" />
    <Path d="M17 7h5" />
  </Svg>
);

/**
 * Briefcase / salary / freelance icon.
 */
export const BriefcaseIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />
    <Path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
  </Svg>
);

/**
 * More horizontal (three dots) icon.
 */
export const MoreHorizontalIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M12 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" fill={color} />
    <Path d="M19 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" fill={color} />
    <Path d="M5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" fill={color} />
  </Svg>
);

/**
 * Calendar icon.
 */
export const CalendarIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M4 4h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
    <Path d="M16 2v4" />
    <Path d="M8 2v4" />
    <Path d="M2 10h20" />
  </Svg>
);

/**
 * Coffee / cup icon.
 */
export const CoffeeIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M18 8h1a4 4 0 0 1 0 8h-1" />
    <Path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
    <Path d="M6 1v3" />
    <Path d="M10 1v3" />
    <Path d="M14 1v3" />
  </Svg>
);

/**
 * Neobrutalist Info (i) icon.
 */
export const InfoIcon: React.FC<IconProps> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <Path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
    <Path d="M12 16v-4" />
    <Path d="M12 8h.01" />
  </Svg>
);

const IconFrame: React.FC<IconProps & { paths: readonly string[] }> = ({
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  paths,
  ...props
}) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    {paths.map((d, idx) => (
      <Path key={idx} d={d} />
    ))}
  </Svg>
);

const createCategorySvgIcon = (paths: readonly string[]): React.FC<IconProps> => {
  const Component: React.FC<IconProps> = (props) => <IconFrame paths={paths} {...props} />;
  return Component;
};

/** Laptop icon (seed: freelance). */
export const LaptopIcon = createCategorySvgIcon([
  'M4 5h16a1 1 0 0 1 1 1v10H3V6a1 1 0 0 1 1-1z',
  'M2 19h20',
]);

/** Gift icon (seed: gift). */
export const GiftIcon = createCategorySvgIcon([
  'M20 12v10H4V12',
  'M2 7h20v5H2z',
  'M12 22V7',
  'M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z',
  'M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
]);

/** Arrow-down-circle icon (seed: other income). */
export const ArrowDownCircleIcon = createCategorySvgIcon([
  'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  'M8 12l4 4 4-4',
  'M12 8v8',
]);

/** Bolt / utilities icon. */
export const BoltIcon = createCategorySvgIcon([
  'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
]);

/** Wallet icon. */
export const WalletIcon = createCategorySvgIcon([
  'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1',
  'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
]);

/** Star icon. */
export const StarIcon = createCategorySvgIcon([
  'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
]);

/** Plane / travel icon. */
export const PlaneIcon = createCategorySvgIcon([
  'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
]);

/** Book / education icon. */
export const BookIcon = createCategorySvgIcon([
  'M4 19.5A2.5 2.5 0 0 1 6.5 17H20',
  'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
]);

/** Paw / pets icon. */
export const PawIcon = createCategorySvgIcon([
  'M12 14c-2.5 0-4.5 2-4.5 4.2 0 1.4 1.1 2.3 2.5 2.3 1 0 1.5-.4 2-.4s1 .4 2 .4c1.4 0 2.5-.9 2.5-2.3C16.5 16 14.5 14 12 14z',
  'M7 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  'M17 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  'M10 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  'M14 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
]);

/** Tag icon. */
export const TagIcon = createCategorySvgIcon([
  'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z',
  'M7 7h.01',
]);

/** Repeat / subscription icon. */
export const RepeatIcon = createCategorySvgIcon([
  'M17 1l4 4-4 4',
  'M3 11V9a4 4 0 0 1 4-4h14',
  'M7 23l-4-4 4-4',
  'M21 13v2a4 4 0 0 1-4 4H3',
]);

/** Lock icon. */
export const LockIcon = createCategorySvgIcon([
  'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
  'M7 11V7a5 5 0 0 1 10 0v4',
]);

/** TV icon. */
export const TvIcon = createCategorySvgIcon([
  'M2 7h20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
  'M17 2l-5 5-5-5',
]);

/** Wifi / internet icon. */
export const WifiIcon = createCategorySvgIcon([
  'M5 12.55a11 11 0 0 1 14.08 0',
  'M1.42 9a16 16 0 0 1 21.16 0',
  'M8.53 16.11a6 6 0 0 1 6.95 0',
  'M12 20h.01',
]);

/** Palette / hobbies icon. */
export const PaletteIcon = createCategorySvgIcon([
  'M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A4.6 4.6 0 0 0 22 10.8C22 5.9 17.5 2 12 2z',
  'M7.5 11.5h.01',
  'M10.5 7.5h.01',
  'M15.5 8.5h.01',
]);

/** Dumbbell / fitness icon. */
export const DumbbellIcon = createCategorySvgIcon([
  'M6.5 6.5l11 11',
  'M21 21l-1-1',
  'M3 3l1 1',
  'M18 22l4-4',
  'M2 6l4-4',
  'M3 10l7-7',
  'M14 21l7-7',
]);

const CATEGORY_ICON_COMPONENTS: Record<string, React.FC<IconProps>> = {
  utensils: UtensilsIcon,
  food: UtensilsIcon,
  restaurant: UtensilsIcon,
  coffee: CoffeeIcon,
  cafe: CoffeeIcon,
  cup: CoffeeIcon,
  car: CarIcon,
  transport: CarIcon,
  transit: CarIcon,
  home: HomeIcon,
  rent: HomeIcon,
  housing: HomeIcon,
  receipt: ReceiptIcon,
  bills: ReceiptIcon,
  tag: TagIcon,
  'shopping-bag': ShoppingBagIcon,
  shopping: ShoppingBagIcon,
  bag: ShoppingBagIcon,
  cart: ShoppingBagIcon,
  basket: ShoppingBagIcon,
  heart: HeartIcon,
  health: HeartIcon,
  medical: HeartIcon,
  film: FilmIcon,
  entertainment: FilmIcon,
  movie: FilmIcon,
  briefcase: BriefcaseIcon,
  salary: BriefcaseIcon,
  work: BriefcaseIcon,
  laptop: LaptopIcon,
  freelance: LaptopIcon,
  gift: GiftIcon,
  'arrow-down-circle': ArrowDownCircleIcon,
  'more-horizontal': MoreHorizontalIcon,
  other: MoreHorizontalIcon,
  bolt: BoltIcon,
  wallet: WalletIcon,
  star: StarIcon,
  plane: PlaneIcon,
  book: BookIcon,
  paw: PawIcon,
  repeat: RepeatIcon,
  lock: LockIcon,
  tv: TvIcon,
  wifi: WifiIcon,
  palette: PaletteIcon,
  dumbbell: DumbbellIcon,
};

/**
 * Maps category icon name string to an SVG icon component, or returns null if not mapped.
 * Unknown icon names return null so callers fall back to the first letter of the category name.
 */
export function getCategoryIconComponent(iconName?: string): React.FC<IconProps> | null {
  if (!iconName) return null;
  const normalized = iconName.toLowerCase().trim();
  return CATEGORY_ICON_COMPONENTS[normalized] ?? null;
}

export interface CategoryIconProps extends IconProps {
  iconName?: string;
}

/**
 * Renders the mapped SVG icon for a category icon name, or null if unknown.
 */
export const CategoryIcon: React.FC<CategoryIconProps> = ({
  iconName,
  size = DEFAULT_SIZE,
  color = DEFAULT_COLOR,
  strokeWidth = DEFAULT_STROKE_WIDTH,
  ...props
}) => {
  if (!iconName) return null;
  switch (iconName.toLowerCase().trim()) {
    case 'utensils':
    case 'food':
    case 'restaurant':
      return <UtensilsIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'coffee':
    case 'cafe':
    case 'cup':
      return <CoffeeIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'car':
    case 'transport':
    case 'transit':
      return <CarIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'home':
    case 'rent':
    case 'housing':
      return <HomeIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'receipt':
    case 'bills':
      return <ReceiptIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'tag':
      return <TagIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'shopping-bag':
    case 'shopping':
    case 'bag':
    case 'cart':
    case 'basket':
      return <ShoppingBagIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'heart':
    case 'health':
    case 'medical':
      return <HeartIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'film':
    case 'entertainment':
    case 'movie':
      return <FilmIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'briefcase':
    case 'salary':
    case 'work':
      return <BriefcaseIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'laptop':
    case 'freelance':
      return <LaptopIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'gift':
      return <GiftIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'arrow-down-circle':
      return (
        <ArrowDownCircleIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />
      );
    case 'more-horizontal':
    case 'other':
      return <MoreHorizontalIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'bolt':
      return <BoltIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'wallet':
      return <WalletIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'star':
      return <StarIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'plane':
      return <PlaneIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'book':
      return <BookIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'paw':
      return <PawIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'repeat':
      return <RepeatIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'lock':
      return <LockIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'tv':
      return <TvIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'wifi':
      return <WifiIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'palette':
      return <PaletteIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    case 'dumbbell':
      return <DumbbellIcon size={size} color={color} strokeWidth={strokeWidth} {...props} />;
    default:
      return null;
  }
};
