import React from 'react';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Rect,
  SvgProps,
} from 'react-native-svg';
import { colors } from '@/theme';

export interface PennyProps extends SvgProps {
  width?: number;
  height?: number;
  pose?: 'wallet' | 'shrug';
}

/**
 * Penny Mascot Illustration in Neobrutalist style.
 *
 * Supports two poses:
 * - 'wallet' (default): Peeking out of a wallet with banknote and "?" tag.
 * - 'shrug': Standing with raised shrugging arms, unsure mouth, and "?" tag.
 */
export const Penny: React.FC<PennyProps> = ({
  width = 220,
  height = 165,
  pose = 'wallet',
  ...props
}) => {
  if (pose === 'shrug') {
    return (
      <Svg
        width={width}
        height={height}
        viewBox="0 0 200 160"
        fill="none"
        accessible={false}
        aria-hidden={true}
        {...props}
      >
        {/* Feet */}
        <Rect
          x="82"
          y="131"
          width="15"
          height="10"
          rx="5"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3"
        />
        <Rect
          x="103"
          y="131"
          width="15"
          height="10"
          rx="5"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3"
        />

        {/* Hard drop shadow under main coin */}
        <Circle cx="103" cy="87" r="46" fill={colors.border} />

        {/* Left Arm & Hand */}
        <Path
          d="M 64 89 Q 44 83 36 71"
          stroke={colors.border}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <Circle
          cx="35"
          cy="69"
          r="7"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3"
        />

        {/* Right Arm & Hand */}
        <Path
          d="M 136 89 Q 156 83 164 71"
          stroke={colors.border}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <Circle
          cx="165"
          cy="69"
          r="7"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3"
        />

        {/* Main Coin Face */}
        <Circle
          cx="100"
          cy="84"
          r="46"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3.5"
        />

        {/* Coin Inner Dashed Rim */}
        <Circle
          cx="100"
          cy="84"
          r="37"
          fill="none"
          stroke={colors.border}
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Quizzical Eyebrows */}
        <Path
          d="M 84 72 Q 89 69 95 73"
          stroke={colors.border}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 105 73 Q 111 69 116 72"
          stroke={colors.border}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Dot Eyes */}
        <Circle cx="89" cy="80" r="3.5" fill={colors.border} />
        <Circle cx="111" cy="80" r="3.5" fill={colors.border} />

        {/* Unsure Wavy Mouth */}
        <Path
          d="M 94 93 Q 97 96 100 93 Q 103 91 106 93"
          stroke={colors.border}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Floating Question Mark Tag at Top Right */}
        <Path d="M 134 52 L 130 58 L 138 55 Z" fill={colors.border} />
        <Rect
          x="132"
          y="32"
          width="24"
          height="24"
          rx="7"
          fill={colors.border}
          stroke={colors.border}
          strokeWidth="1.5"
        />
        <Path
          d="M 140 39.5 C 140 37.8 141.4 36.5 144 36.5 C 146.2 36.5 147.8 37.8 147.8 39.6 C 147.8 41.1 146.5 41.9 145.2 42.8 C 144.4 43.4 144 44.2 144 45.2 M 144 48 L 144.01 48"
          stroke={colors.white}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    );
  }
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 240 185"
      fill="none"
      accessible={false}
      aria-hidden={true}
      {...props}
    >
      {/* ==================================================================== */}
      {/* HARD SHADOW LAYER (Underlay)                                         */}
      {/* ==================================================================== */}
      {/* Wallet hard shadow offset */}
      <Rect
        x="32"
        y="88"
        width="180"
        height="88"
        rx="16"
        fill={colors.border}
      />

      {/* ==================================================================== */}
      {/* GREEN BANKNOTE (Behind wallet front, sticking out on top left)       */}
      {/* ==================================================================== */}
      <G transform="rotate(-9 42 62)">
        {/* Banknote hard shadow */}
        <Rect
          x="44"
          y="64"
          width="48"
          height="28"
          rx="4"
          fill={colors.border}
        />
        {/* Banknote body */}
        <Rect
          x="40"
          y="60"
          width="48"
          height="28"
          rx="4"
          fill="#16A34A"
          stroke={colors.border}
          strokeWidth="3.5"
        />
        {/* Banknote inner accent line & circle */}
        <Rect
          x="45"
          y="64"
          width="38"
          height="20"
          rx="2"
          fill="none"
          stroke="#15803D"
          strokeWidth="1.5"
        />
        <Circle cx="64" cy="74" r="4.5" fill="#15803D" />
      </G>

      {/* ==================================================================== */}
      {/* PENNY (Yellow Coin peeking out)                                      */}
      {/* ==================================================================== */}
      <G>
        {/* Coin drop shadow */}
        <Circle cx="123" cy="65" r="42" fill={colors.border} />

        {/* Coin main face */}
        <Circle
          cx="120"
          cy="62"
          r="42"
          fill={colors.accent}
          stroke={colors.border}
          strokeWidth="3.5"
        />

        {/* Coin inner dashed rim */}
        <Circle
          cx="120"
          cy="62"
          r="34"
          fill="none"
          stroke={colors.border}
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Eyes (solid black dots) */}
        <Circle cx="108" cy="58" r="3.5" fill={colors.border} />
        <Circle cx="132" cy="58" r="3.5" fill={colors.border} />

        {/* Smiling Mouth */}
        <Path
          d="M 114 67 Q 120 73 126 67"
          stroke={colors.border}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Question Mark Tag at Top Right of Coin */}
        {/* Tag speech tail */}
        <Path d="M 148 36 L 144 41 L 152 38 Z" fill={colors.border} />
        {/* Tag badge */}
        <Rect
          x="146"
          y="16"
          width="24"
          height="24"
          rx="7"
          fill={colors.border}
          stroke={colors.border}
          strokeWidth="1.5"
        />
        {/* White Question Mark vector inside badge */}
        <Path
          d="M 154 23.5 C 154 21.8 155.4 20.5 158 20.5 C 160.2 20.5 161.8 21.8 161.8 23.6 C 161.8 25.1 160.5 25.9 159.2 26.8 C 158.4 27.4 158 28.2 158 29.2 M 158 32 L 158.01 32"
          stroke={colors.white}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </G>

      {/* ==================================================================== */}
      {/* WALLET FRONT FACE                                                    */}
      {/* ==================================================================== */}
      <Rect
        x="28"
        y="84"
        width="180"
        height="88"
        rx="16"
        fill={colors.white}
        stroke={colors.border}
        strokeWidth="3.5"
      />

      {/* Wallet dotted stitch line near top rim */}
      <Line
        x1="38"
        y1="97"
        x2="198"
        y2="97"
        stroke={colors.border}
        strokeWidth="2"
        strokeDasharray="5 5"
      />

      {/* Wallet yellow clasp */}
      <Rect
        x="105"
        y="92"
        width="30"
        height="24"
        rx="6"
        fill={colors.accent}
        stroke={colors.border}
        strokeWidth="3"
      />
      {/* Clasp center rivet */}
      <Circle cx="120" cy="104" r="3" fill={colors.border} />

      {/* ==================================================================== */}
      {/* PENNY'S PAWS (Resting over top edge of the wallet)                   */}
      {/* ==================================================================== */}
      {/* Left Paw */}
      <Rect
        x="96"
        y="78"
        width="16"
        height="12"
        rx="6"
        fill={colors.accent}
        stroke={colors.border}
        strokeWidth="2.8"
      />
      {/* Right Paw */}
      <Rect
        x="128"
        y="78"
        width="16"
        height="12"
        rx="6"
        fill={colors.accent}
        stroke={colors.border}
        strokeWidth="2.8"
      />
    </Svg>
  );
};

export default Penny;
