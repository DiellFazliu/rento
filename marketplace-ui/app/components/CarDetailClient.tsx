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
        // Fallback
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-gray-900 font-sans flex justify-center sm:py-8 sm:px-4">
      <div className="w-full max-w-2xl bg-white sm:rounded-[36px] sm:shadow-[0_12px_45px_rgba(0,0,0,0.06)] sm:border sm:border-gray-100 overflow-hidden flex flex-col">
        {/* HERO IMAGE SLIDER */}
        <div
          className="relative w-full aspect-[16/11] bg-[#F4F5F7] overflow-hidden select-none group"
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
                  className="object-cover object-[50%_54%] scale-[1.22]"
                  priority={idx === 0}
                />
              </div>
            ))}
          </div>

          <Link
            href="/"
            aria-label="Kthehu mbrapa"
            className="absolute top-4 left-4 w-11 h-11 rounded-full bg-white/95 backdrop-blur-md shadow-md flex items-center justify-center text-gray-900 hover:bg-white transition z-20"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              className="w-5 h-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
              />
            </svg>
          </Link>

          <div className="absolute top-4 right-4 flex items-center gap-2.5 z-20">
            <button
              type="button"
              onClick={() => setLiked((p) => !p)}
              aria-label="Ruaj veturën"
              className="w-11 h-11 rounded-full bg-white/95 backdrop-blur-md shadow-md flex items-center justify-center hover:bg-white transition cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className={`w-5 h-5 transition-colors ${
                  liked
                    ? "fill-[#D6FF00] stroke-gray-900"
                    : "fill-none stroke-gray-900"
                }`}
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Shpërndaj"
              className="w-11 h-11 rounded-full bg-white/95 backdrop-blur-md shadow-md flex items-center justify-center hover:bg-white transition cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="w-5 h-5 text-gray-900"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                />
              </svg>
            </button>
          </div>

          {copied && (
            <div className="absolute top-17 right-4 px-3 py-1.5 rounded-full bg-gray-900 text-white text-xs font-semibold shadow z-30">
              Linku u kopjua!
            </div>
          )}

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Fotoja e mëparshme"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-gray-900 shadow-md flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white transition z-20 font-bold"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Fotoja tjetër"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-gray-900 shadow-md flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white transition z-20 font-bold"
              >
                ›
              </button>
            </>
          )}

          <div className="absolute bottom-8 left-4 px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 z-20">
            <span>📷</span>
            <span>
              {currentIndex + 1}/{total}
            </span>
          </div>

          {total > 1 && (
            <div className="absolute bottom-8 right-4 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-sm z-20">
              {car.images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Fotoja ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === currentIndex
                      ? "w-4 bg-[#D6FF00]"
                      : "w-1.5 bg-white/75 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* SHEET I BARDHË */}
        <div className="relative -mt-6 bg-white rounded-t-[32px] px-6 pt-7 pb-8 flex-1 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-1.5">
            <h1 className="text-[28px] sm:text-3xl font-black text-gray-950 tracking-tight leading-tight">
              {car.name}
            </h1>

            {car.agencyLogo && (
              <div className="h-10 px-3 rounded-2xl bg-[#F7F8FA] border border-gray-100 flex items-center justify-center shrink-0">
                <img
                  src={car.agencyLogo}
                  alt="Logoja e agjencisë"
                  className="h-6 w-auto max-w-[90px] object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-sm mb-6">
            <span className="text-[#D4F500] text-lg leading-none">★</span>
            <span className="font-extrabold text-gray-900">
              {car.rating.toFixed(2)}
            </span>
            <span className="text-gray-400 font-medium">
              ({car.reviewsCount} reviews)
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-start sm:gap-10 pb-6 border-b border-gray-100 text-sm font-bold text-gray-800">
            <div className="flex items-center gap-2">
              <span>⚡</span>
              <span>{car.horsepower}</span>
            </div>
            <div className="flex items-center gap-2">
              <span>⚙️</span>
              <span>{car.transmission}</span>
            </div>
            <div className="flex items-center gap-2">
              <span>⛽</span>
              <span>{car.fuel}</span>
            </div>
          </div>

          <div className="my-6 bg-[#F6F7F9] rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#EEFF99] flex items-center justify-center shrink-0">
                🛡️
              </div>
              <div>
                <div className="text-[15px] font-extrabold text-gray-900">
                  24/7 Roadside Assistance
                </div>
                <div className="text-xs sm:text-sm text-gray-500 font-medium">
                  Në çdo kohë, kudo në Kosovë
                </div>
              </div>
            </div>

            <div className="w-7 h-7 rounded-full bg-[#D6FF00] flex items-center justify-center text-gray-950 font-black text-xs shrink-0">
              ✓
            </div>
          </div>

          <div className="mb-7">
            <h2 className="text-base font-extrabold text-gray-950 mb-2">
              Detajet e veturës
            </h2>
            <p
              className={`text-sm sm:text-[15px] text-gray-500 leading-relaxed ${
                expandedDesc ? "" : "line-clamp-2"
              }`}
            >
              {car.description}
            </p>
            <button
              type="button"
              onClick={() => setExpandedDesc((prev) => !prev)}
              className="mt-2 inline-flex items-center gap-1 text-sm font-extrabold text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <span>{expandedDesc ? "Lexo më pak" : "Lexo më shumë"}</span>
              <span
                className={`transition-transform duration-200 ${
                  expandedDesc ? "rotate-180" : ""
                }`}
              >
                ⌄
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 pb-6 border-b border-gray-100 mt-auto">
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black text-[#C4EC00] tracking-tight">
                €{car.price}
              </span>
              <span className="text-base text-gray-400 font-medium">/ ditë</span>
            </div>

            <Link
              href={`/cars/${encodeURIComponent(car.id)}/checkout`}
              className="bg-[#D6FF00] hover:bg-[#c8f000] active:scale-[0.99] text-gray-950 font-extrabold px-7 py-4 rounded-full text-sm sm:text-base transition-all inline-flex items-center gap-2 shadow-sm"
            >
              <span>Rezervo tani</span>
              <span>→</span>
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-5 text-xs font-bold text-gray-700">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#F6F7F9] flex items-center justify-center shrink-0">
                🛡️
              </div>
              <span className="leading-tight">Sigurim i përfshirë</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#F6F7F9] flex items-center justify-center shrink-0">
                ⛽
              </div>
              <span className="leading-tight">Kilometra të përfshira</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#F6F7F9] flex items-center justify-center shrink-0">
                💳
              </div>
              <span className="leading-tight">Pagesë e sigurt</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}