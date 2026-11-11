export type Font = "sans" | "serif" | "mono";
export type Layout = "center" | "left" | "grid";
export type ButtonStyle = "filled" | "square" | "underline" | "pill";

/**
 * The visual tokens a skill changes. Shown on a skill page as a diff
 * against the plain run.
 */
export interface Style {
  ground: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  font: Font;
  radius: number;
  layout: Layout;
  button: ButtonStyle;
  headlineSize: number;
  tracking: number;
  uppercase: boolean;
  shadow: boolean;
  /** Draw 1px rules between sections instead of relying on space. */
  rule: boolean;
}
