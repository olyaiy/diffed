export interface Brief {
  id: string;
  number: string;
  title: string;
  short: string;
  prompt: string;
  /** Viewport the output is shown at. */
  width: number;
  height: number;
}

/** Every brief is a desktop web page, shown at the same 1600 × 1138 frame. */
const W = 1600;
const H = 1138;

export const briefs: Brief[] = [
  {
    id: "ai-landing",
    number: "01",
    title: "AI product landing page",
    short: "AI product",
    prompt:
      "Build the landing page for an AI product that answers questions over a team's data. Nav, hero with one primary action, and a row of customer logos.",
    width: W,
    height: H,
  },
  {
    id: "fintech",
    number: "02",
    title: "Fintech landing page",
    short: "Fintech",
    prompt:
      "Build the landing page for a money app for small businesses. Make it feel calm and trustworthy: nav, hero, one primary action, social proof.",
    width: W,
    height: H,
  },
  {
    id: "productivity",
    number: "03",
    title: "Productivity tool landing page",
    short: "Productivity",
    prompt:
      "Build the landing page for a planning tool that turns team goals into weekly work. Nav, hero, a demo button and customer logos.",
    width: W,
    height: H,
  },
  {
    id: "devtools",
    number: "04",
    title: "Security & dev tool landing page",
    short: "Dev tools",
    prompt:
      "Build the landing page for a security product for engineering teams. Nav, a hero that says what it stops, a free-trial button and logos.",
    width: W,
    height: H,
  },
];

export function getBrief(id: string): Brief | undefined {
  return briefs.find((b) => b.id === id);
}
