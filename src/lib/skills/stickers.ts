type Entry = {
  label: string;
  /** A symbol in public/skill-stickers.svg. */
  icon: string;
  color: "yellow" | "orange" | "blue" | "green";
};

/**
 * Every sticker there is. A sticker looks and reads the same on each skill that
 * has it, so skills can be grouped by them. Before adding one, check whether an
 * existing sticker already says it.
 */
const STICKERS = {
  "realistic-mockups": { label: "Realistic mockups", icon: "window-frame", color: "green" },
  "varied-layouts": { label: "Varied page layouts", icon: "widget-2", color: "orange" },
  "balanced-spacing": { label: "Balanced spacing", icon: "align-horizontal-spacing", color: "yellow" },
  "consistent-fonts": { label: "Consistent fonts", icon: "text-bold-square", color: "orange" },
  "distinctive-fonts": { label: "Distinctive fonts", icon: "text-square-2", color: "yellow" },
  "consistent-icons": { label: "Consistent icons", icon: "star-circle", color: "blue" },
  "fewer-gradients": { label: "Fewer gradients", icon: "palette-round", color: "orange" },
  "clearer-wording": { label: "Clearer wording", icon: "pen-2", color: "green" },
  "subtle-animations": { label: "Subtle animations", icon: "play-circle", color: "blue" },
  "scroll-animations": { label: "Scroll animations", icon: "mouse-minimalistic", color: "blue" },
  "mobile-optimization": { label: "Mobile optimization", icon: "smartphone-2", color: "yellow" },
  "accessibility-checks": { label: "Accessibility checks", icon: "accessibility", color: "blue" },
  "performance-optimization": { label: "Performance optimization", icon: "speedometer-max", color: "orange" },
  "design-reviews": { label: "Design reviews", icon: "clipboard-check", color: "orange" },
  "compare-options": { label: "Compare design options", icon: "posts-carousel-horizontal", color: "green" },
  "interactive-prototypes": { label: "Interactive prototypes", icon: "cursor-square", color: "blue" },
  "slide-decks": { label: "Slide decks", icon: "presentation-graph", color: "yellow" },
  "animated-videos": { label: "Animated videos", icon: "clapperboard-play", color: "green" },
} satisfies Record<string, Entry>;

type StickerId = keyof typeof STICKERS;

/**
 * Up to five stickers per skill, the most telling first. The text finishes the
 * sentence "This skill emphasizes …" in the note shown on hover, and is written
 * for someone who has never read the skill.
 */
const BY_SKILL: Record<string, Partial<Record<StickerId, string>>> = {
  "frontend-craft": {
    "realistic-mockups": "product screens with believable names and numbers instead of gray boxes.",
    "varied-layouts": "giving each section its own idea instead of repeating rows of three cards.",
    "balanced-spacing": "gaps that look planned, so nothing feels cramped or empty.",
    "consistent-fonts": "one set of fonts and sizes, used the same way down the whole page.",
    "subtle-animations": "quiet movement, like content settling into place, with nothing flashy.",
  },
  "frontend-design": {
    "distinctive-fonts": "fonts picked for your project, not the usual defaults.",
    "varied-layouts": "a layout planned around your subject instead of rows of matching cards.",
    "subtle-animations": "one well-planned moment of movement instead of effects on everything.",
    "clearer-wording": "plain words and buttons that say what they do, like “Save changes”.",
  },
  impeccable: {
    "design-reviews": "scoring a design and pointing out what to fix.",
    "accessibility-checks": "checking that people with disabilities can use the page.",
    "mobile-optimization": "adapting a design to phones and other screen sizes.",
    "clearer-wording": "rewriting confusing text, labels and error messages.",
    "performance-optimization": "finding what makes a page slow and fixing it.",
  },
  unslop: {
    "balanced-spacing": "fixing gaps first, so everything lines up and equal things match.",
    "consistent-icons": "swapping emoji for simple icons from one matching set.",
    "fewer-gradients": "removing the purple gradients and glows that make a page look AI-made.",
    "clearer-wording": "calm, specific text with no hype or exclamation marks.",
    "subtle-animations": "keeping movement that explains something and removing endless loops.",
  },
  "oil-ui": {
    "compare-options": "showing three design directions side by side when you ask for them.",
    "design-reviews": "checking real screenshots of the page and fixing what looks off.",
    "scroll-animations": "landing pages that tell their story as you scroll.",
    "mobile-optimization": "layouts and buttons that work on small screens.",
  },
  "huashu-design": {
    "compare-options": "making three real drafts for you to choose from before finishing one.",
    "interactive-prototypes": "clickable app and website mockups you can try in a browser.",
    "slide-decks": "presentations designed as slides, not as web pages.",
    "animated-videos": "product videos and animations you can export as MP4 or GIF.",
    "design-reviews": "scoring a design and explaining what works and what doesn’t.",
  },
};

export type Sticker = Entry & { id: string; emphasizes: string };

/** The stickers for one skill, or none if it has no list yet. */
export function stickersFor(skillId: string): Sticker[] {
  return Object.entries(BY_SKILL[skillId] ?? {}).map(([id, emphasizes]) => ({
    ...STICKERS[id as StickerId],
    id,
    emphasizes,
  }));
}
