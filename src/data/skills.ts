import type { Style } from "@/lib/render-output";

export type Category = "Layout" | "Typography" | "Theme" | "Style";

export interface Skill {
  id: string;
  name: string;
  author: string;
  category: Category;
  version: string;
  updated: string;
  description: string;
  votes: number;
  /** Rating lift over the 1,500 baseline, per brief id. */
  lift: Record<string, number>;
  style: Style;
}

/** The no-skill run. Every skill is a diff against this. */
export const baselineStyle: Style = {
  ground: "#ffffff",
  surface: "#ffffff",
  ink: "#111111",
  muted: "#dddddd",
  line: "#e5e5e5",
  accent: "#2563eb",
  accentInk: "#ffffff",
  font: "sans",
  radius: 6,
  layout: "center",
  button: "filled",
  headlineSize: 44,
  tracking: -0.01,
  uppercase: false,
  shadow: true,
  rule: false,
};

export const skills: Skill[] = [
  {
    id: "swiss-grid",
    name: "swiss-grid",
    author: "Mara Lindqvist",
    category: "Layout",
    version: "1.4",
    updated: "6 days ago",
    description:
      "Puts every page on a 12-column grid with a visible baseline, swaps centered heroes for left-aligned editorial blocks, and replaces rounded buttons with square ones in a single accent.",
    votes: 2140,
    lift: { "saas-landing": 141, pricing: 120, dashboard: 96, "mobile-onboarding": 52, "product-page": 106 },
    style: {
      ground: "#f4f1ea",
      surface: "#f4f1ea",
      ink: "#1a1a1a",
      muted: "#c9c3b6",
      line: "#1a1a1a",
      accent: "#e4572e",
      accentInk: "#1a1a1a",
      font: "sans",
      radius: 0,
      layout: "grid",
      button: "square",
      headlineSize: 64,
      tracking: -0.035,
      uppercase: false,
      shadow: false,
      rule: true,
    },
  },
  {
    id: "terminal-dark",
    name: "terminal-dark",
    author: "Jun Kaneko",
    category: "Theme",
    version: "2.3",
    updated: "12 days ago",
    description:
      "Near-black ground, a single green signal color, monospace for anything that looks like output. Strong on dashboards and dev-tool landings; makes product pages look like a terminal.",
    votes: 1902,
    lift: { "saas-landing": 118, pricing: 82, dashboard: 164, "mobile-onboarding": 33, "product-page": -57 },
    style: {
      ground: "#0d0f12",
      surface: "#121419",
      ink: "#d6dee8",
      muted: "#2a2f36",
      line: "#2a2f36",
      accent: "#3ddc84",
      accentInk: "#0d0f12",
      font: "mono",
      radius: 0,
      layout: "left",
      button: "square",
      headlineSize: 40,
      tracking: 0,
      uppercase: false,
      shadow: false,
      rule: true,
    },
  },
  {
    id: "editorial-type",
    name: "editorial-type",
    author: "Priya Natarajan",
    category: "Typography",
    version: "1.2",
    updated: "3 weeks ago",
    description:
      "Replaces the sans headline with a serif at display size, sets body on a measure of about 65 characters, and turns buttons into underlined links.",
    votes: 1655,
    lift: { "saas-landing": 71, pricing: 44, dashboard: 12, "mobile-onboarding": 48, "product-page": 122 },
    style: {
      ground: "#fffdf8",
      surface: "#fffdf8",
      ink: "#1a1a1a",
      muted: "#e6e1d6",
      line: "#1a1a1a",
      accent: "#1a1a1a",
      accentInk: "#fffdf8",
      font: "serif",
      radius: 0,
      layout: "left",
      button: "underline",
      headlineSize: 60,
      tracking: -0.02,
      uppercase: false,
      shadow: false,
      rule: true,
    },
  },
  {
    id: "soft-saas",
    name: "soft-saas",
    author: "Tomas Reyes",
    category: "Style",
    version: "3.0",
    updated: "2 days ago",
    description:
      "Pale tinted ground, white cards, big radii and one saturated blue. The default look of a thousand startups, done carefully.",
    votes: 1311,
    lift: { "saas-landing": 40, pricing: 31, dashboard: 22, "mobile-onboarding": 104, "product-page": 18 },
    style: {
      ground: "#eef3ff",
      surface: "#ffffff",
      ink: "#1b2a4a",
      muted: "#cdd9f7",
      line: "#e1e8fa",
      accent: "#3b6cf6",
      accentInk: "#ffffff",
      font: "sans",
      radius: 14,
      layout: "center",
      button: "pill",
      headlineSize: 48,
      tracking: -0.02,
      uppercase: false,
      shadow: false,
      rule: false,
    },
  },
  {
    id: "brutalist-landing",
    name: "brutalist-landing",
    author: "Ola Berg",
    category: "Style",
    version: "2.0",
    updated: "5 weeks ago",
    description:
      "Black ground, white type, one acid accent, no radius, no shadow. Headlines go to uppercase and fill the width. Strong on landing pages, weak on dashboards.",
    votes: 1208,
    lift: { "saas-landing": 118, pricing: 26, dashboard: -163, "mobile-onboarding": -41, "product-page": 70 },
    style: {
      ground: "#111111",
      surface: "#111111",
      ink: "#ffffff",
      muted: "#3a3a3a",
      line: "#ffffff",
      accent: "#f5e600",
      accentInk: "#111111",
      font: "sans",
      radius: 0,
      layout: "left",
      button: "underline",
      headlineSize: 96,
      tracking: -0.05,
      uppercase: true,
      shadow: false,
      rule: true,
    },
  },
  {
    id: "warm-minimal",
    name: "warm-minimal",
    author: "Noor Haddad",
    category: "Style",
    version: "1.0",
    updated: "8 days ago",
    description:
      "Warm off-white, one terracotta accent, generous whitespace and medium weights. Quiet rather than loud.",
    votes: 1044,
    lift: { "saas-landing": 31, pricing: -4, dashboard: 8, "mobile-onboarding": 71, "product-page": 98 },
    style: {
      ground: "#fbf7f2",
      surface: "#ffffff",
      ink: "#3a2e26",
      muted: "#e8ded4",
      line: "#eadfd3",
      accent: "#c47a4a",
      accentInk: "#ffffff",
      font: "sans",
      radius: 10,
      layout: "center",
      button: "pill",
      headlineSize: 44,
      tracking: -0.01,
      uppercase: false,
      shadow: false,
      rule: false,
    },
  },
  {
    id: "mono-spec",
    name: "mono-spec",
    author: "Ingrid Vos",
    category: "Typography",
    version: "0.9",
    updated: "4 weeks ago",
    description:
      "Everything in monospace, uppercase labels, hairline grid. Reads like a spec sheet.",
    votes: 812,
    lift: { "saas-landing": -38, pricing: 12, dashboard: 58, "mobile-onboarding": -22, "product-page": -10 },
    style: {
      ground: "#ffffff",
      surface: "#ffffff",
      ink: "#111111",
      muted: "#dddddd",
      line: "#111111",
      accent: "#111111",
      accentInk: "#ffffff",
      font: "mono",
      radius: 0,
      layout: "grid",
      button: "square",
      headlineSize: 36,
      tracking: 0.02,
      uppercase: true,
      shadow: false,
      rule: true,
    },
  },
  {
    id: "dark-saas",
    name: "dark-saas",
    author: "Felix Obi",
    category: "Theme",
    version: "1.6",
    updated: "9 days ago",
    description:
      "Near-black with raised surfaces instead of shadows, white primary button, tight tracking on display text.",
    votes: 990,
    lift: { "saas-landing": -45, pricing: 90, dashboard: 74, "mobile-onboarding": 12, "product-page": -30 },
    style: {
      ground: "#0b0c0e",
      surface: "#121316",
      ink: "#f3f3f1",
      muted: "#34363b",
      line: "#2b2d32",
      accent: "#f3f3f1",
      accentInk: "#0b0c0e",
      font: "sans",
      radius: 8,
      layout: "left",
      button: "filled",
      headlineSize: 56,
      tracking: -0.035,
      uppercase: false,
      shadow: false,
      rule: false,
    },
  },
  {
    id: "playful-brand",
    name: "playful-brand",
    author: "Sam Okafor",
    category: "Style",
    version: "1.1",
    updated: "2 weeks ago",
    description:
      "Peach ground, chunky rounded buttons, a tilted square as the only decoration. Friendly without emoji.",
    votes: 720,
    lift: { "saas-landing": -52, pricing: -20, dashboard: -88, "mobile-onboarding": 96, "product-page": 40 },
    style: {
      ground: "#fff4e6",
      surface: "#ffffff",
      ink: "#3b2a14",
      muted: "#f2d9bd",
      line: "#f2d9bd",
      accent: "#f2994a",
      accentInk: "#3b2a14",
      font: "sans",
      radius: 18,
      layout: "center",
      button: "pill",
      headlineSize: 52,
      tracking: -0.02,
      uppercase: false,
      shadow: false,
      rule: false,
    },
  },
];

export const BASE_RATING = 1500;

export function getSkill(id: string): Skill | undefined {
  return skills.find((s) => s.id === id);
}

export function ratingFor(skill: Skill, briefId: string): number {
  return BASE_RATING + (skill.lift[briefId] ?? 0);
}

export function overallRating(skill: Skill): number {
  const lifts = Object.values(skill.lift);
  const mean = lifts.reduce((a, b) => a + b, 0) / lifts.length;
  return Math.round(BASE_RATING + mean);
}

export function skillsForBrief(briefId: string): Skill[] {
  return [...skills].sort((a, b) => ratingFor(b, briefId) - ratingFor(a, briefId));
}

export function skillsByOverall(): Skill[] {
  return [...skills].sort((a, b) => overallRating(b) - overallRating(a));
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatLift(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0";
}
