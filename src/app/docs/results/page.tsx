export const metadata = { title: "Read the results" };

export default function Results() {
  return <>
    <p>Diffed opens both websites in one browser view. The left uses the prompt alone. The right uses the same prompt with the Skill.</p>
    <h2>Try both pages</h2>
    <p>For the book club example, compare the signup layouts. Published 0.1.0 blocks scripts and form submissions. Local 0.2.0 allows inline scripts in separate sandboxed frames unless you pass <code>--no-javascript</code>. Form submissions stay blocked. Can you find the form? Is it easy to use on a phone? Which version would you share with members?</p>
    <h2>Check what happened</h2>
    <p>If the agent skipped the Skill or a session failed, Diffed should tell you. A completed page with a broken form is still a useful result.</p>
    <p>In local 0.2.0, <code>view</code> and <code>verify</code> show the scan recorded at the time. Older runs say “unscanned.” Retry scans the saved instructions again and keeps the original decision for the reused page. A Skill scan says nothing about the safety of generated HTML.</p>
    <p>Diffed leaves the choice to you. A single comparison shows what happened on this run. The next run may look different.</p>
  </>;
}
