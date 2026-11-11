import { CuttingMat } from "@/components/cutting-mat";

export const metadata = { title: "Cutting mat — Diffed", robots: { index: false } };

/** The hero ground on its own, for looking at while designing it. Not linked from anywhere. */
export default function MatPreview() {
  return (
    <main className="mat relative min-h-screen overflow-hidden">
      <CuttingMat />
    </main>
  );
}
