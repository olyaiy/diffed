import Link from "next/link";

export const metadata = { title: "Run with npx" };

export default function Prototype() {
  return <>
    <p>Use your usual Claude Code login to generate two websites. Diffed includes Frontend Design and loads it in just one session.</p>
    <p>These npm commands describe published 0.1.0. To scan your own Skill with Bouncer, use the <Link href="/docs/commands#custom-skills">local 0.2.0 build</Link>.</p>
    <h2>What you need</h2>
    <p>An Apple Silicon Mac, npm and native Claude Code 2.1.358. Live comparisons use your default Claude Max account and require usage credits to be off.</p>
    <h2>Check your login</h2>
    <pre>npx diffed-evals check</pre>
    <p>Accept the npm installation prompt on first use. This checks both sessions without sending a generation prompt. If signed out, run <code>claude auth login</code> and try again.</p>
    <h2>Generate both pages</h2>
    <p>In the same terminal, run the command below. It uses your included Claude allowance.</p>
    <pre>{`npx diffed-evals \\
  --skill frontend-design \\
  --prompt "Build a signup page for a neighborhood book club."`}</pre>
    <p>Watch both sessions in the terminal. When they finish, open either link individually or use the side-by-side view. To test with scripted replies instead, add <code>--offline</code> after <code>diffed-evals</code>.</p>
  </>;
}
