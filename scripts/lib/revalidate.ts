/** Tell the running site its cached data is stale. Skips quietly when SITE_URL is unset. */
export async function revalidateSite(): Promise<void> {
  const site = process.env.SITE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!site || !secret) {
    console.log("SITE_URL or REVALIDATE_SECRET not set; skipped revalidating the site.");
    return;
  }
  const res = await fetch(`${site.replace(/\/$/, "")}/api/revalidate`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!res.ok) throw new Error(`Revalidate failed: ${res.status} ${await res.text()}`);
  console.log(`Revalidated ${site}`);
}
