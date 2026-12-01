"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useRef } from "react";
import { CarListing } from "../lib/cars";

export default function CarDetailClient({ car }: { car: CarListing }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [copied, setCopied] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const total = car.images.length;

  const prevSlide = () => {
    setCurrentIndex((prev) => (prev === 0 ? total - 1 : prev - 1));
  };

  const nextSlide = () => {
    setCurrentIndex((prev) => (prev === total - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || total <= 1) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 35) {
      if (diff > 0) nextSlide();
      else prevSlide();
    }
    touchStartX.current = null;
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: car.name, url });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 bg-[#FAFAFA] text-zinc-900 antialiased flex flex-col justify-center py-8">
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between mb-5">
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
            <span>Kthehu te katalogu</span>
          </Link>

          <div className="flex items-center gap-2">
            {copied && (
              <span className="text-xs font-medium text-zinc-600 bg-zinc-100 px-2.5 py-1 rounded-md">
                Linku u kopjua
              </span>
            )}

            <button
              type="button"
              onClick={handleShare}
              aria-label="Shpërndaj"
              className="w-9 h-9 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 flex items-center justify-center text-zinc-700 transition cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                className="w-4 h-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setLiked((p) => !p)}
              aria-label="Ruaj veturën"
              className="w-9 h-9 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 flex items-center justify-center transition cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className={`w-4 h-4 transition-colors ${
                  liked
                    ? "fill-zinc-950 stroke-zinc-950"
                    : "fill-none stroke-zinc-700"
                }`}
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Main Two-Column Container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
          {/* Left Column: Image Gallery */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden flex flex-col justify-between">
            <div
              className="relative w-full flex-1 min-h-[340px] sm:min-h-[430px] bg-zinc-50 overflow-hidden select-none group"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <div
                className="flex w-full h-full transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${currentIndex * 100}%)` }}
              >
                {car.images.map((src, idx) => (
                  <div
                    key={src}
                    className="relative w-full h-full shrink-0 overflow-hidden"
                  >
                    <Image
                      src={src}
                      alt={`${car.name} - foto ${idx + 1}`}
                      fill
                      unoptimized
                      className="object-contain p-4"
                      priority={idx === 0}
                    />
                  </div>
                ))}
              </div>

              {total > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Fotoja e mëparshme"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-zinc-200/80 text-zinc-900 flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white transition z-20 cursor-pointer"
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
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Fotoja tjetër"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-zinc-200/80 text-zinc-900 flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white transition z-20 cursor-pointer"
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
                        d="M8.25 4.5l7.5 7.5-7.5 7.5"
                      />
                    </svg>
                  </button>
                </>
              )}

              <div className="absolute bottom-3.5 left-3.5 px-2.5 py-1 rounded-md bg-zinc-950/65 backdrop-blur-xs text-white text-xs font-medium z-20">
                {currentIndex + 1} / {total}
              </div>
            </div>

            {/* Thumbnail Strip */}
            {total > 1 && (
              <div className="p-3.5 bg-white border-t border-zinc-100 flex items-center gap-2.5 overflow-x-auto">
                {car.images.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`relative w-20 aspect-[16/10] rounded-lg overflow-hidden border shrink-0 transition cursor-pointer bg-zinc-50 ${
                      idx === currentIndex
                        ? "border-zinc-950 ring-1 ring-zinc-950"
                        : "border-zinc-200 opacity-70 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={src}
                      alt={`Miniaturë ${idx + 1}`}
                      fill
                      unoptimized
                      className="object-contain p-1"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Vehicle Details Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 p-6 sm:p-7 flex flex-col justify-between">
            <div>
              {/* Title & Rating */}
              <div className="flex items-start justify-between gap-3 pb-5 border-b border-zinc-100">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 mb-1.5">
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-900">
                      <svg
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        className="w-3.5 h-3.5 text-zinc-900"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401z"
                          clipRule="evenodd"
                        />
                      </svg>
                      {car.rating.toFixed(2)}
                    </span>
                    <span>({car.reviewsCount})</span>
                    <span className="text-zinc-300">•</span>
                    <span className="truncate">{car.location}</span>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-950 tracking-tight truncate">
                    {car.name}
                  </h1>
                </div>

                {car.agencyLogo && (
                  <div className="h-9 px-3 rounded-lg bg-[#FAFAFA] border border-zinc-200/80 flex items-center justify-center shrink-0">
                    <img
                      src={car.agencyLogo}
                      alt="Logoja e agjencisë"
                      className="h-5 w-auto max-w-[84px] object-contain"
                    />
                  </div>
                )}
              </div>

              {/* Specifications Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-zinc-100">
                <div>
                  <div className="text-xs text-zinc-400">Fuqia</div>
                  <div className="text-sm font-medium text-zinc-950 mt-1">
                    {car.horsepower}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Transmisioni</div>
                  <div className="text-sm font-medium text-zinc-950 mt-1">
                    {car.transmission}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Karburanti</div>
                  <div className="text-sm font-medium text-zinc-950 mt-1">
                    {car.fuel}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Kapaciteti</div>
                  <div className="text-sm font-medium text-zinc-950 mt-1">
                    {car.seats || 5} ulëse
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="py-5 border-b border-zinc-100">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-950 mb-2">
                  Përshkrimi
                </h2>
                <p
                  className={`text-sm text-zinc-600 leading-relaxed ${
                    expandedDesc ? "" : "line-clamp-3"
                  }`}
                >
                  {car.description}
                </p>
                {car.description && car.description.length > 140 && (
                  <button
                    type="button"
                    onClick={() => setExpandedDesc((prev) => !prev)}
                    className="mt-2 text-xs font-semibold text-zinc-900 hover:underline cursor-pointer"
                  >
                    {expandedDesc ? "Shfaq më pak" : "Lexo të plotë"}
                  </button>
                )}
              </div>

              {/* Included Benefits */}
              <div className="py-5 border-b border-zinc-100">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-950 mb-3">
                  Të përfshira në çmim
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-zinc-600">
                  <li className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-zinc-900 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                    <span>Asistencë rrugore 24/7</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-zinc-900 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                    <span>Sigurim bazë &amp; taksa</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-zinc-900 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                    <span>Kilometra të përfshira</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-zinc-900 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                    <span>Anulim falas (24h para)</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Booking Action Footer */}
            <div className="pt-5 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-bold text-zinc-950 tracking-tight">
                    €{car.price}
                  </span>
                  <span className="text-xs text-zinc-500">/ ditë</span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Konfirmim i menjëhershëm
                </p>
              </div>

              <Link
                href={`/cars/${encodeURIComponent(car.id)}/checkout`}
                className="bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-medium px-6 py-3.5 rounded-xl transition-colors inline-flex items-center gap-2 shrink-0"
              >
                <span>Vazhdo me rezervimin</span>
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
                    d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                  />
                </svg>
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}