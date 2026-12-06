# Design Notes

- Base design: dashboard_positive_month and dashboard_negative_month_warning (one screen, two states).
- From the playful variant take only the category breakdown strip and the section title "Where Did It Go Today?".
- These HTML files are visual references only. Rebuild in React Native with the tokens in src/theme and existing components. Do not use Tailwind, web fonts, backdrop blur, or glass effects.
- Never show invented metrics (budget velocity, savings velocity, pace estimates, Boost, auto-deposit). Only computed values.
- Negative month message: "Spent X more than earned." Never use the words debt, deficit alert or safe zone.
- Goal progress = max(0, monthly saved) / target, bar clamped to 0..100%, actual saved shown even if negative or above target.
- Format money with the account currency and decimals, never a hardcoded "$" or ".00".
- Minimum text size 12px; support larger text sizes.
- Tabs: Home, Transactions, center Add button, Goals, Insights. The header profile circle opens Settings.
- Icons: a small SVG icon set via react-native-svg.
- No Personal/Business tabs, no account balances.
- Negative month: ONE message only ("Spent X more than earned.") under the hero amount. No second red banner, no "!!!" marks, no daily limit.
- Goal progress uses a 10-segment bar; a negative month shows 0% and the real (negative) saved amount.

## Large text rules

Support system font scaling gracefully at fontScale 1.3, 1.7, and 2.0:
- Use `useLayoutMode()` from `src/lib/fontScale.ts` returning `'normal'` (<1.3), `'large'` (1.3 to <1.7), or `'xlarge'` (>=1.7).
- Text containers use `minHeight`, never fixed `height`. Text elements allow `flexShrink: 1` and wrap. Never use `numberOfLines={1}` on important text, except big amounts which use `adjustsFontSizeToFit` with a sensible `minimumFontScale`.
- In 'large' and 'xlarge' modes, rows with 2 or 3 items stack or wrap (e.g. Income/Spent sub-cards, totals strip, filter chips, goal and category rows, Welcome chips).
- Cap scaling (`maxFontSizeMultiplier={1.3}`) ONLY for tab bar labels, keypad digits, small badges, chips, and the header tagline. Tab bar and keys must grow with `minHeight` so they stay tappable (at least 48dp). Everything else (body text, list rows, form labels, button labels) must scale fully.
- In 'xlarge' mode, hide only the decorative header tagline and stack the header (title on one line that shrinks, then sync chip and profile button below).
- Bottom sheets, date picker, and Add screen content scroll inside a `ScrollView` with maximum height; Apply, Save, and Close buttons stay reachable and never covered by keyboard or tab bar. The keypad screen scrolls content above while keypad and Save stay pinned.
- Illustrations scale with width but never push buttons off screen; tilted stickers must not overlap tappable controls.

