import type { Style } from "./render-output";

export interface DiffRow {
  label: string;
  before: string;
  after: string;
  beforeSwatch?: string;
  afterSwatch?: string;
}

const fontName = { sans: "Sans", serif: "Serif", mono: "Monospace" } as const;
const layoutName = { center: "Centered column", left: "Left aligned", grid: "12-column grid" } as const;
const buttonName = { filled: "Filled, rounded", square: "Filled, square", underline: "Underlined link", pill: "Pill" } as const;

/** The rows of the "what it changes" table: only the tokens that differ. */
export function styleDiff(a: Style, b: Style): DiffRow[] {
  const rows: DiffRow[] = [];
  if (a.ground !== b.ground) rows.push({ label: "Ground", before: a.ground, after: b.ground, beforeSwatch: a.ground, afterSwatch: b.ground });
  if (a.accent !== b.accent) rows.push({ label: "Accent", before: a.accent, after: b.accent, beforeSwatch: a.accent, afterSwatch: b.accent });
  if (a.ink !== b.ink) rows.push({ label: "Ink", before: a.ink, after: b.ink, beforeSwatch: a.ink, afterSwatch: b.ink });
  if (a.font !== b.font) rows.push({ label: "Typeface", before: fontName[a.font], after: fontName[b.font] });
  if (a.headlineSize !== b.headlineSize || a.tracking !== b.tracking || a.uppercase !== b.uppercase)
    rows.push({
      label: "Headline",
      before: `${a.headlineSize}px, ${Math.round(a.tracking * 100)}% tracking`,
      after: `${b.headlineSize}px, ${Math.round(b.tracking * 100)}% tracking${b.uppercase ? ", uppercase" : ""}`,
    });
  if (a.layout !== b.layout) rows.push({ label: "Layout", before: layoutName[a.layout], after: layoutName[b.layout] });
  if (a.radius !== b.radius) rows.push({ label: "Corner radius", before: `${a.radius}px`, after: `${b.radius}px` });
  if (a.button !== b.button) rows.push({ label: "Buttons", before: buttonName[a.button], after: buttonName[b.button] });
  if (a.shadow !== b.shadow || a.rule !== b.rule)
    rows.push({
      label: "Separation",
      before: a.shadow ? "Shadows" : a.rule ? "1px rules" : "Space only",
      after: b.shadow ? "Shadows" : b.rule ? "1px rules" : "Space only",
    });
  return rows;
}
