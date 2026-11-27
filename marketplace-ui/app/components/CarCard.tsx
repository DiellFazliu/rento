"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useRef } from "react";
import { CarListing } from "../lib/cars";

export type { CarListing };

export default function CarCard({
  car,
  priority = false,
}: {
  car: CarListing;
  priority?: boolean;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const total = car.images.length;
  const detailHref = `/cars/${encodeURIComponent(car.id)}`;

  const prevSlide = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? total - 1 : prev - 1));
  };

  const nextSlide = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === total - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || total <= 1) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 35) {
      if (diff > 0) setCurrentIndex((prev) => (prev === total - 1 ? 0 : prev + 1));
      else setCurrentIndex((prev) => (prev === 0 ? total - 1 : prev - 1));
    }
    touchStartX.current = null;
  };

  return (
    <Link
      href={detailHref}
      className="bg-white text-gray-900 rounded-[28px] p-2.5 border border-gray-100 shadow-[0_8px_30px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_36px_rgba(0,0,0,0.08)] transition-all duration-300 group cursor-pointer flex flex-col"
    >
      {/* Slider Container */}
      <div
        className="relative w-full aspect-[16/10] rounded-[22px] bg-[#F5F6F8] overflow-hidden select-none"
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
                alt={`${car.name} - view ${idx + 1}`}
                fill
                unoptimized
                className="object-cover object-[50%_54%] scale-[1.24] group-hover:scale-[1.30] transition-transform duration-500"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                priority={priority && idx === 0}
              />
            </div>
          ))}
        </div>

        {/* Logoja e agjencisë */}
        {car.agencyLogo && (
          <div className="absolute top-3 left-3 h-9 px-2.5 rounded-xl bg-white/95 backdrop-blur-md shadow-sm border border-black/5 flex items-center justify-center z-20">
            <img
              src={car.agencyLogo}
              alt={`${car.name} agency logo`}
              className="h-5 w-auto max-w-[82px] object-contain"
            />
          </div>
        )}

        {/* Butoni i zemrës */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setLiked((prev) => !prev);
          }}
          aria-label="Ruaj veturën"
          className="absolute top-3 right-3 w-10 h-10 bg-black/35 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-black/55 transition z-20"
        >
          <svg
            viewBox="0 0 24 24"
            className={`w-5 h-5 transition-colors ${
              liked
                ? "fill-[#D6FF00] stroke-[#D6FF00]"
                : "fill-none stroke-white"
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

        {/* Pill "📷 1/N" */}
        {total > 1 && (
          <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-xl bg-black/50 backdrop-blur-md text-xs font-medium text-white flex items-center gap-1.5 z-20">
            <span>📷</span>
            <span>
              {currentIndex + 1}/{total}
            </span>
          </div>
        )}

        {/* Shigjetat & Dots */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Fotoja e mëparshme"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-gray-900 shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white transition z-20 font-bold"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Fotoja tjetër"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-gray-900 shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white transition z-20 font-bold"
            >
              ›
            </button>

            <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-1 rounded-full bg-black/35 backdrop-blur-sm z-20">
              {car.images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Shko te fotoja ${idx + 1}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCurrentIndex(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === currentIndex
                      ? "w-4 bg-[#D6FF00]"
                      : "w-1.5 bg-white/75 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Detajet */}
      <div className="px-2.5 pt-3.5 pb-2 flex flex-col flex-1">
        <div className="flex justify-between items-center gap-2 mb-2">
          <h3 className="text-[19px] font-extrabold text-gray-900 tracking-tight truncate">
            {car.name}
          </h3>
          <div className="flex items-center gap-1 text-sm font-bold text-gray-900 shrink-0">
            <span className="text-[#D4F500] text-base leading-none">★</span>
            <span>{car.rating.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-gray-500 font-medium mb-4">
          <span className="truncate max-w-[165px]">📍 {car.location}</span>
          <span>⚙️ {car.transmission}</span>
          <span>⚡ {car.horsepower}</span>
        </div>

        <div className="flex justify-between items-center pt-2 mt-auto">
          <div className="flex items-baseline gap-1">
            <span className="text-[26px] font-black text-[#C4EC00] tracking-tight">
              €{car.price}
            </span>
            <span className="text-sm text-gray-400 font-medium">/ ditë</span>
          </div>

          <span className="bg-[#F4F5F7] group-hover:bg-[#D6FF00] text-gray-900 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5">
            <span>Shiko veturën</span>
            <span>→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}