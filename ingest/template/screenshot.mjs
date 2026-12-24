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
  await page.waitForTimeout(3000); // let entrance animations settle; some designs take over two seconds
  await page.screenshot({ path: out, type: "jpeg", quality: 85 });
  if (full) {
    // Scroll down a screen at a time so sections that appear on scroll are shown,
    // then back to the top so a sticky header sits where it belongs.
    // Jump instead of gliding: with smooth scrolling still running, a sticky
    // header gets caught halfway down the picture.
    await page.evaluate(async (step) => {
      document.documentElement.style.scrollBehavior = "auto";
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo({ top: y, behavior: "instant" });
        await new Promise((r) => setTimeout(r, 250));
      }
      window.scrollTo({ top: 0, behavior: "instant" });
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
