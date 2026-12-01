"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const BG_STYLES = [
  {
    id: "oem_white",
    label: "Studio e Bardhë",
    sub: "Cyclorama OEM",
    swatch: "bg-gradient-to-b from-[#F4F5F7] to-[#E2E5E9]",
  },
  {
    id: "concrete",
    label: "Showroom Beton",
    sub: "Arkitekturë gri",
    swatch: "bg-gradient-to-b from-[#9CA3AF] to-[#6B7280]",
  },
  {
    id: "obsidian",
    label: "Studio e Errët",
    sub: "Kontrast sportiv",
    swatch: "bg-gradient-to-b from-[#27272A] to-[#09090B]",
  },
];

export default function StudioUploadPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("85");
  const [location, setLocation] = useState("Aeroporti i Prishtinës");
  const [horsepower, setHorsepower] = useState("190 HP");
  const [transmission, setTransmission] = useState("Automatik");
  const [fuel, setFuel] = useState("Diesel");
  const [seats, setSeats] = useState("5");
  const [description, setDescription] = useState("");
  const [bgStyle, setBgStyle] = useState("oem_white");

  const [files, setFiles] = useState<File[]>([]);
  const [localPreviews, setLocalPreviews] = useState<string[]>([]);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [generatedPreviews, setGeneratedPreviews] = useState<string[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [viewMode, setViewMode] = useState<"studio" | "original">("studio");
  const [isDragging, setIsDragging] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const valid = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) return;

    const merged = [...files, ...valid].slice(0, 5);
    setFiles(merged);
    setLocalPreviews(merged.map((f) => URL.createObjectURL(f)));
    setGeneratedPreviews([]);
    setBatchId(null);
    setActiveIdx(0);
    setErrorMsg(null);
  };

  const removePhoto = (index: number) => {
    const updated = files.filter((_, idx) => idx !== index);
    setFiles(updated);
    setLocalPreviews(updated.map((f) => URL.createObjectURL(f)));
    setGeneratedPreviews([]);
    setBatchId(null);
    setActiveIdx(0);
  };

  const handleRunPipeline = async () => {
    if (files.length === 0) {
      setErrorMsg("Ngarko të paktën 1 fotografi për të vazhduar.");
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const fd = new FormData();
      fd.append("action", "generate");
      fd.append("bgStyle", bgStyle);
      files.forEach((file) => fd.append("photos", file));

      const res = await fetch("/api/studio/process", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Përpunimi i fotografive dështoi.");
      }

      setBatchId(data.batchId);
      setGeneratedPreviews(data.previewUrls);
      setActiveIdx(0);
      setViewMode("studio");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gabim i papritur.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePublishListing = async () => {
    if (!batchId || generatedPreviews.length === 0) return;
    if (!name.trim()) {
      setErrorMsg("Shkruaj modelin e veturës përpara publikimit.");
      return;
    }

    setIsPublishing(true);
    setErrorMsg(null);

    try {
      const fd = new FormData();
      fd.append("action", "publish");
      fd.append("batchId", batchId);
      fd.append("name", name);
      fd.append("price", price);
      fd.append("location", location);
      fd.append("horsepower", horsepower);
      fd.append("transmission", transmission);
      fd.append("fuel", fuel);
      fd.append("seats", seats);
      fd.append("description", description);

      const res = await fetch("/api/studio/process", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Publikimi i shpalljes dështoi.");
      }

      router.push("/");
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gabim gjatë publikimit.");
    } finally {
      setIsPublishing(false);
    }
  };

  const hasStudioResult = generatedPreviews.length > 0;
  const currentPreviewSrc = hasStudioResult
    ? viewMode === "studio"
      ? generatedPreviews[activeIdx]
      : localPreviews[activeIdx]
    : localPreviews[activeIdx];

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 antialiased">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5L8.25 12l7.5-7.5"
                />
              </svg>
              <span>Katalogu</span>
            </Link>
            <span className="h-4 w-px bg-zinc-200" />
            <h1 className="text-sm font-semibold text-zinc-950 tracking-tight">
              Regjistrimi i Veturës
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {hasStudioResult && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Gati për publikim
              </span>
            )}
            <button
              type="button"
              onClick={handlePublishListing}
              disabled={!hasStudioResult || isPublishing}
              className="bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-full transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isPublishing ? "Duke publikuar..." : "Publiko shpalljen"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {errorMsg && (
          <div className="mb-6 flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-semibold text-red-800 hover:underline cursor-pointer"
            >
              Mbyll
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Media Workspace (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              {/* Stage Header */}
              <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-950">
                    Fotografitë e Veturës
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Deri në 5 fotografi (eksterier dhe interier)
                  </p>
                </div>

                {hasStudioResult && (
                  <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/70">
                    <button
                      type="button"
                      onClick={() => setViewMode("studio")}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                        viewMode === "studio"
                          ? "bg-white text-zinc-950 shadow-2xs"
                          : "text-zinc-500 hover:text-zinc-800"
                      }`}
                    >
                      Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("original")}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                        viewMode === "original"
                          ? "bg-white text-zinc-950 shadow-2xs"
                          : "text-zinc-500 hover:text-zinc-800"
                      }`}
                    >
                      Origjinale
                    </button>
                  </div>
                )}
              </div>

              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleSelectFiles(e.target.files)}
              />

              {/* Main Stage / Dropzone */}
              <div className="p-6">
                {files.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleSelectFiles(e.dataTransfer.files);
                    }}
                    className={`aspect-[16/10] rounded-xl border border-dashed flex flex-col items-center justify-center text-center p-8 transition cursor-pointer ${
                      isDragging
                        ? "border-zinc-900 bg-zinc-50"
                        : "border-zinc-300 bg-[#FAFAFA] hover:border-zinc-400 hover:bg-zinc-50/70"
                    }`}
                  >
                    <div className="w-11 h-11 rounded-full bg-white border border-zinc-200 flex items-center justify-center mb-3 shadow-2xs">
                      <svg
                        className="w-5 h-5 text-zinc-700"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.75}
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                        />
                      </svg>
                    </div>
                    <p className="text-sm font-medium text-zinc-900">
                      Ngarko fotografitë e veturës
                    </p>
                    <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                      Zvarrit skedarët këtu ose kliko për të zgjedhur (JPG, PNG, WEBP — maks. 5 foto)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Primary Preview Canvas */}
                    <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-zinc-100 border border-zinc-200/80">
                      {currentPreviewSrc && (
                        <img
                          src={currentPreviewSrc}
                          alt={`Pamja ${activeIdx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      )}

                      {isProcessing && (
                        <div className="absolute inset-0 bg-white/80 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5">
                          <span className="w-5 h-5 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
                          <span className="text-xs font-medium text-zinc-800">
                            Duke përpunuar sfondin e studios...
                          </span>
                        </div>
                      )}

                      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/65 backdrop-blur-xs text-white text-[11px] font-medium">
                        {activeIdx + 1} / {files.length} •{" "}
                        {hasStudioResult
                          ? viewMode === "studio"
                            ? "Studio"
                            : "Origjinale"
                          : "E papërpunuar"}
                      </div>
                    </div>

                    {/* 5-Slot Thumbnail Filmstrip */}
                    <div className="grid grid-cols-5 gap-2.5">
                      {Array.from({ length: 5 }).map((_, idx) => {
                        const thumbSrc = hasStudioResult
                          ? generatedPreviews[idx] || localPreviews[idx]
                          : localPreviews[idx];
                        const isActive = activeIdx === idx && Boolean(thumbSrc);

                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              if (thumbSrc) {
                                setActiveIdx(idx);
                              } else if (!isProcessing) {
                                fileInputRef.current?.click();
                              }
                            }}
                            className={`group relative aspect-[4/3] rounded-lg overflow-hidden border transition cursor-pointer ${
                              thumbSrc
                                ? isActive
                                  ? "border-zinc-950 ring-1 ring-zinc-950"
                                  : "border-zinc-200 hover:border-zinc-400"
                                : "border-dashed border-zinc-200 bg-[#FAFAFA] hover:border-zinc-300 flex items-center justify-center"
                            }`}
                          >
                            {thumbSrc ? (
                              <>
                                <img
                                  src={thumbSrc}
                                  alt={`Foto ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removePhoto(idx);
                                  }}
                                  aria-label="Hiq foton"
                                  className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-5 h-5 rounded-full bg-zinc-950/80 text-white text-[10px] flex items-center justify-center transition cursor-pointer"
                                >
                                  ✕
                                </button>
                              </>
                            ) : (
                              <span className="text-zinc-400 text-base font-light">
                                +
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Studio Environment Bar */}
              <div className="px-6 py-4 bg-[#FAFAFA] border-t border-zinc-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {BG_STYLES.map((style) => {
                    const active = bgStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setBgStyle(style.id)}
                        className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? "bg-white border-zinc-950 shadow-2xs"
                            : "bg-white/60 border-zinc-200/80 hover:bg-white"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border border-black/10 shrink-0 ${style.swatch}`}
                        />
                        <div>
                          <div className="text-xs font-semibold text-zinc-900 leading-none">
                            {style.label}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-1 leading-none">
                            {style.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleRunPipeline}
                  disabled={isProcessing || files.length === 0}
                  className="shrink-0 bg-[#D6FF00] hover:bg-[#c8f000] disabled:bg-zinc-200 disabled:text-zinc-400 text-zinc-950 text-xs font-bold px-5 py-3 rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
                >
                  {isProcessing
                    ? "Duke gjeneruar..."
                    : hasStudioResult
                    ? "Rigjenero Studio"
                    : "Apliko Studion"}
                </button>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Vehicle Specifications Form (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div className="pb-4 mb-5 border-b border-zinc-100">
              <h2 className="text-sm font-semibold text-zinc-950">
                Specifikimet e Veturës
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Të dhënat që shfaqen në kartën e qirasë
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Marka dhe modeli <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="p.sh. Mercedes-Benz C220d AMG"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Çmimi ditor (€)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Fuqia motorike
                  </label>
                  <input
                    type="text"
                    value={horsepower}
                    onChange={(e) => setHorsepower(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Transmisioni
                  </label>
                  <select
                    value={transmission}
                    onChange={(e) => setTransmission(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  >
                    <option value="Automatik">Automatik</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Karburanti
                  </label>
                  <select
                    value={fuel}
                    onChange={(e) => setFuel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  >
                    <option value="Diesel">Diesel</option>
                    <option value="Benzinë">Benzinë</option>
                    <option value="Elektrike">Elektrike</option>
                    <option value="Hibrid">Hibrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Ulëset
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={9}
                    value={seats}
                    onChange={(e) => setSeats(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Vendndodhja e marrjes
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Përshkrimi
                </label>
                <textarea
                  rows={3}
                  placeholder="Pajisjet kryesore, gjendja dhe kushtet e qirasë..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition resize-none"
                />
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-zinc-100">
              <button
                type="button"
                onClick={handlePublishListing}
                disabled={!hasStudioResult || isPublishing}
                className="w-full bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-100 disabled:text-zinc-400 text-white text-sm font-semibold py-3 rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
              >
                {isPublishing ? "Duke publikuar..." : "Publiko në Katalog"}
              </button>
              {!hasStudioResult && (
                <p className="text-[11px] text-zinc-400 text-center mt-2">
                  Gjenero fillimisht fotografitë e studios për të aktivizuar publikimin.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}