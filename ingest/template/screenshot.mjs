// node screenshot.mjs <index.html> <out.jpg> <width> <height> [full.jpg]
// out.jpg is the first screen. full.jpg, when given, is the whole page.
import { chromium } from "playwright";

const [html, out, width, height, full] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(new URL(`file://${html}`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600); // let entrance animations settle
  await page.screenshot({ path: out, type: "jpeg", quality: 85 });
  if (full) {
    // Scroll down a screen at a time so sections that appear on scroll are shown,
    // then back to the top so a sticky header sits where it belongs.
    await page.evaluate(async (step) => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 250));
      }
      window.scrollTo(0, 0);
    }, Math.round(Number(height) * 0.8));
    await page.waitForTimeout(800);
    await page.screenshot({ path: full, type: "jpeg", quality: 75, fullPage: true });
  }
  if (errors.length) {
    console.error(`The design threw while rendering:\n${errors.join("\n")}`);
    process.exit(2);
  }
} finally {
  await browser.close();
}
