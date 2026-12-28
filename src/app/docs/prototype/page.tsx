export const metadata = { title: "Try the prototype" };

export default function Prototype() {
  return <>
    <p>Run Diffed on your Mac without spending API credits. The offline test uses scripted replies so you can check the setup before asking Claude to design anything.</p>
    <h2>1. Prepare your Mac</h2>
    <p>You’ll need an Apple Silicon Mac, Node 22 and a Diffed checkout. From the project directory, install the dependencies and Chromium.</p>
    <pre>{`npm ci
npx playwright install chromium --only-shell`}</pre>
    <h2>2. Add the test Skill</h2>
    <p>Save both files from <a href="https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design">this version of Frontend Design</a> in a folder named <code>frontend-design</code>. The runner checks the contents before starting.</p>
    <pre>npm run pair -- --skill ./frontend-design</pre>
    <h2>3. Check the output</h2>
    <p>Look for <code>control ok</code> and <code>treatment ok</code> in either order. Open the printed manifest path. Only the treatment should record <code>Skill.request</code> and <code>Skill.success</code>.</p>
    <p>The two sets of screenshots should look identical. The test exercises the real Skill tool and browser, but it can’t tell you which design is better.</p>
    <h2>What about live generation?</h2>
    <p>The prototype targets Opus 4.6 through the Claude Agent SDK. It requires an Anthropic API key and explicit budget approval. Live generation remains unverified.</p>
  </>;
}
