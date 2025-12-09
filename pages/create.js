import { useState } from "react";
import { useRouter } from "next/router";
import Image from "next/image";
import Link from "next/link";

const characters = [
  { id: 1, name: "Alex", img: "/characters/Alex.png" },
  { id: 2, name: "Rahul", img: "/characters/Rahul.png" },
  { id: 3, name: "Manasvi", img: "/characters/Manasvi.png" },
  { id: 4, name: "Sam", img: "/characters/Sam.png" },
  { id: 5, name: "Thomas", img: "/characters/Thomas.png" },
  { id: 6, name: "Leo", img: "/characters/Leo.png" },
  { id: 7, name: "Jennifer", img: "/characters/Jennifer.png" },
  { id: 8, name: "Mia", img: "/characters/Mia.png" },
];

export default function CreateStory() {
  const [objective, setObjective] = useState("");
  const [selected, setSelected] = useState(null);
  const [bgOpen, setBgOpen] = useState(false);
  const [backgroundsSelected, setBackgroundsSelected] = useState([]);
  const [script, setScript] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [voiceSpeed, setVoiceSpeed] = useState(0.7);
  const [customBackgrounds, setCustomBackgrounds] = useState([]);
  const [uploadingBg, setUploadingBg] = useState(false);
  const router = useRouter();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-200 dark:from-black dark:to-zinc-900">
        <p className="animate-pulse text-xl font-semibold text-indigo-600">Generating story… please wait</p>
      </div>
    );
  }

  const sentences = script
    .split(/\n+/) // split by actual newline characters only
    .map((s) => s.trim().replace(/^\d+[).\-\s]*/u, "")) // strip leading numbering
    .filter((s) => s.length);

  // Handle custom background upload
  const handleBackgroundUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate image file
    if (!file.type.startsWith("image/")) {
      alert("Please upload an image file");
      return;
    }

    setUploadingBg(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const imageDataUrl = event.target.result;
      const label = prompt("Enter a label for this background:");
      if (label && label.trim()) {
        const customBg = {
          id: `custom-${Date.now()}`,
          name: label.trim(),
          img: imageDataUrl, // Base64 data URL
          isCustom: true,
        };
        setCustomBackgrounds((prev) => [...prev, customBg]);
      }
      setUploadingBg(false);
      // Reset file input
      e.target.value = "";
    };
    reader.onerror = () => {
      alert("Error reading image file");
      setUploadingBg(false);
    };
    reader.readAsDataURL(file);
  };

  // Remove custom background
  const removeCustomBackground = (id) => {
    setCustomBackgrounds((prev) => prev.filter((bg) => bg.id !== id));
    // Also remove from selected if it was selected
    setBackgroundsSelected((prev) => prev.filter((bg) => bg.id !== id));
  };

  const backgrounds = [
    { id: "bedroom", name: "Bedroom", img: "/backgrounds/bedroom.png" },
    { id: "classroom", name: "Classroom", img: "/backgrounds/classroom.png" },
    { id: "dining", name: "Dining", img: "/backgrounds/dining.png" },
    { id: "kitchen", name: "Kitchen", img: "/backgrounds/kitchen.png" },
    { id: "playground", name: "Playground", img: "/backgrounds/playground.png" },
  ];

  // Combine default and custom backgrounds
  const allBackgrounds = [...backgrounds, ...customBackgrounds];

  return (
    <div className="relative flex min-h-screen w-full items-start justify-center overflow-y-auto bg-gradient-to-br from-zinc-50 to-zinc-200 py-8 px-4 dark:from-black dark:to-zinc-900">
      <form
        className="relative w-full max-w-lg space-y-6 rounded-xl bg-white/90 p-6 shadow-xl backdrop-blur dark:bg-zinc-800/70 text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (loading) return;
          if (!selected || backgroundsSelected.length === 0 || sentences.length === 0) return;
          setLoading(true);
          try {
            const res = await fetch("/api/generate-story", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sentences,
                objective,
                character: selected.img,
                backgrounds: backgroundsSelected.map((b) => b.img),
                voiceSpeed,
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              console.error("API error", data);
              alert(data.error || "Generation failed");
              return;
            }
            setResult(data);
            if (data.prompts && data.images) {
              router.push("/library");
            }
          } catch (err) {
            console.error(err);
            alert("Error generating story");
          } finally {
            setLoading(false);
          }
        }}
      >
          {/* Mascot inside form */}
          <div className="absolute -top-6 right-4 h-32 w-32 sm:h-40 sm:w-40 select-none pointer-events-none">
            <Image
              src="/images/mascot-creates.png"
              alt="Mascot encouraging"
              fill
              sizes="(max-width:768px) 128px, 160px"
              style={{ objectFit: "contain" }}
              priority
            />
          </div>
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            Create a Story
          </h1>

          {/* Learning objective */}
          <div className="flex flex-col gap-2">
            <label htmlFor="objective" className="font-medium text-zinc-700 dark:text-zinc-200">
              Learning Objective
            </label>
            <input
              id="objective"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Handling a noisy environment"
              className="rounded border border-zinc-300 bg-transparent px-3 py-1.5 outline-none focus:border-indigo-500 dark:border-zinc-600"
            />
          </div>

          {/* Script input */}
          <div className="flex flex-col gap-2">
            <label htmlFor="script" className="font-medium text-zinc-700 dark:text-zinc-200">
              Enter Script
            </label>
            <textarea
              id="script"
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={6}
              placeholder="Enter story lines separated by new lines or numbers..."
              className="rounded border border-zinc-300 bg-transparent px-3 py-1.5 outline-none focus:border-indigo-500 dark:border-zinc-600"
            />
          </div>

          {/* Voice Speed Slider */}
          <div className="flex flex-col gap-2">
            <label htmlFor="voiceSpeed" className="font-medium text-zinc-700 dark:text-zinc-200">
              Voice Speed: {voiceSpeed.toFixed(2)}x
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">0.7x</span>
              <input
                id="voiceSpeed"
                type="range"
                min="0.7"
                max="1.2"
                step="0.05"
                value={voiceSpeed}
                onChange={(e) => setVoiceSpeed(parseFloat(e.target.value))}
                className="flex-1 h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer dark:bg-zinc-700 accent-indigo-600"
              />
              <span className="text-xs text-zinc-500 dark:text-zinc-400">1.2x</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {voiceSpeed < 1.0 ? "Slower" : voiceSpeed > 1.0 ? "Faster" : "Normal"} speech
            </p>
          </div>

          {/* Pickers grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Character picker */}
            <div className="flex flex-col gap-2">
              <label className="font-medium text-zinc-700 dark:text-zinc-200">Select Character</label>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex w-full items-center justify-between rounded border border-indigo-600 px-3 py-1.5 text-indigo-700 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-900/20"
              >
                {selected ? selected.name : "Choose a character"}
                <span>▼</span>
              </button>
              {selected && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="relative h-12 w-12">
                    <Image src={selected.img} alt={selected.name} fill style={{ objectFit: "contain" }} />
                  </div>
                  <span className="text-sm text-zinc-600 dark:text-zinc-300">{selected.name}</span>
                </div>
              )}
            </div>

            {/* Background picker */}
            <div className="flex flex-col gap-2">
              <label className="font-medium text-zinc-700 dark:text-zinc-200">Select Background</label>
              <button
                type="button"
                onClick={() => setBgOpen(true)}
                className="inline-flex w-full items-center justify-between rounded border border-indigo-600 px-3 py-1.5 text-indigo-700 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-900/20"
              >
                {backgroundsSelected.length > 0 ? `${backgroundsSelected.length} selected` : "Choose backgrounds"}
                <span>▼</span>
              </button>
              {backgroundsSelected.length > 0 && (
                <div className="mt-2 flex items-center gap-2 overflow-x-auto">
                  {backgroundsSelected.map((b) => (
                    <div key={b.id} className="relative h-12 w-12 flex-shrink-0">
                      <Image src={b.img} alt={b.name} fill style={{ objectFit: "cover" }} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !selected || backgroundsSelected.length === 0 || sentences.length === 0}
            className={`w-full rounded-full px-5 py-2.5 font-medium text-white transition ${
              loading || !selected || backgroundsSelected.length === 0 || sentences.length === 0
                ? "cursor-not-allowed bg-indigo-600/60"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {loading ? "Generating..." : "Generate Story"}
          </button>

          {sentences.length > 0 && (
            <div className="rounded-lg border border-dashed border-zinc-300 p-4 dark:border-zinc-600 max-h-60 overflow-y-auto">
              <h2 className="mb-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">Preview:</h2>
              <ol className="list-decimal space-y-1 pl-4 text-sm text-zinc-700 dark:text-zinc-300">
                {sentences.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          )}

          {/* result preview removed */}
        </form>

      {/* Back */}
      <Link
        href="/"
        className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 shadow backdrop-blur transition hover:bg-white dark:bg-zinc-800/70 dark:text-zinc-200"
      >
        ← Home
      </Link>

      {/* Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6 dark:bg-zinc-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Choose Your Character</h2>
              <button onClick={() => setOpen(false)} className="text-2xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {characters.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelected(c);
                    setOpen(false);
                  }}
                  className="flex flex-col items-center gap-2 rounded-lg border border-transparent p-2 transition hover:border-indigo-500"
                >
                  <div className="relative h-24 w-24">
                    <Image src={c.img} alt={c.name} fill style={{ objectFit: "contain" }} />
                  </div>
                  <span className="text-sm font-medium">{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Background modal */}
      {bgOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6 dark:bg-zinc-800 flex flex-col gap-4 max-h-[90vh]">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Choose Backgrounds</h2>
              <button onClick={() => setBgOpen(false)} className="text-2xl leading-none">×</button>
            </div>
            
            {/* Upload custom background */}
            <div className="border-b border-zinc-200 dark:border-zinc-700 pb-4">
              <label className="block mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Upload Custom Background
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleBackgroundUpload}
                  disabled={uploadingBg}
                  className="block w-full text-sm text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 dark:file:bg-indigo-900/20 dark:file:text-indigo-300"
                />
                {uploadingBg && <span className="text-sm text-zinc-500">Uploading...</span>}
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Upload an image and add a label. It will be available for this session.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 overflow-y-auto max-h-96 pr-2">
              {allBackgrounds.map((b) => {
                const selected = backgroundsSelected.some((bg) => bg.id === b.id);
                return (
                  <div key={b.id} className="relative">
                    <button
                      onClick={() => {
                        setBackgroundsSelected((prev) => {
                          if (selected) {
                            return prev.filter((bg) => bg.id !== b.id);
                          }
                          return [...prev, b];
                        });
                      }}
                      className={`relative w-full rounded-lg border p-2 transition ${selected ? "border-indigo-600" : "border-transparent hover:border-indigo-500"}`}
                    >
                      <div className="relative h-24 w-full">
                        {b.isCustom ? (
                          <img src={b.img} alt={b.name} className="h-full w-full object-cover rounded" />
                        ) : (
                          <Image src={b.img} alt={b.name} fill style={{ objectFit: "cover" }} />
                        )}
                      </div>
                      <span className="mt-2 block text-center text-sm font-medium">{b.name}</span>
                      {selected && (
                        <div className="absolute right-2 top-2 h-5 w-5 rounded-full bg-indigo-600 text-xs font-bold text-white flex items-center justify-center">
                          ✓
                        </div>
                      )}
                    </button>
                    {b.isCustom && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCustomBackground(b.id);
                        }}
                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500 text-white text-xs flex items-center justify-center hover:bg-red-600"
                        title="Remove custom background"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => setBgOpen(false)}
              className="self-end rounded bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
