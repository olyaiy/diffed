import type { HeroVariant } from "@/components/home-view";

/** Trial versions of how the cutting mat meets the page below it. */
export const TRIES: { slug: string; variant: HeroVariant; name: string; note: string }[] = [
  { slug: "1", variant: "desk", name: "1 · Mat on the paper", note: "The mat is an object with its own edges and shadow. The print hangs off the bottom." },
  { slug: "2a", variant: "ruled", name: "2a · One ruled surface", note: "The green fades out and the grid carries on down the page in ink." },
  { slug: "2b", variant: "dissolve", name: "2b · Breaks into squares", note: "The bottom edge drops away one grid cell at a time." },
  { slug: "2c", variant: "tail", name: "2c · Lines outlast the green", note: "The green fades first; the grid lines run on a little further, then fade too." },
];
