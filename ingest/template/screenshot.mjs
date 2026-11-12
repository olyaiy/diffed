// node screenshot.mjs <index.html> <out.jpg> <width> <height>
import { chromium } from "playwright";

const [html, out, width, height] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(new URL(`file://${html}`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600); // let entrance animations settle
  await page.screenshot({ path: out, type: "jpeg", quality: 85 });
  if (errors.length) {
    console.error(`The design threw while rendering:\n${errors.join("\n")}`);
    process.exit(2);
  }
} finally {
  await browser.close();
}
