export const metadata = { title: "CLI commands" };

export default function Commands() {
  return <>
    <p>Start a comparison with the command below. Your agent can call it directly, or you can type it yourself.</p>
    <pre>{`npx diffed-evals --skill frontend-design \\
  --prompt "Build a signup page for a neighborhood book club."`}</pre>
    <dl>
      <div><dt><code>--skill</code></dt><dd>The design Skill to use in one session. The published 0.1.0 package includes Frontend Design. Local 0.2.0 also accepts folders and public GitHub URLs.</dd></div>
      <div><dt><code>--prompt</code></dt><dd>The exact task to give both sessions. Put it in quotes.</dd></div>
      <div><dt><code>--json</code></dt><dd>Optional. Return progress, output paths and the comparison URL in a format your agent can read.</dd></div>
      <div><dt><code>--offline</code></dt><dd>Use scripted replies for a local test without sending a prompt to Claude.</dd></div>
      <div><dt><code>--no-open</code></dt><dd>Print the links without opening a browser.</dd></div>
    </dl>
    <h2 id="custom-skills">Custom Skills in local 0.2.0</h2>
    <p>Build from the Diffed checkout with Rust 1.91 or newer. The examples below use the resulting <code>diffed</code> binary. Bouncer comes built in.</p>
    <pre>{`cargo build --release --locked --manifest-path cli/Cargo.toml
export PATH="$PWD/cli/target/release:$PATH"

diffed --skill ./zine-style --prompt "Build a poster shop"
diffed inspect --skill ./zine-style --offline
diffed inspect --json --skill \\
  https://github.com/anthropics/skills/tree/main/skills/frontend-design`}</pre>
    <p><code>inspect</code> needs no Claude Code installation or login. GitHub sources require network access. Diffed resolves the commit and links to the exact file. Only <code>SKILL.md</code> is scanned and staged for custom Skills. Use a standalone UTF-8 file up to 256 KiB with a name and a single-line or multiline description. You can include a license, version, compatibility, argument hint and a flat <code>metadata</code> mapping. Hooks, tool permissions and dynamic instructions are unsupported. The bundled Skill also includes its license.</p>
    <p>Optionally pass <code>--reviewed-sha256</code> with the <code>SKILL.md</code> digest to stop if the file changes. The separate snapshot digest includes paths and executable flags. Neither digest grants approval.</p>
    <h2>Saved comparisons</h2>
    <p>Replace <code>RUN_ID</code> with the ID printed at the start of the run. Retry generates only the missing page.</p>
    <pre>{`npx diffed-evals view RUN_ID
npx diffed-evals verify RUN_ID
npx diffed-evals retry RUN_ID
npx diffed-evals stop RUN_ID`}</pre>
  </>;
}
