import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-200 dark:from-black dark:to-zinc-900">
      {/* Hero Section */}
      <section className="relative flex flex-col items-center justify-center py-24 px-4 text-center sm:py-32">
        {/* Mascot waving */}
        <div className="absolute top-4 right-4 sm:top-12 sm:right-16 w-56 h-56 sm:w-72 sm:h-72 select-none pointer-events-none">
          <Image
            src="/images/mascot-wave.png"
            alt="Mascot waving"
            fill
            sizes="(max-width: 768px) 160px, 224px"
            style={{ objectFit: "contain" }}
            priority
          />
        </div>

        <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-6xl">
          Create Engaging <span className="text-indigo-600">Social Stories</span> in Seconds
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-zinc-700 dark:text-zinc-300">
          Empower communication with visual narratives tailored for every social scenario. Generate, customize and share
          stories effortlessly.
        </p>
        <div className="mt-10 flex flex-col sm:flex-row gap-4">
          <Link
            href="/create"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-8 py-4 text-lg font-medium text-white shadow-lg transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300 dark:focus-visible:ring-indigo-800"
          >
            Create Story
          </Link>
          <Link
            href="/library"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-indigo-600 px-8 py-4 text-lg font-medium text-indigo-700 shadow-lg transition hover:bg-indigo-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300 dark:text-indigo-300 dark:hover:bg-indigo-900/20"
          >
            View Library
          </Link>
        </div>
      </section>
    </div>
  );
}
