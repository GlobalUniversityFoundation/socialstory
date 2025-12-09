import useSWR from "swr";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const fetcher = (url) => fetch(url).then((r) => r.json());

export default function Library() {
  const { data, isLoading } = useSWR("/api/stories", fetcher, { refreshInterval: 10000 });
  const [regenerating, setRegenerating] = useState(false);

  const handleRegenerateAllVoices = async () => {
    if (!confirm("This will regenerate audio for all stories using the new voice. This may take a few minutes. Continue?")) {
      return;
    }

    setRegenerating(true);
    try {
      const response = await fetch("/api/regenerate-all-voices", { method: "POST" });
      const result = await response.json();
      if (response.ok) {
        alert(`Voice regeneration complete! Updated ${result.updated} out of ${result.total} pages.`);
      } else {
        alert(`Error: ${result.error || "Failed to regenerate voices"}`);
      }
    } catch (error) {
      alert(`Error: ${error.message}`);
    } finally {
      setRegenerating(false);
    }
  };

  if (isLoading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-200 dark:from-black dark:to-zinc-900">
        <p>Loading…</p>
      </div>
    );

  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-200 py-12 px-4 dark:from-black dark:to-zinc-900">
      {/* Back */}
      <Link
        href="/"
        className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 shadow backdrop-blur transition hover:bg-white dark:bg-zinc-800/70 dark:text-zinc-200"
      >
        ← Home
      </Link>
      
      {/* Regenerate All Voices Button */}
      {data && data.length > 0 && (
        <button
          onClick={handleRegenerateAllVoices}
          disabled={regenerating}
          className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow backdrop-blur transition hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {regenerating ? (
            <>
              <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Regenerating...
            </>
          ) : (
            "🔄 Regenerate All Voices"
          )}
        </button>
      )}
      <section className="relative mx-auto mb-12 max-w-4xl text-center">
        <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
          Your Library
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-300">
          Browse all the social stories you’ve generated.
        </p>
        <div className="absolute -top-20 right-4 sm:right-20 h-40 w-40 sm:h-56 sm:w-56 select-none pointer-events-none">
          <Image src="/images/mascot-reads.png" alt="reading mascot" fill style={{ objectFit: "contain" }} />
        </div>
      </section>

      {(!data || data.length === 0) && (
        <div className="flex flex-col items-center justify-center gap-6 rounded-lg border border-dashed border-zinc-300 p-12 dark:border-zinc-700">
          <p className="max-w-md text-center text-lg text-zinc-600 dark:text-zinc-400">
            No stories yet. Go to <Link href="/create" className="text-indigo-600 underline">Create</Link> to make your first one!
          </p>
        </div>
      )}

      {data && data.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {data.map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </div>
      )}
    </div>
  );

  function StoryCard({ story }) {
    const [open, setOpen] = useState(false);
    return (
      <div className="relative rounded-lg bg-white shadow hover:shadow-lg dark:bg-zinc-800">
        {/* menu button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="absolute right-2 top-2 rounded-full bg-white/80 p-1 text-zinc-700 hover:bg-white dark:bg-zinc-700 dark:text-zinc-100"
        >
          ⋮
        </button>

        {open && (
          <div className="absolute right-2 top-8 z-10 w-32 rounded bg-white shadow dark:bg-zinc-800">
            <button
              onClick={async (e) => {
                e.stopPropagation();
                setOpen(false);
                if (!confirm("Delete this story?")) return;
                await fetch(`/api/stories/${story.id}`, { method: "DELETE" });
                location.reload();
              }}
              className="block w-full px-4 py-2 text-left text-sm hover:bg-red-50 dark:hover:bg-red-900/30"
            >
              Delete
            </button>
            <Link
              href={`/edit/${story.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className="block w-full px-4 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700/50"
            >
              Edit
            </Link>
          </div>
        )}

        <Link href={`/reader/${story.id}`} className="block" onClick={() => setOpen(false)}>
              {story.thumb && (
                <Image src={story.thumb} alt={story.title} width={300} height={200} className="h-40 w-full object-cover" />
              )}
              <div className="p-4">
                <h2 className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
                  {story.title}
                </h2>
                <p className="text-xs text-zinc-500">
                  {new Date(story.created_at).toLocaleDateString()} {" "}
                  {new Date(story.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              {!story.is_viewed && (
                <span className="absolute right-2 top-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                  NEW
                </span>
              )}
        </Link>
      </div>
    );
  }
}
