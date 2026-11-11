import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/db/queries";

/**
 * Called by the scripts after they write, so cached pages pick up new data.
 * POST with `Authorization: Bearer <REVALIDATE_SECRET>`.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  revalidateTag(CATALOG_TAG, "max");
  return Response.json({ revalidated: CATALOG_TAG });
}
