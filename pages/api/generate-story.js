import { fal } from "@fal-ai/client";
import OpenAI from "openai";
import { query } from "@/lib/db";
import fs from "fs";
import path from "path";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { sentences, character, backgrounds, objective, voiceSpeed = 0.7 } = req.body;
  if (!sentences?.length || !character || !backgrounds?.length) {
    return res.status(400).json({ error: "Invalid payload" });
  }
  
  // Validate voice speed is within range
  const speed = Math.max(0.7, Math.min(1.2, parseFloat(voiceSpeed) || 0.7));

  // resolve URLs first (upload if needed)
  fal.config({ credentials: process.env.FAL_KEY });
  const uploadCache = new Map();
  async function ensureUrl(src) {
    // If it's already a public URL, return it
    if (src.startsWith("http") && !src.includes("localhost")) return src;
    
    // If it's a base64 data URL (from custom uploads), convert and upload
    if (src.startsWith("data:image/")) {
      if (uploadCache.has(src)) return uploadCache.get(src);
      
      // Extract base64 data and content type
      const matches = src.match(/^data:image\/(\w+);base64,(.+)$/);
      if (!matches) throw new Error("Invalid base64 image data");
      
      const [, contentType, base64Data] = matches;
      const buffer = Buffer.from(base64Data, "base64");
      
      const url = await fal.storage.upload(buffer, {
        fileName: `custom-bg-${Date.now()}.${contentType === "png" ? "png" : "jpg"}`,
        contentType: `image/${contentType}`,
      });
      uploadCache.set(src, url);
      return url;
    }
    
    // Handle local file paths
    let relPath = src;
    if (src.startsWith("http")) {
      // localhost URL => convert to pathname
      const { pathname } = new URL(src);
      relPath = pathname;
    }
    if (uploadCache.has(relPath)) return uploadCache.get(relPath);
    const abs = path.join(process.cwd(), "public", relPath.replace(/^\//, ""));
    const buffer = fs.readFileSync(abs);
    const url = await fal.storage.upload(buffer, {
      fileName: path.basename(abs),
      contentType: "image/png",
    });
    uploadCache.set(relPath, url);
    return url;
  }

  const charUrl = await ensureUrl(character);
  const bgUrls = await Promise.all(backgrounds.map(ensureUrl));

  const systemMsg = `You are an assistant that converts each child-friendly sentence into ONE self-contained image-generation prompt for the nano-banana model.
Follow EVERY rule below exactly:

RULES FOR EVERY PROMPT
• Output must be ONE sentence (avoid conjunction “and” chains if possible).
• Explicitly reference the MAIN CHILD image URL (exact string) – do NOT use a child’s name or pronouns from other frames. ***IMPORTANT: Use the MAIN CHILD image URL (exact string) for the child in the prompt. Do not send any other child URLs***
• Background: pick ONE of the provided background URLs and mention it like “in the given <background-name> background <BACKGROUND_URL>”.
• Allowed extra characters: ONLY the “Dad”, “Mom”, or “Teacher” reference image URLs – include at most ONE of them and ONLY if the sentence clearly involves an adult or educator. When an adult is included, the child must be noticeably smaller in proportion.
• Do NOT mention "friends", "others", "people", or any other characters in the prompt.
• Never include any other character URLs.
• Close the prompt with this note verbatim: “Ignore any other people already existing in the background; they are for environment context only.”
• No contextual words such as “again, next, previous, final”. Each prompt must stand alone.
• Keep language simple and concrete (this is for kids). Present tense.

OUTPUT FORMAT
Return a pure JSON array (no keys) where each element is the prompt sentence for the corresponding input sentence, preserving order.`;

  const fewShotUser = `Example input:
Sentences:
1) Sometimes I have big feelings.
2) When my feelings grow fast, my hands can feel very busy. This is okay.
3) A grown-up can help me find something safe to do.
Main child: CHILD_URL
Backgrounds: CLASSROOM_URL
Adult images you may use: MOM_URL, DAD_URL, TEACHER_URL
`;

  const fewShotAssistant = `[
  "Illustrate the child using reference image CHILD_URL in the given classroom background CLASSROOM_URL. The child stands calmly, eyes closed, looking relaxed. Ignore any other people already existing in the background; they are for environment context only.",
  "Illustrate the child using reference image CHILD_URL in the given classroom background CLASSROOM_URL. The child looks slightly sad while staring at their own hands. Ignore any other people already existing in the background; they are for environment context only.",
  "Illustrate the child using reference image CHILD_URL and the adult using reference image TEACHER_URL in the given classroom background CLASSROOM_URL. The teacher kneels beside the child offering a gentle reassuring smile. Ignore any other people already existing in the background; they are for environment context only."
]`;

  const userContent = `Main child reference URL: ${charUrl}
Background URLs: ${bgUrls.join(", ")}
Sentences (one per line):
${sentences.map((s, i) => `${i + 1}) ${s}`).join("\n")}`;

  let prompts = [];
  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemMsg },
        { role: "user", content: fewShotUser },
        { role: "assistant", content: fewShotAssistant },
        { role: "user", content: userContent },
      ],
      temperature: 0.7,
    });
    prompts = JSON.parse(completion.choices[0].message.content.trim());
  } catch (e) {
    prompts = sentences.map((s) => `${s} In the given scene. Use character reference ${charUrl}. Ignore anyone visible in the reference background; use only for environment context.`);
  }

  const results = await Promise.all(
    prompts.map((prompt, i) =>
      fal.subscribe("fal-ai/nano-banana/edit", {
        input: { prompt, image_urls: [charUrl, bgUrls[i % bgUrls.length]], aspect_ratio: "1:1" },
        logs: true,
      })
    )
  );

  const images = results.map((r) => r.data?.images?.[0]?.url || null);

  // Generate audio for each sentence with rate limiting and retries
  console.log(`[TTS] Starting audio generation for ${sentences.length} sentences...`);
  const apiKey = process.env.ELEVENLABS_API_KEY || "sk_a878d23828674bc8de0e4685fa4b89566a74b4fb85e5ec2b";
  const voiceId = "O0icZMAlwjBaJSq6GMJR";
  const MAX_CONCURRENT = 3; // Limit to 3 concurrent requests
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 2000; // 2 seconds

  async function generateAudioWithRetry(sentence, idx, retryCount = 0) {
    try {
      console.log(`[TTS] Generating audio for sentence ${idx + 1} (attempt ${retryCount + 1}): "${sentence.substring(0, 50)}..."`);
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
            speed: speed, // Use voice speed from form (range: 0.7-1.2)
          },
          output_format: "mp3_44100_128",
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        const errorObj = JSON.parse(error);
        if (errorObj.detail?.status === "too_many_concurrent_requests" && retryCount < MAX_RETRIES) {
          console.log(`[TTS] ⚠ Rate limited for sentence ${idx + 1}, retrying in ${RETRY_DELAY}ms...`);
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
          return generateAudioWithRetry(sentence, idx, retryCount + 1);
        }
        console.log(`[TTS] ✗ Failed to generate audio for sentence ${idx + 1}:`, error);
        return null;
      }

      // Binary audio response
      const audioBuffer = await response.arrayBuffer();
      const base64Audio = Buffer.from(audioBuffer).toString("base64");
      const audioDataUri = `data:audio/mpeg;base64,${base64Audio}`;

      console.log(`[TTS] ✓ Audio generated for sentence ${idx + 1}`);
      return audioDataUri;
    } catch (err) {
      if (retryCount < MAX_RETRIES) {
        console.log(`[TTS] ⚠ Error for sentence ${idx + 1}, retrying in ${RETRY_DELAY}ms...`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
        return generateAudioWithRetry(sentence, idx, retryCount + 1);
      }
      console.error(`[TTS] ✗ Error generating audio for sentence ${idx + 1}:`, err.message);
      return null;
    }
  }

  // Process in batches to limit concurrent requests
  const audioResults = [];
  for (let i = 0; i < sentences.length; i += MAX_CONCURRENT) {
    const batch = sentences.slice(i, i + MAX_CONCURRENT);
    const batchResults = await Promise.all(
      batch.map((sentence, batchIdx) => generateAudioWithRetry(sentence, i + batchIdx))
    );
    audioResults.push(...batchResults);
    // Small delay between batches
    if (i + MAX_CONCURRENT < sentences.length) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  console.log(`[TTS] Audio generation complete. ${audioResults.filter((a) => a).length}/${sentences.length} successful`);

  // save to DB
  try {
    const storyRes = await query(
      "INSERT INTO stories (title) VALUES ($1) RETURNING id",
      [objective || "Untitled"]
    );
    const storyId = storyRes.rows[0].id;

    // Ensure we only create pages for sentences that exist
    // Use sentences.length to prevent creating pages for extra prompts
    const pageCount = Math.min(sentences.length, prompts.length, images.length);
    const insertValues = Array.from({ length: pageCount }, (_, idx) => [
      storyId,
      idx,
      sentences[idx] || "", // Fallback to empty string if somehow missing
      images[idx] || "",
      prompts[idx] || "",
      audioResults[idx] || null,
    ]);
    const valuesSql = insertValues
      .map((v, i) => `($${i * 6 + 1}, $${i * 6 + 2}, $${i * 6 + 3}, $${i * 6 + 4}, $${i * 6 + 5}, $${i * 6 + 6})`)
      .join(",");
    const flat = insertValues.flat();
    await query(
      `INSERT INTO pages (story_id, page_index, sentence_text, image_url, prompt_text, audio_url) VALUES ${valuesSql}`,
      flat
    );
    console.log(`[DB] Saved ${insertValues.length} pages with audio URLs to database`);
  } catch (dbErr) {
    console.error("DB error", dbErr);
  }

  return res.status(200).json({ sentences, prompts, images });
}
