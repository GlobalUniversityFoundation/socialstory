import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import { query } from "../../../../lib/db";
import axios from "axios";
import fs from "fs";
import path from "path";
import { promisify } from "util";

// Set ffmpeg path
ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const writeFile = promisify(fs.writeFile);
const unlink = promisify(fs.unlink);
const mkdir = promisify(fs.mkdir);
const readFile = promisify(fs.readFile);

// Helper to get audio duration
function getAudioDuration(audioPath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(audioPath, (err, metadata) => {
      if (err) {
        reject(err);
      } else {
        resolve(metadata.format.duration || 3);
      }
    });
  });
}

// Helper to create a video segment from image and audio
function createSegment(imagePath, audioPath, duration, outputPath) {
  return new Promise((resolve, reject) => {
    let command = ffmpeg()
      .input(imagePath)
      .inputOptions([`-loop 1`, `-t ${duration}`])
      .outputOptions([
        "-c:v libx264",
        "-preset fast",
        "-crf 23",
        "-pix_fmt yuv420p",
        "-t " + duration,
      ]);

    if (audioPath && fs.existsSync(audioPath)) {
      command
        .input(audioPath)
        .outputOptions(["-c:a aac", "-b:a 128k", "-shortest"]);
    } else {
      command.outputOptions(["-an"]); // No audio
    }

    command
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: "Story ID required" });

  const tempDir = path.join(process.cwd(), "temp", `story-${id}`);
  const tempFiles = [];

  try {
    // Fetch story data
    const storyResult = await query(
      "SELECT id, title FROM stories WHERE id = $1",
      [id]
    );
    if (storyResult.rows.length === 0) {
      return res.status(404).json({ error: "Story not found" });
    }

    const story = storyResult.rows[0];

    // Fetch all pages with audio
    const pagesResult = await query(
      "SELECT id, image_url, audio_url, sentence_text, page_index FROM pages WHERE story_id = $1 ORDER BY page_index ASC",
      [id]
    );

    const pages = pagesResult.rows;
    if (pages.length === 0) {
      return res.status(404).json({ error: "No pages found" });
    }

    // Create temp directory
    await mkdir(tempDir, { recursive: true });

    console.log(`[Video] Downloading ${pages.length} pages...`);
    
    // Download all images and audio files
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      
      // Download image
      const imageResponse = await axios.get(page.image_url, {
        responseType: "arraybuffer",
      });
      const imagePath = path.join(tempDir, `image-${i}.png`);
      await writeFile(imagePath, imageResponse.data);
      tempFiles.push(imagePath);

      // Download audio if available
      if (page.audio_url) {
        try {
          const audioResponse = await axios.get(page.audio_url, {
            responseType: "arraybuffer",
          });
          const audioPath = path.join(tempDir, `audio-${i}.mp3`);
          await writeFile(audioPath, audioResponse.data);
          tempFiles.push(audioPath);
        } catch (err) {
          console.error(`[Video] Error downloading audio for page ${i}:`, err);
        }
      }
    }

    // Create individual video segments
    console.log(`[Video] Creating ${pages.length} video segments...`);
    const segmentPaths = [];
    
    for (let i = 0; i < pages.length; i++) {
      const imagePath = path.join(tempDir, `image-${i}.png`);
      const audioPath = path.join(tempDir, `audio-${i}.mp3`);
      const segmentPath = path.join(tempDir, `segment-${i}.mp4`);
      segmentPaths.push(segmentPath);
      tempFiles.push(segmentPath);
      
      let duration = 3; // Default 3 seconds
      if (fs.existsSync(audioPath)) {
        try {
          duration = await getAudioDuration(audioPath);
        } catch (err) {
          console.error(`[Video] Error getting duration for page ${i}:`, err);
        }
      }
      
      // Add 0.5 seconds after audio finishes
      const segmentDuration = duration + 0.5;
      
      console.log(`[Video] Creating segment ${i + 1}/${pages.length} (duration: ${segmentDuration}s)`);
      await createSegment(imagePath, audioPath, segmentDuration, segmentPath);
    }

    // Concatenate all segments
    console.log(`[Video] Concatenating segments...`);
    const concatListPath = path.join(tempDir, "concat.txt");
    // Use absolute paths for concat file
    const concatList = segmentPaths.map((p) => `file '${path.resolve(p)}'`).join("\n");
    await writeFile(concatListPath, concatList);
    tempFiles.push(concatListPath);

    const outputPath = path.join(tempDir, "output.mp4");
    tempFiles.push(outputPath);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(concatListPath)
        .inputOptions(["-f", "concat", "-safe", "0"])
        .outputOptions([
          "-c copy", // Copy streams without re-encoding for speed
          "-movflags +faststart",
        ])
        .output(outputPath)
        .on("start", (cmd) => {
          console.log(`[Video] Concatenating segments...`);
        })
        .on("progress", (progress) => {
          console.log(`[Video] Processing: ${Math.round(progress.percent || 0)}%`);
        })
        .on("end", async () => {
          console.log(`[Video] Video generation complete`);
          
          try {
            // Read the video file and send it
            const videoBuffer = await readFile(outputPath);
            
            // Clean up temp files
            for (const file of tempFiles) {
              try {
                if (fs.existsSync(file)) {
                  await unlink(file);
                }
              } catch (err) {
                // Ignore cleanup errors
              }
            }
            try {
              await fs.promises.rmdir(tempDir);
            } catch (err) {
              // Ignore
            }

            res.setHeader("Content-Type", "video/mp4");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename="${story.title.replace(/[^a-z0-9]/gi, "_")}.mp4"`
            );
            res.send(videoBuffer);
            resolve();
          } catch (err) {
            reject(err);
          }
        })
        .on("error", (err) => {
          console.error("[Video] FFmpeg error:", err);
          reject(err);
        })
        .run();
    });
  } catch (error) {
    console.error("[Video] Error:", error);
    
    // Clean up temp files
    for (const file of tempFiles) {
      try {
        if (fs.existsSync(file)) {
          await unlink(file);
        }
      } catch (err) {
        // Ignore cleanup errors
      }
    }
    try {
      await fs.promises.rmdir(tempDir);
    } catch (err) {
      // Ignore
    }

    return res.status(500).json({ error: error.message || "Failed to generate video" });
  }
}
