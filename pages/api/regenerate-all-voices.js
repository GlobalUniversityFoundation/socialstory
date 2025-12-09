import { query } from "@/lib/db";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const apiKey = process.env.ELEVENLABS_API_KEY || "sk_a878d23828674bc8de0e4685fa4b89566a74b4fb85e5ec2b";
  const voiceId = "O0icZMAlwjBaJSq6GMJR";
  const MAX_CONCURRENT = 5; // Limit to 5 concurrent requests
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 2000; // 2 seconds

  async function generateAudioWithRetry(sentence, pageId, retryCount = 0) {
    try {
      console.log(`[Regenerate Voices] Generating audio for page ${pageId} (attempt ${retryCount + 1}): "${sentence.substring(0, 50)}..."`);
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: "POST",
        headers: {
          "Accept": "audio/mpeg",
          "Content-Type": "application/json",
          "xi-api-key": apiKey,
        },
        body: JSON.stringify({
          text: sentence,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            speed: 0.7, // Default speed (can be adjusted if needed)
          },
          output_format: "mp3_44100_128",
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        let errorObj;
        try {
          errorObj = JSON.parse(error);
        } catch {
          errorObj = { detail: { status: "unknown" } };
        }
        if (errorObj.detail?.status === "too_many_concurrent_requests" && retryCount < MAX_RETRIES) {
          console.log(`[Regenerate Voices] ⚠ Rate limited for page ${pageId}, retrying in ${RETRY_DELAY}ms...`);
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
          return generateAudioWithRetry(sentence, pageId, retryCount + 1);
        }
        console.log(`[Regenerate Voices] ✗ Failed to generate audio for page ${pageId}:`, error);
        return null;
      }

      // Binary audio response
      const audioBuffer = await response.arrayBuffer();
      const base64Audio = Buffer.from(audioBuffer).toString("base64");
      const audioDataUri = `data:audio/mpeg;base64,${base64Audio}`;

      console.log(`[Regenerate Voices] ✓ Audio generated for page ${pageId}`);
      return audioDataUri;
    } catch (err) {
      if (retryCount < MAX_RETRIES) {
        console.log(`[Regenerate Voices] ⚠ Error for page ${pageId}, retrying in ${RETRY_DELAY}ms...`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
        return generateAudioWithRetry(sentence, pageId, retryCount + 1);
      }
      console.error(`[Regenerate Voices] ✗ Error generating audio for page ${pageId}:`, err.message);
      return null;
    }
  }

  try {
    // Fetch all pages with their sentences
    const pagesResult = await query(
      "SELECT id, story_id, sentence_text, audio_url FROM pages WHERE sentence_text IS NOT NULL AND sentence_text != '' ORDER BY story_id, page_index"
    );
    const pages = pagesResult.rows;

    if (pages.length === 0) {
      return res.status(200).json({ message: "No pages to regenerate", updated: 0, total: 0 });
    }

    console.log(`[Regenerate Voices] Starting regeneration for ${pages.length} pages...`);

    // Process in batches to limit concurrent requests
    let updatedCount = 0;
    for (let i = 0; i < pages.length; i += MAX_CONCURRENT) {
      const batch = pages.slice(i, i + MAX_CONCURRENT);
      const batchResults = await Promise.all(
        batch.map((page) => generateAudioWithRetry(page.sentence_text, page.id))
      );

      // Update database for successful generations
      for (let j = 0; j < batch.length; j++) {
        if (batchResults[j]) {
          await query("UPDATE pages SET audio_url = $1 WHERE id = $2", [batchResults[j], batch[j].id]);
          updatedCount++;
        }
      }

      // Small delay between batches
      if (i + MAX_CONCURRENT < pages.length) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    console.log(`[Regenerate Voices] Regeneration complete. ${updatedCount}/${pages.length} pages updated`);

    return res.status(200).json({
      message: "Voice regeneration complete",
      updated: updatedCount,
      total: pages.length,
    });
  } catch (error) {
    console.error("[Regenerate Voices] Error:", error);
    return res.status(500).json({ error: "Failed to regenerate voices", details: error.message });
  }
}

