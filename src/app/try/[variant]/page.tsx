import { notFound } from "next/navigation";
import { HomeView, type HeroVariant } from "@/components/home-view";
import { TRIES } from "../tries";

export const metadata = { robots: { index: false } };

export function generateStaticParams() {
  return TRIES.map((t) => ({ variant: t.slug }));
}

/** The home page with one of the trial mat edges, for comparing. Not linked from the site. */
export default async function TryPage({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const found = TRIES.find((t) => t.slug === variant);
  if (!found) notFound();
  return <HomeView variant={found.variant as HeroVariant} />;
}
