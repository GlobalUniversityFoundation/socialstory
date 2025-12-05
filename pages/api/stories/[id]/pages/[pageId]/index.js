import { query } from "@/lib/db";

export default async function handler(req, res) {
  const {
    query: { id, pageId },
    method,
  } = req;

  if (method === "DELETE") {
    // Get page index before deletion
    const pageRes = await query("SELECT page_index FROM pages WHERE id=$1 AND story_id=$2", [pageId, id]);
    if (pageRes.rows.length === 0) {
      return res.status(404).json({ error: "Page not found" });
    }
    const deletedIndex = pageRes.rows[0].page_index;

    // Delete the page
    await query("DELETE FROM pages WHERE id=$1 AND story_id=$2", [pageId, id]);

    // Reorder remaining pages
    await query(
      "UPDATE pages SET page_index = page_index - 1 WHERE story_id=$1 AND page_index > $2",
      [id, deletedIndex]
    );

    return res.status(200).json({ ok: true });
  }
  return res.status(405).end();
}

