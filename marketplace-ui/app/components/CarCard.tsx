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
      className="group bg-white rounded-2xl border border-zinc-200/80 overflow-hidden hover:border-zinc-300 hover:shadow-[0_6px_24px_rgba(0,0,0,0.04)] transition-all duration-200 flex flex-col"
    >
      {/* Image Slider */}
      <div
        className="relative w-full aspect-[16/10] bg-zinc-100 overflow-hidden select-none"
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
                className="object-cover object-[50%_54%] scale-[1.18] group-hover:scale-[1.22] transition-transform duration-500"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                priority={priority && idx === 0}
              />
            </div>
          ))}
        </div>

        {/* Agency Logo */}
        {car.agencyLogo && (
          <div className="absolute top-3 left-3 h-7 px-2 rounded-md bg-white/95 backdrop-blur-xs border border-zinc-200/70 flex items-center justify-center z-20">
            <img
              src={car.agencyLogo}
              alt={`${car.name} agency logo`}
              className="h-4 w-auto max-w-[72px] object-contain"
            />
          </div>
        )}

        {/* Save Button */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setLiked((prev) => !prev);
          }}
          aria-label="Ruaj veturën"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs border border-zinc-200/60 flex items-center justify-center hover:bg-white transition z-20 cursor-pointer"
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

        {/* Image Counter */}
        {total > 1 && (
          <div className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded-md bg-zinc-950/65 backdrop-blur-xs text-[11px] font-medium text-white z-20">
            {currentIndex + 1} / {total}
          </div>
        )}

        {/* Navigation Arrows & Dots */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Fotoja e mëparshme"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/95 text-zinc-900 border border-zinc-200/70 flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white transition z-20 cursor-pointer"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.2}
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
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/95 text-zinc-900 border border-zinc-200/70 flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white transition z-20 cursor-pointer"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.25 4.5l7.5 7.5-7.5 7.5"
                />
              </svg>
            </button>

            <div className="absolute bottom-2.5 right-3 flex items-center gap-1 px-1.5 py-1 rounded-full bg-zinc-950/45 backdrop-blur-xs z-20">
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
                  className={`h-1 rounded-full transition-all cursor-pointer ${
                    idx === currentIndex
                      ? "w-3.5 bg-white"
                      : "w-1 bg-white/60 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="text-base font-semibold text-zinc-950 tracking-tight truncate">
            {car.name}
          </h3>
          <div className="flex items-center gap-1 text-xs font-medium text-zinc-700 shrink-0 pt-0.5">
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
            <span>{car.rating.toFixed(2)}</span>
          </div>
        </div>

        <p className="text-xs text-zinc-500 truncate mb-3">{car.location}</p>

        {/* Clean Spec Row */}
        <div className="flex items-center gap-2 text-xs text-zinc-600 pb-4 mb-3 border-b border-zinc-100">
          <span>{car.transmission}</span>
          <span className="text-zinc-300">•</span>
          <span>{car.horsepower}</span>
          {car.fuel && (
            <>
              <span className="text-zinc-300">•</span>
              <span>{car.fuel}</span>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-auto">
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-bold text-zinc-950 tracking-tight">
              €{car.price}
            </span>
            <span className="text-xs text-zinc-500">/ ditë</span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-100 group-hover:bg-zinc-950 text-zinc-900 group-hover:text-white text-xs font-medium transition-colors">
            <span>Detajet</span>
            <svg
              className="w-3.5 h-3.5"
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
          </span>
        </div>
      </div>
    </Link>
  );
}