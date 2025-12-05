import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import Image from "next/image";

export default function ViewStory() {
  const router = useRouter();
  const [story, setStory] = useState(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("storyPreview");
    if (stored) setStory(JSON.parse(stored));
  }, []);

  if (!story) return <p className="p-8">Loading...</p>;

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4 dark:bg-black">
      <h1 className="mb-6 text-center text-2xl font-semibold">Generated Story Preview</h1>
      <div className="space-y-8 max-w-3xl mx-auto">
        {story.prompts.map((prompt, idx) => (
          <div key={idx} className="rounded-lg bg-white p-4 shadow dark:bg-zinc-800">
            <p className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-100">{story.sentences[idx]}</p>
            <p className="mb-4 text-sm italic text-zinc-700 dark:text-zinc-300">{prompt}</p>
            {story.images[idx] && (
              <Image
                src={story.images[idx]}
                alt={`Frame ${idx + 1}`}
                width={512}
                height={512}
                className="mx-auto rounded"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
