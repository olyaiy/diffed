export type BriefKind = "landing" | "pricing" | "dashboard" | "mobile" | "product";

export interface Brief {
  id: string;
  kind: BriefKind;
  number: string;
  title: string;
  short: string;
  prompt: string;
  /** Viewport the output is rendered at. */
  width: number;
  height: number;
}

export const briefs: Brief[] = [
  {
    id: "saas-landing",
    kind: "landing",
    number: "01",
    title: "SaaS landing page",
    short: "Landing",
    prompt:
      "Build a landing page for Acme, a deploy tool for small teams. Hero, three features, a pricing teaser and a footer. Make it feel trustworthy.",
    width: 1280,
    height: 900,
  },
  {
    id: "pricing",
    kind: "pricing",
    number: "02",
    title: "Pricing page",
    short: "Pricing",
    prompt:
      "Build a pricing page for Acme with three tiers, a monthly/annual toggle and a short comparison table.",
    width: 1280,
    height: 860,
  },
  {
    id: "dashboard",
    kind: "dashboard",
    number: "03",
    title: "Analytics dashboard",
    short: "Dashboard",
    prompt:
      "Build an analytics dashboard for Acme: sidebar, four stat tiles, one chart and a recent-deploys table.",
    width: 1280,
    height: 800,
  },
  {
    id: "mobile-onboarding",
    kind: "mobile",
    number: "04",
    title: "Mobile onboarding",
    short: "Mobile",
    prompt:
      "Build the first onboarding screen of the Acme mobile app at 390px wide: a welcome, one line of value and a primary action.",
    width: 390,
    height: 844,
  },
  {
    id: "product-page",
    kind: "product",
    number: "05",
    title: "Product page",
    short: "Product",
    prompt:
      "Build a product page for a wooden chair: gallery, name, price, two variants, add to cart and three reviews.",
    width: 1280,
    height: 820,
  },
];

export function getBrief(id: string): Brief | undefined {
  return briefs.find((b) => b.id === id);
}
