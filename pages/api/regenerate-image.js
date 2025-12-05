import { fal } from "@fal-ai/client";

fal.config({ credentials: process.env.FAL_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { prompt, image_urls } = req.body;

  try {
    const result = await fal.subscribe("fal-ai/nano-banana/edit", {
      input: { prompt, image_urls, aspect_ratio: "1:1" },
      logs: true,
    });
    return res.status(200).json({ image_url: result.data?.images?.[0]?.url || null });
  } catch (err) {
    console.error("Fal error", err?.body || err);
    return res.status(500).json({ error: "Fal error", details: err?.body || err.message || err.toString() });
  }
}

