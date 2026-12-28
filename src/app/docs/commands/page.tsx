export const metadata = { title: "CLI commands" };

export default function Commands() {
  return <>
    <p>The proposed CLI has one command. Your agent can call it directly, or you can type it yourself.</p>
    <pre>{`diffed --skill frontend-design \\
  --prompt "Build a signup page for a neighborhood book club."`}</pre>
    <dl>
      <div><dt><code>--skill</code></dt><dd>The design Skill to use in one session. The first supported Skill is Frontend Design.</dd></div>
      <div><dt><code>--prompt</code></dt><dd>The exact task to give both sessions. Put it in quotes.</dd></div>
      <div><dt><code>--json</code></dt><dd>Optional. Return progress, output paths and the comparison URL in a format your agent can read.</dd></div>
    </dl>
  </>;
}
