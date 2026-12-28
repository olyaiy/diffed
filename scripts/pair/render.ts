import { chromium } from "playwright";
import { writeFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { clean, fresh, probe, profile } from "./isolate";
import { settings, sha, type Attempt } from "./protocol";

export async function render(a: Attempt, html: string, out: string) {
  await fresh(async (dir) => {
    const binary = realpathSync(
      chromium
        .executablePath()
        .replace(
          /chromium-(\d+)\/.*$/,
          "chromium_headless_shell-$1/chrome-headless-shell-mac-arm64/chrome-headless-shell",
        ),
    );
    const policy = profile(dir, dirname(binary));
    probe(policy);
    const wrapper = join(dir, "launch");
    writeFileSync(
      wrapper,
      '#!/bin/sh\nexec /usr/bin/sandbox-exec -p "$POLICY" "$BINARY" "$@"\n',
      { mode: 0o700 },
    );
    const browser = await chromium.launchPersistentContext(dir + "/profile", {
      executablePath: wrapper,
      env: { ...clean(dir), POLICY: policy, BINARY: binary },
      timeout: 10000,
      args: ["--disable-dev-shm-usage"],
    });
    const watchdog = setTimeout(
      () => void browser.close().catch(() => {}),
      25000,
    );
    try {
      for (const [name, viewport] of Object.entries(settings.viewports)) {
        const page = await browser.newPage();
        await page.setViewportSize(viewport);
        await browser.setOffline(true);
        page.setDefaultTimeout(3500);
        let errors = 0,
          blocked = 0;
        page.on("pageerror", () => errors++);
        page.on("console", (m) => {
          if (m.type() === "error") errors++;
        });
        await page.route("**/*", (route) => {
          blocked++;
          return route.abort();
        });
        await page.setContent(
          `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">` +
            html.replace(/^<!doctype html>/i, ""),
        );
        await page.waitForTimeout(800);
        const png = await page.screenshot({ animations: "disabled" });
        writeFileSync(join(out, name + ".png"), png);
        a.hashes[name + ".png"] = sha(png);
        const body = () => page.locator("body").innerText();
        const before = await body();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        );
        const clicked = await page
          .getByRole("button", { name: "Replay event", exact: true })
          .click({ timeout: 1500 })
          .then(
            () => true,
            () => false,
          );
        await page.waitForTimeout(500);
        const after = await body();
        const interaction =
          clicked &&
          before.includes("Ready") &&
          !before.includes("200 OK") &&
          after.includes("200 OK");
        const install = before.includes("npm i -g hookbench"),
          example = before.includes("hookbench replay evt_42");
        a.checks[name] = {
          errors,
          blocked,
          overflow,
          interaction,
          install,
          example,
        };
        if (
          errors ||
          blocked ||
          overflow ||
          !interaction ||
          !install ||
          !example
        )
          a.issues.push(name + "-checks");
        await page.close();
      }
    } finally {
      clearTimeout(watchdog);
      await browser.close();
    }
  });
}
