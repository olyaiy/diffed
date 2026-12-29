import Link from "next/link";

export const metadata = { title: "Run a comparison" };

export default function Run() {
  return <>
    <p>From your terminal, give Diffed a Skill and a prompt. One command starts both sessions and opens the result.</p>
    <pre>{`npx diffed-evals --skill frontend-design \\
  --prompt "Build a signup page for a neighborhood book club."`}</pre>
    <h2>Try a local Skill</h2>
    <p>With the <Link href="/docs/commands#custom-skills">local 0.2.0 build</Link>, one command also works for a folder or public GitHub URL.</p>
    <pre>{`diffed --skill ./zine-style --prompt "Build a poster shop"`}</pre>
    <p>Before either session starts, Bouncer scans the exact files Diffed will stage. Pass continues. Info also continues and shows the findings. For custom Skills, only <code>SKILL.md</code> is included. Other files in the folder are ignored.</p>
    <p>For Review, read the file at the path or commit shown. Type <code>yes</code> only if you want to proceed with that snapshot for this run. Pressing Enter stops. Block, an incomplete check or hidden Review findings require you to resolve the issue first.</p>
    <h2>Follow the progress</h2>
    <p>Here’s what the terminal could show while Claude builds the pages.</p>
    <pre>{`Without Skill     Complete       1m 24s
With Skill        Generating     1m 38s`}</pre>
    <p>Diffed runs locally. Both sessions use your included Claude Max allowance. Run <code>npx diffed-evals check</code> to verify your setup before generating.</p>
  </>;
}
