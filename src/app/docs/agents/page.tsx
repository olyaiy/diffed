import Link from "next/link";

export const metadata = { title: "Use your own agent" };

export default function Agents() {
  return <>
    <p>Ask your coding agent to compare a Skill. You supply the prompt and the Skill name. Diffed handles both runs.</p>
    <h2>What you’d ask</h2>
    <blockquote>Use Diffed to test Frontend Design. Build a signup page for a neighborhood book club. Show me the two websites side by side.</blockquote>
    <h2>What your agent does</h2>
    <p>Your agent calls Diffed once. Diffed starts two fresh sessions of the same coding agent. Neither gets your project files or chat history.</p>
    <p>Both get the same prompt, model, tools and limits. Only one gets Frontend Design and a request to use it.</p>
    <h2>What you see</h2>
    <p>Follow each session’s progress. When both finish, Diffed opens the websites together in your browser. You decide which you prefer.</p>
    <p>Prefer the terminal? You can <Link href="/docs/run">run the same comparison yourself</Link>.</p>
  </>;
}
