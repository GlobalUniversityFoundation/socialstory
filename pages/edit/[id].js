import { useRouter } from "next/router";
import useSWR from "swr";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import HTMLFlipBook from "react-pageflip";

const fetcher = (url) => fetch(url).then((r) => r.json());

export default function EditStory() {
  const router = useRouter();
  const { id } = router.query;
  const { data, mutate } = useSWR(id ? `/api/stories/${id}` : null, fetcher);
  const [currentPage, setCurrentPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [newImage, setNewImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [size, setSize] = useState({ w: 600, h: 600 });
  const flipBook = useRef(null);

  useEffect(() => {
    if (!data?.pages) return;
    // Set square dimensions (1:1 aspect ratio)
    setSize({ w: 600, h: 600 });
  }, [data]);

  if (!data) return <p className="p-8">Loading...</p>;

  const handleRegenerate = async (page) => {
    setLoading(true);
    setNewImage(null);
    try {
      const res = await fetch("/api/regenerate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          image_urls: [page.image_url],
        }),
      });
      const result = await res.json();
      if (result.image_url) setNewImage(result.image_url);
    } catch (err) {
      alert("Error regenerating image");
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (page) => {
    if (!newImage) return;
    await fetch(`/api/stories/${id}/pages/${page.id}/image`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: newImage }),
    });
    // Update local data without reloading
    mutate(
      (current) => {
        if (!current) return current;
        return {
          ...current,
          pages: current.pages.map((p) => (p.id === page.id ? { ...p, image_url: newImage } : p)),
        };
      },
      false
    );
    setEditing(null);
    setNewImage(null);
    setPrompt("");
  };

  const handleReject = () => {
    setNewImage(null);
    setPrompt("");
  };

  const handleDeletePage = async (page) => {
    if (!confirm(`Delete page ${currentPage + 1}? This cannot be undone.`)) return;

    await fetch(`/api/stories/${id}/pages/${page.id}`, {
      method: "DELETE",
    });

    // Update local data
    mutate(
      (current) => {
        if (!current) return current;
        const newPages = current.pages.filter((p) => p.id !== page.id);
        // Reorder page indices
        const reorderedPages = newPages.map((p, idx) => ({ ...p, page_index: idx }));
        return { ...current, pages: reorderedPages };
      },
      false
    );

    // Navigate to previous page if available, otherwise stay at 0
    const newPageIndex = currentPage > 0 ? currentPage - 1 : 0;
    setCurrentPage(newPageIndex);
    setEditing(null);
    setNewImage(null);
    setPrompt("");
  };

  const currentPageData = data.pages[currentPage];
  const isEditing = editing === currentPageData?.id;

  const nextPage = () => {
    if (currentPage < data.pages.length - 1) {
      const newPage = currentPage + 1;
      setCurrentPage(newPage);
      setEditing(null);
      setNewImage(null);
      setPrompt("");
      if (flipBook.current?.pageFlip) flipBook.current.pageFlip().flipNext();
    }
  };

  const prevPage = () => {
    if (currentPage > 0) {
      const newPage = currentPage - 1;
      setCurrentPage(newPage);
      setEditing(null);
      setNewImage(null);
      setPrompt("");
      if (flipBook.current?.pageFlip) flipBook.current.pageFlip().flipPrev();
    }
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-200 py-8 px-4 dark:from-black dark:to-zinc-900">
      <Link
        href="/library"
        className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 shadow backdrop-blur transition hover:bg-white dark:bg-zinc-800/70 dark:text-zinc-200"
      >
        ← Library
      </Link>

      <h1 className="mb-8 text-center text-3xl font-semibold">Edit Story: {data.title}</h1>

      <div className="relative flex items-center justify-center">
        <button
          onClick={prevPage}
          disabled={currentPage === 0}
          className="absolute left-4 z-10 rounded-full bg-white/80 p-3 shadow disabled:opacity-30"
        >
          ◀
        </button>

        <div className="relative">
          <HTMLFlipBook
            ref={flipBook}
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
            onFlip={(e) => setCurrentPage(e.data)}
          >
            {data.pages.map((page, idx) => (
              <div key={page.id} className="relative h-full w-full bg-white">
                <Image src={page.image_url} alt={`Page ${idx + 1}`} fill className="object-cover" />
              </div>
            ))}
          </HTMLFlipBook>
        </div>

        <button
          onClick={nextPage}
          disabled={currentPage === data.pages.length - 1}
          className="absolute right-4 z-10 rounded-full bg-white/80 p-3 shadow disabled:opacity-30"
        >
          ▶
        </button>
      </div>

      {/* Edit button */}
      {!isEditing && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => {
              setEditing(currentPageData.id);
              setPrompt("");
            }}
            className="rounded bg-indigo-600 px-6 py-2 text-white"
          >
            Edit This Image
          </button>
        </div>
      )}

      {/* Edit UI below image */}
      {isEditing && (
        <div className="mx-auto mt-8 max-w-2xl space-y-4 rounded-lg bg-white p-6 shadow dark:bg-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Edit Page {currentPage + 1}</h3>
            <div className="flex gap-2">
              <button
                onClick={() => handleDeletePage(currentPageData)}
                className="rounded bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
              >
                Delete Page
              </button>
              <button
                onClick={() => {
                  setEditing(null);
                  setPrompt("");
                  setNewImage(null);
                }}
                className="rounded bg-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-400 dark:bg-zinc-700 dark:text-zinc-200"
              >
                Cancel
              </button>
            </div>
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter prompt to edit this image..."
            className="w-full rounded border border-zinc-300 p-3 dark:border-zinc-600"
            rows={3}
          />
          <button
            onClick={() => handleRegenerate(currentPageData)}
            disabled={loading || !prompt}
            className="w-full rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {loading ? "Generating..." : "Generate New Image"}
          </button>

          {loading && (
            <div className="flex items-center justify-center gap-2 text-sm text-zinc-600">
              <span className="animate-spin">⏳</span> Generating...
            </div>
          )}

          {newImage && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="mb-2 text-sm font-medium">Old Image</p>
                  <Image src={currentPageData.image_url} alt="old" width={300} height={225} className="rounded" />
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">New Image</p>
                  <Image src={newImage} alt="new" width={300} height={225} className="rounded" />
                </div>
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => handleAccept(currentPageData)}
                  className="flex-1 rounded bg-green-600 px-4 py-2 text-white"
                >
                  Accept
                </button>
                <button onClick={handleReject} className="flex-1 rounded bg-red-600 px-4 py-2 text-white">
                  Reject
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <p className="mt-4 text-center text-sm text-zinc-600">
        Page {currentPage + 1} of {data.pages.length}
      </p>
    </div>
  );
}

