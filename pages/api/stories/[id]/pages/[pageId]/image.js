import { query } from "@/lib/db";

export default async function handler(req, res) {
  const {
    query: { id, pageId },
    method,
  } = req;

  if (method === "PATCH") {
    const { image_url } = req.body;
    await query("UPDATE pages SET image_url=$1 WHERE id=$2 AND story_id=$3", [image_url, pageId, id]);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).end();
}

