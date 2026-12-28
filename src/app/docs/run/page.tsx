export const metadata = { title: "Run a comparison" };

export default function Run() {
  return <>
    <p>From your terminal, give Diffed a Skill and a prompt. One command starts both sessions and opens the result.</p>
    <pre>{`diffed --skill frontend-design \\
  --prompt "Build a signup page for a neighborhood book club."`}</pre>
    <h2>Follow the progress</h2>
    <p>Here’s what the terminal could show while Claude builds the pages.</p>
    <pre>{`Without Skill     Complete       1m 24s
With Skill        Generating     1m 38s`}</pre>
    <p>Diffed runs locally. The two sessions can still incur model charges. The first version targets Claude and starts each page from scratch.</p>
  </>;
}
