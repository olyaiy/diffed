/** Each icon is a symbol in public/skill-stickers.svg. */
export type Sticker = {
  label: string;
  /** Finishes the sentence "This skill emphasizes …" in the note shown on hover. */
  emphasizes: string;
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
    {
      label: "Balanced spacing",
      emphasizes: "gaps that look planned, so nothing feels cramped or empty.",
      icon: "align-horizontal-spacing",
    },
    {
      label: "Consistent fonts",
      emphasizes: "one set of fonts and sizes, used the same way down the whole page.",
      icon: "text-bold-square",
    },
    {
      label: "Subtle animations",
      emphasizes: "quiet movement, like content settling into place, with nothing flashy.",
      icon: "play-circle",
    },
    {
      label: "Realistic mockups",
      emphasizes: "product screens with believable names and numbers instead of gray boxes.",
      icon: "window-frame",
    },
    {
      label: "Mobile optimization",
      emphasizes: "a real phone layout, checked with screenshots, not a squeezed desktop page.",
      icon: "smartphone-2",
    },
    {
      label: "Varied page layouts",
      emphasizes: "giving each section its own idea instead of repeating rows of three cards.",
      icon: "widget-2",
    },
    {
      label: "No oversized headlines",
      emphasizes: "medium-size headlines instead of giant, heavy text.",
      icon: "text-heading",
    },
  ],
};
