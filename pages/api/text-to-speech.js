export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { text } = req.body;

  if (!text) return res.status(400).json({ error: "Text is required" });

  const apiKey = process.env.ELEVENLABS_API_KEY || "sk_a878d23828674bc8de0e4685fa4b89566a74b4fb85e5ec2b";
  const voiceId = "O0icZMAlwjBaJSq6GMJR";

  try {
    // Generate audio - request binary audio (simpler, no timestamps)
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "Accept": "audio/mpeg",
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          speed: 0.7, // Slow down speech (0.7 = 70% speed, range: 0.7-1.2)
        },
        output_format: "mp3_44100_128",
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      return res.status(response.status).json({ error: error || "ElevenLabs API error" });
    }

    // Binary audio response
    const audioBuffer = await response.arrayBuffer();
    const base64Audio = Buffer.from(audioBuffer).toString("base64");
    const audioDataUri = `data:audio/mpeg;base64,${base64Audio}`;

    return res.status(200).json({
      audio: audioDataUri,
    });
  } catch (err) {
    console.error("ElevenLabs error", err);
    return res.status(500).json({ error: err.message || "Failed to generate speech" });
  }
}

