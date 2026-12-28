/** Each icon is a symbol in public/skill-stickers.svg. */
export type Sticker = {
  label: string;
  icon:
    | "align-horizontal-spacing"
    | "text-bold-square"
    | "play-circle"
    | "window-frame"
    | "smartphone-2"
    | "widget-2"
    | "text-heading";
};

/**
 * What each skill changes about a design, written for someone who has never read
 * the skill. Skills that aren't listed show no stickers.
 */
export const STICKERS: Record<string, Sticker[]> = {
  "frontend-craft": [
    { label: "Balanced spacing", icon: "align-horizontal-spacing" },
    { label: "Consistent fonts", icon: "text-bold-square" },
    { label: "Subtle animations", icon: "play-circle" },
    { label: "Realistic mockups", icon: "window-frame" },
    { label: "Mobile optimization", icon: "smartphone-2" },
    { label: "Varied page layouts", icon: "widget-2" },
    { label: "No oversized headlines", icon: "text-heading" },
  ],
};
