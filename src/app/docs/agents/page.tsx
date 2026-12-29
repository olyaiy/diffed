import Link from "next/link";

export const metadata = { title: "Use your own agent" };

export default function Agents() {
  return <>
    <p>Ask your coding agent to compare a Skill. You supply the prompt and the Skill name. Diffed handles both runs.</p>
    <h2>What you’d ask</h2>
    <blockquote>Use Diffed to test Frontend Design. Build a signup page for a neighborhood book club. Show me the two websites side by side.</blockquote>
    <h2>What your agent does</h2>
    <p>Your agent can run <code>npx --yes diffed-evals@0.1.0</code> with <code>--skill frontend-design</code>, your quoted <code>--prompt</code> and <code>--json</code>. Diffed starts two fresh sessions of the same coding agent. Neither gets your project files or chat history.</p>
    <p>Both get the same prompt, model, tools and limits. Only one gets Frontend Design and a request to use it.</p>
    <h2>When a Skill needs review</h2>
    <p>The <Link href="/docs/commands#custom-skills">local 0.2.0 build</Link> returns a <code>security</code> event before session setup. An agent can inspect a file without using your account.</p>
    <pre>{`diffed inspect --skill ./zine-style --json`}</pre>
    <p>On <code>review_required</code>, the agent should show the rule, location and pinned source, then stop. The developer can inspect the exact file and run the pinned comparison in a terminal. Agents must never supply a confirmation or treat a hash as permission.</p>
    <p>A <code>blocked</code>, <code>incomplete</code> or <code>pin_mismatch</code> result also stops both sessions. Read the final <code>error.reason</code> and fix the source or input before trying again.</p>
    <h2>What you see</h2>
    <p>Follow each session’s progress. When both finish, your agent can share the local links returned by Diffed. You decide which you prefer.</p>
    <p>Prefer the terminal? You can <Link href="/docs/run">run the same comparison yourself</Link>.</p>
  </>;
}
