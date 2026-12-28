import type { Metadata } from "next";
import { Guide } from "./guide";
import "./guide.css";

export const metadata: Metadata = {
  title: { default: "How Diffed works · Diffed Docs", template: "%s · Diffed Docs" },
  robots: { index: false },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <Guide>{children}</Guide>;
}
