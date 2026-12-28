import Link from "next/link";
import { runFileUrl } from "@/db/queries";
import { Comparison } from "./examples";

export default function Docs() {
  return (
    <>
      <p>Diffed lets your coding agent build two websites from one prompt and show them side by side. Only one uses the design Skill you want to test.</p>

      <h2>One prompt, two designs</h2>
      <p>We asked Claude to design a landing page for a company card that matches payments to receipts. Both sessions got the same prompt. Only one got the design instructions from Huashu Design.</p>
      <Comparison
        plain={runFileUrl("bc9860d7d72850ff", "poster.jpg")}
        skill={runFileUrl("6e8b0f69875e6fab", "poster.jpg")}
      />
      <details>
        <summary>Read the exact prompt</summary>
        <blockquote>Design and build a landing page for a fintech product: a business account and corporate card for small companies (5–50 people). Every card payment is matched to its receipt and categorized automatically, so month-end bookkeeping takes minutes instead of days. Name the product yourself and write all the copy.{"\n\n"}One self-contained index.html: all CSS and JavaScript inline, Google Fonts allowed, no other external requests. Shown in a 1600×1138 desktop frame; keep it responsive.{"\n\n"}Save it as index.html in the current folder. Nobody is available to answer questions, so make every decision yourself and finish the page.</blockquote>
      </details>
      <h2>What would you ship?</h2>
      <p>The matchbook plays on the word “match.” The stack of receipts shows what the card helps you manage. Which one makes the product easier to understand?</p>
      <p>One pair shows two possibilities. Claude can make a different page each time, so we need repeated trials to tell whether a Skill helps consistently.</p>
      <h2>Where to start</h2>
      <p>Preview how to <Link href="/docs/agents">ask your agent</Link> or <Link href="/docs/run">run one command yourself</Link>. The <Link href="/docs/prototype">offline prototype</Link> is available today.</p>
    </>
  );
}
