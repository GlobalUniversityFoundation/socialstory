import { query } from "@/lib/db";

export default async function handler(req, res) {
  if (req.method === "GET") {
    const rows = await query(
      `SELECT s.id, s.title, s.created_at, s.is_viewed,
              (SELECT image_url FROM pages p WHERE p.story_id=s.id ORDER BY page_index LIMIT 1) AS thumb
       FROM stories s
       ORDER BY s.created_at DESC`
    );
    return res.status(200).json(rows.rows);
  }
  return res.status(405).end();
}
