import { useRouter } from "next/router";
import useSWR from "swr";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import HTMLFlipBook from "react-pageflip";

const fetcher = (url) => fetch(url).then((r) => r.json());

export default function Reader() {
  const router = useRouter();
  const { id } = router.query;
  const { data } = useSWR(id ? `/api/stories/${id}` : null, fetcher);
  const flipBookRef = useRef(null);
  const audioRef = useRef(null);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [audioData, setAudioData] = useState(null);
  const [currentSentence, setCurrentSentence] = useState("");
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);

  const [size, setSize] = useState({ w: 600, h: 600 });

  // preload images
  useEffect(() => {
    if (!data?.pages) return;
    data.pages.forEach((p) => {
      const img = new window.Image();
      img.src = p.image_url;
    });
    // Set square dimensions (1:1 aspect ratio)
    setSize({ w: 600, h: 600 });
  }, [data]);

  // Get current sentence and audio based on page index
  // react-pageflip is 0-indexed: Page 0 = first image, Page 1 = first text, etc.
  // So text pages are at odd indices: 1, 3, 5, 7...
  const getCurrentPageData = (pageIndex) => {
    if (!data?.pages) return null;
    // Text pages are at odd indices (1, 3, 5, 7...)
    if (pageIndex % 2 === 1) {
      const storyPageIndex = Math.floor(pageIndex / 2); // Page 1 -> idx 0, Page 3 -> idx 1, etc.
      console.log(`[Audio] getCurrentPageData: pageIndex=${pageIndex} (odd, text page), storyPageIndex=${storyPageIndex}, totalPages=${data.pages.length}`);
      if (storyPageIndex >= 0 && storyPageIndex < data.pages.length) {
        const pageData = data.pages[storyPageIndex] || null;
        if (pageData) {
          console.log(`[Audio] Found page data: sentence="${pageData.sentence_text.substring(0, 50)}...", has_audio=${!!pageData.audio_url}`);
        }
        return pageData;
      }
    }
    console.log(`[Audio] getCurrentPageData: pageIndex=${pageIndex} is not a text page (even), returning null`);
    return null;
  };

  // Play audio when page flips to text page
  useEffect(() => {
    console.log(`[Audio] Page flip effect triggered. Left page index: ${currentPageIndex}, Right page index: ${currentPageIndex + 1}, Has data: ${!!data?.pages}`);
    if (!data?.pages) {
      console.log(`[Audio] No pages data, returning`);
      return;
    }

    // Stop any currently playing audio
    if (audioRef.current) {
      console.log(`[Audio] Stopping previous audio`);
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    } else {
      console.log(`[Audio] Warning: audioRef.current is null`);
    }
    setAutoplayBlocked(false);

    // react-pageflip shows two pages: left (even) and right (odd, text)
    // Check the right page (currentPageIndex + 1) for text content
    const rightPageIndex = currentPageIndex + 1;
    const pageData = getCurrentPageData(rightPageIndex);
    console.log(`[Audio] Checking right page ${rightPageIndex} for text. Page data:`, pageData ? `Found (has audio_url: ${!!pageData.audio_url})` : "Not found");
    if (!pageData) return;

    setCurrentSentence(pageData.sentence_text);

    // Use stored audio if available, otherwise generate
    if (pageData.audio_url) {
      console.log(`[Audio] Using stored audio for right page ${rightPageIndex}, URL length: ${pageData.audio_url.length}`);
      setAudioData(pageData.audio_url);
    } else {
      console.log(`[Audio] No stored audio for right page ${rightPageIndex}, generating on-demand...`);
      // Fallback: generate on-demand if audio not stored
      fetch("/api/text-to-speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: pageData.sentence_text }),
      })
        .then((res) => res.json())
        .then((result) => {
          if (result.audio) {
            setAudioData(result.audio);
          }
        })
        .catch((err) => console.error("TTS error", err));
    }
  }, [currentPageIndex, data]);

  // Handle audio playback and word highlighting
  useEffect(() => {
    console.log(`[Audio] Playback effect triggered. Has audioRef: ${!!audioRef.current}, Has audioData: ${!!audioData}, audioData type: ${typeof audioData}`);
    if (!audioRef.current) {
      console.log(`[Audio] No audioRef, returning`);
      return;
    }
    if (!audioData) {
      console.log(`[Audio] No audioData, returning`);
      return;
    }
    
    console.log(`[Audio] audioData preview: ${audioData.substring(0, 100)}...`);

    const audio = audioRef.current;
    console.log("[Audio] Setting audio source, length:", audioData.length);
    console.log("[Audio] Audio data starts with:", audioData.substring(0, 50));
    
    // Clear previous source
    audio.pause();
    audio.src = "";
    
    // Set new source
    audio.src = audioData;
    // Audio is already generated at 0.7 speed from ElevenLabs API
    audio.playbackRate = 1.0; // Play at normal speed (audio is already slowed down)
    console.log("[Audio] Audio source set, loading...");
    
    // Add event listeners for debugging
    audio.addEventListener('loadstart', () => console.log("[Audio] loadstart event"));
    audio.addEventListener('loadeddata', () => console.log("[Audio] loadeddata event"));
    audio.addEventListener('canplay', () => console.log("[Audio] canplay event"));
    audio.addEventListener('play', () => console.log("[Audio] play event"));
    audio.addEventListener('error', (e) => console.error("[Audio] error event:", e));
    
    // Wait for audio to be ready before playing
    const handleCanPlay = () => {
      console.log("[Audio] Audio ready, attempting to play...");
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log("[Audio] ✓ Audio playback started successfully");
          })
          .catch((err) => {
            console.error("[Audio] ✗ Play error:", err);
            console.log("[Audio] Autoplay blocked - user interaction required");
            setAutoplayBlocked(true);
          });
      }
      audio.removeEventListener("canplay", handleCanPlay);
    };
    
    audio.addEventListener("canplay", handleCanPlay);
    audio.load();
    
    // Fallback: try to play after a short delay
    const timeoutId = setTimeout(() => {
      if (audio.paused && audio.readyState >= 2) {
        audio.play().catch((err) => {
          console.error("[Audio] Delayed play also failed:", err);
        });
      }
    }, 500);
    
    return () => {
      audio.removeEventListener("canplay", handleCanPlay);
      clearTimeout(timeoutId);
    };
  }, [audioData]);

  // Prevent going beyond last page
  useEffect(() => {
    if (!data?.pages || !flipBookRef.current?.pageFlip) return;
    const maxPage = data.pages.length * 2; // Last page is back cover
    
    const checkPage = () => {
      const current = flipBookRef.current.pageFlip().getCurrentPageIndex();
      if (current > maxPage) {
        flipBookRef.current.pageFlip().flip(maxPage);
      }
    };
    
    // Check periodically to prevent looping
    const interval = setInterval(checkPage, 100);
    return () => clearInterval(interval);
  }, [data]);

  // Keyboard navigation for page flipping
  useEffect(() => {
    if (!data || !flipBookRef.current) return;

    const handleKeyDown = (e) => {
      // Don't handle if user is typing in an input/textarea
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      ) {
        return;
      }

      // Handle arrow keys
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (flipBookRef.current?.pageFlip) {
          flipBookRef.current.pageFlip().flipPrev();
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (flipBookRef.current?.pageFlip) {
          flipBookRef.current.pageFlip().flipNext();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [data]);

  if (!data) return <p className="p-8">Loading...</p>;

  // Download video handler
  const handleDownloadVideo = async () => {
    if (!id || isGeneratingVideo) return;
    
    setIsGeneratingVideo(true);
    try {
      const response = await fetch(`/api/stories/${id}/video`);
      if (!response.ok) {
        throw new Error("Failed to generate video");
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${data?.title || "story"}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Error downloading video:", error);
      alert("Failed to generate video. Please try again.");
    } finally {
      setIsGeneratingVideo(false);
    }
  };

  // Back button
  const BackBtn = () => (
    <Link
      href="/library"
      className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 shadow backdrop-blur transition hover:bg-white dark:bg-zinc-800/70 dark:text-zinc-200"
    >
      ← Library
    </Link>
  );

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#fdf8f2] py-8 px-4 dark:bg-[#1a1510]">
      <BackBtn />
      <button
        onClick={handleDownloadVideo}
        disabled={isGeneratingVideo || !data}
        className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow backdrop-blur transition hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isGeneratingVideo ? (
          <>
            <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Generating...
          </>
        ) : (
          <>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download Video
          </>
        )}
      </button>
      <audio ref={audioRef} preload="auto" controls style={{ display: "none" }} />
      <HTMLFlipBook
        ref={flipBookRef}
        width={size.w}
        height={size.h}
        size="stretch"
        minWidth={315}
        maxWidth={1000}
        minHeight={420}
        maxHeight={1400}
        maxShadowOpacity={0.5}
        showCover={false}
        mobileScrollSupport
        className="shadow-2xl"
        onFlip={(e) => {
          // react-pageflip is 0-indexed: Page 0 = first image, Page 1 = first text, etc.
          // We have data.pages.length * 2 pages (image+text pairs) + 1 back cover
          const maxPage = data.pages.length * 2; // Last page index (back cover)
          
          console.log(`[Flip] onFlip called with e.data=${e.data} (left page), right page=${e.data + 1}, maxPage=${maxPage}, totalStoryPages=${data.pages.length}`);
          console.log(`[Flip] Page structure: ${data.pages.length} story pages = ${data.pages.length * 2} content pages + 1 back cover`);
          console.log(`[Flip] Two pages shown together: left (even, image) and right (odd, text)`);
          
          // Stop any playing audio immediately
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
          }
          
          if (e.data > maxPage) {
            // Prevent going beyond last page - flip back immediately
            setTimeout(() => {
              if (flipBookRef.current?.pageFlip) {
                flipBookRef.current.pageFlip().flip(maxPage);
              }
            }, 10);
            return;
          }
          setCurrentPageIndex(e.data);
        }}
      >
        {data.pages.flatMap((p, idx) => [
          // left page (image)
          <div key={`img-${idx}`} className="relative h-full w-full bg-white">
            <Image src={p.image_url} alt="scene" fill className="object-cover" />
          </div>,
          // right page (text)
          <div key={`txt-${idx}`} className="relative h-full w-full bg-white" style={{ height: '100%' }}>
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '80%' }}>
              <p className="text-center text-2xl font-semibold leading-relaxed text-zinc-800 font-serif">
                {p.sentence_text}
              </p>
            </div>
          </div>,
        ])}
        {/* Back cover */}
        <div className="flex h-full w-full items-center justify-center bg-amber-800" />
      </HTMLFlipBook>

      {/* Play button overlay if autoplay blocked */}
      {/* Check if right page (currentPageIndex + 1) is a text page (odd) */}
      {autoplayBlocked && audioData && (currentPageIndex + 1) % 2 === 1 && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={() => {
              if (audioRef.current) {
                audioRef.current.play()
                  .then(() => {
                    console.log("[Audio] Manual play successful");
                    setAutoplayBlocked(false);
                  })
                  .catch((err) => console.error("[Audio] Manual play failed:", err));
              }
            }}
            className="rounded-full bg-indigo-600 px-6 py-3 text-white shadow-lg hover:bg-indigo-700 flex items-center gap-2"
          >
            <span>▶</span> Play Audio
          </button>
        </div>
      )}
    </div>
  );
}
