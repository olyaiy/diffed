export const metadata = { title: "Read the results" };

export default function Results() {
  return <>
    <p>Diffed opens both websites in one browser view. The left uses the prompt alone. The right uses the same prompt with the Skill.</p>
    <h2>Try both pages</h2>
    <p>For the book club example, try signing up on each page. Can you find the form? Is it easy to use on a phone? Which version would you share with members?</p>
    <h2>Check what happened</h2>
    <p>If the agent skipped the Skill or a session failed, Diffed should tell you. A completed page with a broken form is still a useful result.</p>
    <p>Diffed leaves the choice to you. A single comparison shows what happened on this run. The next run may look different.</p>
  </>;
}
