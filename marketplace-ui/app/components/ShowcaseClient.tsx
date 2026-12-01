"use client";

import Link from "next/link";
import { useState, useRef } from "react";

export interface ShowcasePair {
  id: string;
  title: string;
  angle: string;
  bgStyle: string;
  beforeImg: string;
  afterImg: string;
  beforeAlign: {
    scale: number;
    translateX: number; // në %
    translateY: number; // në %
    rotate: number; // në gradë CSS
  };
  plateFocus: string;
  wheelFocus: string;
  glassFocus: string;
}

function getSafeWheelFocus(rawFocus?: string): string {
  if (!rawFocus) return "28% 76%";
  const parts = rawFocus.trim().split(/\s+/);
  const yVal = parseFloat(parts[1] || "0");
  // Nëse koordinata Y është lart (te grila/kofano), detyroje poshtë te goma & reflektimi
  if (Number.isNaN(yVal) || yVal < 62) {
    return "28% 76%";
  }
  return rawFocus;
}

function getSafeGlassFocus(rawFocus?: string): string {
  if (!rawFocus) return "50% 30%";
  const parts = rawFocus.trim().split(/\s+/);
  const yVal = parseFloat(parts[1] || "50");
  if (Number.isNaN(yVal) || yVal > 45) {
    return "50% 30%";
  }
  return rawFocus;
}

export default function ShowcaseClient({
  pairs,
}: {
  pairs: ShowcasePair[];
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomMode, setZoomMode] = useState<"after" | "before">("after");

  const current = pairs[activeIdx] ?? pairs[0];
  const initialAlignment = pairs[0]?.beforeAlign ?? {
    scale: 1,
    translateX: 0,
    translateY: 0,
    rotate: 0,
  };
  const [alignScale, setAlignScale] = useState(initialAlignment.scale);
  const [alignX, setAlignX] = useState(initialAlignment.translateX);
  const [alignY, setAlignY] = useState(initialAlignment.translateY);
  const [showAlignTools, setShowAlignTools] = useState(false);
  const [ghostOverlay, setGhostOverlay] = useState(false);
  const [copied, setCopied] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleSelectPair = (idx: number) => {
    const next = pairs[idx];
    if (!next) return;
    setActiveIdx(idx);
    setSliderPos(50);
    setAlignScale(next.beforeAlign.scale);
    setAlignX(next.beforeAlign.translateX);
    setAlignY(next.beforeAlign.translateY);
    setGhostOverlay(false);
  };

  const updateSliderFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPos((x / rect.width) * 100);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (ghostOverlay) return;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || ghostOverlay) return;
    updateSliderFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleCopyValues = () => {
    if (!current) return;
    const snippet = `beforeAlign: { scale: ${alignScale}, translateX: ${alignX}, translateY: ${alignY}, rotate: ${current.beforeAlign.rotate} },`;
    navigator.clipboard?.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const beforeTransformStyle = {
    transform: `translate(${alignX}%, ${alignY}%) rotate(${current?.beforeAlign.rotate ?? 0}deg) scale(${alignScale})`,
    transformOrigin: "center center",
  };

  if (!current) {
    return (
      <main className="min-h-screen bg-white px-4 pt-16 text-zinc-900">
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-semibold">Showcase i Rento</h1>
          <p className="mt-4 text-zinc-500">
            Krahasimet shfaqen pasi vetura të publikohet në katalog.
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="bg-white text-zinc-900 antialiased">
      {/* SCREENSHOT 1: Hero + Interactive Before / After Slider */}
      <section className="min-h-[calc(100vh-4rem)] max-w-7xl mx-auto px-4 sm:px-8 py-5 flex flex-col justify-between gap-4">
        {/* Header & Controls Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 leading-tight">
              Nga foto e zakonshme në rrugë, në standard showroom-i.
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Tërhiq shiritin mbi imazh për të parë izolimin 1:1, unifikimin e
              ndriçimit, reflektimin dhe targën e ribranduar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 shrink-0">
            <button
              type="button"
              onClick={() => {
                setGhostOverlay(false);
                setSliderPos(15);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-medium transition cursor-pointer"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => {
                setGhostOverlay(false);
                setSliderPos(50);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-medium transition cursor-pointer"
            >
              50 / 50
            </button>
            <button
              type="button"
              onClick={() => {
                setGhostOverlay(false);
                setSliderPos(85);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-medium transition cursor-pointer"
            >
              Origjinale
            </button>
            <button
              type="button"
              onClick={() => setShowAlignTools((p) => !p)}
              className={`px-2.5 py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                showAlignTools
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
              }`}
            >
              Kalibrim 1:1
            </button>
          </div>
        </div>

        {/* Car Tabs */}
        {pairs.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            {pairs.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPair(idx)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer border ${
                  activeIdx === idx
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
                }`}
              >
                {item.title}
              </button>
            ))}
          </div>
        )}

        {/* Paneli i Kalibrimit me Ghost Overlay */}
        {showAlignTools && (
          <div className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGhostOverlay((p) => !p)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer border ${
                    ghostOverlay
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-800 border-zinc-300 hover:bg-zinc-100"
                  }`}
                >
                  {ghostOverlay
                    ? "✓ Ghost Overlay Aktiv (50%)"
                    : "Aktivizo Ghost Overlay (50%)"}
                </button>
                <span className="text-zinc-500">
                  Puthit rrotat dhe targën e fotos origjinale mbi atë të studios.
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyValues}
                className="px-3 py-1.5 rounded-lg bg-white border border-zinc-300 hover:bg-zinc-100 font-medium text-zinc-800 transition cursor-pointer"
              >
                {copied ? "✓ U kopjua!" : "Kopjo vlerat"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex justify-between font-medium text-zinc-700 mb-1">
                  <span>Zmadhimi (Scale)</span>
                  <span>{alignScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.4}
                  step={0.01}
                  value={alignScale}
                  onChange={(e) => setAlignScale(parseFloat(e.target.value))}
                  className="w-full accent-zinc-900"
                />
              </div>
              <div>
                <div className="flex justify-between font-medium text-zinc-700 mb-1">
                  <span>Pozicioni X</span>
                  <span>{alignX.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={0.5}
                  value={alignX}
                  onChange={(e) => setAlignX(parseFloat(e.target.value))}
                  className="w-full accent-zinc-900"
                />
              </div>
              <div>
                <div className="flex justify-between font-medium text-zinc-700 mb-1">
                  <span>Pozicioni Y</span>
                  <span>{alignY.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={0.5}
                  value={alignY}
                  onChange={(e) => setAlignY(parseFloat(e.target.value))}
                  className="w-full accent-zinc-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* Korniza 16:10 e përshtatur që të futet e plotë në ekranin 1 */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className={`relative w-full flex-1 min-h-[340px] max-h-[68vh] aspect-[16/10] max-w-5xl mx-auto rounded-3xl overflow-hidden border border-zinc-200 bg-white select-none touch-none shadow-sm ${
            ghostOverlay ? "cursor-default" : "cursor-ew-resize"
          }`}
        >
          {/* AFTER IMAGE (Studio AI) */}
          <img
            src={current.afterImg}
            alt={`${current.title} - Studio AI`}
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain bg-white"
          />

          {/* BEFORE IMAGE (Origjinale) */}
          <div
            style={
              ghostOverlay
                ? { opacity: 0.52 }
                : { clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }
            }
            className="absolute inset-0 w-full h-full bg-zinc-100/80 overflow-hidden"
          >
            <img
              src={current.beforeImg}
              alt={`${current.title} - Origjinale`}
              draggable={false}
              style={beforeTransformStyle}
              className="w-full h-full object-contain"
            />
          </div>

          {/* Etiketat Before / After */}
          <div className="absolute top-4 left-4 z-10 px-3 py-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md text-white text-[11px] font-semibold tracking-wider uppercase pointer-events-none">
            Origjinale (Para)
          </div>
          <div className="absolute top-4 right-4 z-10 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-zinc-200 text-zinc-900 text-[11px] font-semibold tracking-wider uppercase pointer-events-none shadow-xs">
            Rento Studio AI (Pas)
          </div>

          {/* Vija ndarëse & Doreza */}
          {!ghostOverlay && (
            <div
              style={{ left: `${sliderPos}%` }}
              className="absolute inset-y-0 -translate-x-1/2 w-0.5 bg-zinc-900 shadow-[0_0_12px_rgba(0,0,0,0.25)] pointer-events-none z-20"
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-11 h-11 rounded-full bg-white border-2 border-zinc-900 shadow-lg flex items-center justify-center text-zinc-900">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  className="w-4 h-4"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8.25 15 5.25 12l3-3m7.5 6 3-3-3-3"
                  />
                </svg>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SCREENSHOT 2: Zoom 3x Details + CTA Banner */}
      <section className="min-h-[calc(100vh-4rem)] max-w-7xl mx-auto px-4 sm:px-8 py-8 border-t border-zinc-200/80 flex flex-col justify-between gap-8">
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
                Inspektimi në detaje (Zoom 3x)
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                Krahasoni fiks të njëjtën zonë para dhe pas përpunimit pa
                ndryshuar pozicioni.
              </p>
            </div>

            <div className="inline-flex p-1 rounded-full bg-zinc-100 border border-zinc-200 self-start">
              <button
                type="button"
                onClick={() => setZoomMode("after")}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  zoomMode === "after"
                    ? "bg-zinc-900 text-white shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Rezultati Studio AI
              </button>
              <button
                type="button"
                onClick={() => setZoomMode("before")}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  zoomMode === "before"
                    ? "bg-zinc-900 text-white shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Fotoja Origjinale
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01 • Plate Branding",
                title: "Ribrandim me perspektivë 3D",
                desc: "Detekton 4 qoshet e targës aktuale dhe projekton targën RENTO sipas këndit të parakolpit, duke fshehur të dhënat private të targës së vjetër.",
                tag: "3D Homography Warp",
                focus: current.plateFocus || "50% 62%",
                zoom: 3.1,
              },
              {
                step: "02 • Konturet & Xhamat",
                title: "Segmentim pa mbetje sfondi",
                desc: "Pastron reflektimet e jashtme mbi xhama dhe pasqyra, duke ruajtur vijat e mprehta të karrocerisë pa efektin e prerjes artificiale.",
                tag: "Sub-pixel Alpha Mask",
                focus: getSafeGlassFocus(current.glassFocus),
                zoom: 2.6,
              },
              {
                step: "03 • Kontakt & Reflektim",
                title: "Hije kontakti dhe pasqyrim",
                desc: "Gjeneron hijen e saktë nën goma dhe reflektim të butë në dyshemenë e studios që vetura të mos duket sikur noton në sfond.",
                tag: "Ambient Ground Shadow",
                focus: getSafeWheelFocus(current.wheelFocus),
                zoom: 2.7,
              },
            ].map((card) => (
              <div
                key={card.step}
                className="bg-white rounded-2xl border border-zinc-200/90 overflow-hidden flex flex-col shadow-2xs"
              >
                <div className="relative aspect-[16/10] bg-zinc-50 overflow-hidden border-b border-zinc-100">
                  <div
                    style={{
                      transform: `scale(${card.zoom})`,
                      transformOrigin: card.focus,
                    }}
                    className="w-full h-full transition-transform duration-300"
                  >
                    <img
                      src={
                        zoomMode === "after"
                          ? current.afterImg
                          : current.beforeImg
                      }
                      alt={card.title}
                      style={
                        zoomMode === "before" ? beforeTransformStyle : undefined
                      }
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-white/95 backdrop-blur-xs border border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-900 shadow-2xs">
                    {card.step}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-950">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-zinc-600 mt-1.5 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-zinc-100 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400 font-medium">Teknologjia</span>
                    <span className="font-semibold text-zinc-800 bg-zinc-100 px-2.5 py-0.5 rounded-md">
                      {card.tag}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA Banner */}
        <div className="rounded-3xl bg-zinc-950 text-white p-7 sm:p-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
              Gati për ta transformuar flotën tuaj?
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-2 leading-relaxed">
              Ngarkoni fotot e veturave tuaja dhe zgjidhni sfondin e studios
              (OEM White, Concrete, Obsidian ose Warm Taupe) me ribrandim
              automatik të targës.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/studio/upload"
              className="px-5 py-3 rounded-full bg-white hover:bg-zinc-100 text-zinc-950 text-xs sm:text-sm font-semibold transition"
            >
              Hap Studio AI
            </Link>
            <Link
              href="/"
              className="px-5 py-3 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white text-xs sm:text-sm font-medium transition"
            >
              Shiko Katalogun
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}