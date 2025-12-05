import { query } from "@/lib/db";

export default async function handler(req, res) {
  const {
    query: { id },
    method,
  } = req;

  if (method === "GET") {
    // mark viewed
    await query("UPDATE stories SET is_viewed=true WHERE id=$1", [id]);

    const storyRes = await query("SELECT * FROM stories WHERE id=$1", [id]);
    const pagesRes = await query(
      "SELECT id, page_index, sentence_text, image_url, prompt_text, audio_url FROM pages WHERE story_id=$1 ORDER BY page_index",
      [id]
    );
    return res.status(200).json({ ...storyRes.rows[0], pages: pagesRes.rows });
  } else if (method === "DELETE") {
    await query("DELETE FROM stories WHERE id=$1", [id]);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).end();
}
