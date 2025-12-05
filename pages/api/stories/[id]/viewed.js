import { query } from "@/lib/db";

export default async function handler(req, res) {
  const {
    query: { id },
    method,
  } = req;
  if (method === "PATCH") {
    await query("UPDATE stories SET is_viewed=true WHERE id=$1", [id]);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).end();
}
