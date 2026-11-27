"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useRef } from "react";
import { CarListing } from "../lib/cars";

const PIN_COORDS = [
  { x: 54, y: 47, distance: "900 m away" },
  { x: 26, y: 34, distance: "1.2 km away" },
  { x: 74, y: 31, distance: "1.5 km away" },
  { x: 43, y: 38, distance: "650 m away" },
  { x: 71, y: 45, distance: "1.8 km away" },
  { x: 37, y: 55, distance: "1.1 km away" },
  { x: 79, y: 56, distance: "2.1 km away" },
  { x: 64, y: 36, distance: "1.4 km away" },
];

export default function MapExploreClient({ cars }: { cars: CarListing[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState("City");
  const [cityName, setCityName] = useState("Prishtinë, Kosovë");
  const [dateRange, setDateRange] = useState("13 Nov 19:00 – 20 Nov 19:00");
  const [searchingPulse, setSearchingPulse] = useState(false);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const selectCar = (idx: number) => {
    if (cars.length === 0) return;
    const safeIdx = ((idx % cars.length) + cars.length) % cars.length;
    setSelectedIndex(safeIdx);
    const cardEl = cardRefs.current[safeIdx];
    if (cardEl && carouselRef.current) {
      cardEl.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  };

  const handleSearchHere = () => {
    setSearchingPulse(true);
    setTimeout(() => setSearchingPulse(false), 600);
  };

  const toggleLike = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#ECEFED] text-gray-900 font-sans select-none flex flex-col justify-between">
      {/* HARTA VEKTORIALE FULL-SCREEN */}
      <div
        className={`fixed inset-0 w-full h-full transition-transform duration-500 ${
          searchingPulse ? "scale-[1.015]" : "scale-100"
        }`}
      >
        <svg
          viewBox="0 0 2200 1500"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
        >
          <rect width="2200" height="1500" fill="#F1F2EF" />
          <path d="M0,140 L310,210 L260,460 L0,410 Z" fill="#DCEFD2" />
          <path d="M1680,80 L2200,130 L2200,490 L1780,440 Z" fill="#DCEFD2" />
          <path d="M140,860 L480,910 L430,1260 L90,1220 Z" fill="#E3F2DB" />
          <path d="M1460,790 L1940,840 L1880,1220 L1410,1170 Z" fill="#DCEFD2" />
          <path d="M880,160 L1140,180 L1110,340 L850,310 Z" fill="#E4F2DC" />

          <path
            d="M-80,580 C410,610 780,680 1120,860 C1390,1005 1560,1190 1680,1540"
            fill="none"
            stroke="#98C5F8"
            strokeWidth="26"
            strokeLinecap="round"
          />
          <path
            d="M-80,580 C410,610 780,680 1120,860 C1390,1005 1560,1190 1680,1540"
            fill="none"
            stroke="#B6D7FB"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M1120,860 C1380,790 1720,740 2240,790"
            fill="none"
            stroke="#A5CEFA"
            strokeWidth="12"
            strokeLinecap="round"
          />

          <g stroke="#FFFFFF" strokeWidth="4" opacity="0.9">
            <line x1="0" y1="190" x2="2200" y2="250" />
            <line x1="0" y1="330" x2="2200" y2="295" />
            <line x1="0" y1="470" x2="2200" y2="510" />
            <line x1="0" y1="720" x2="2200" y2="660" />
            <line x1="0" y1="920" x2="2200" y2="870" />
            <line x1="0" y1="1120" x2="2200" y2="1060" />
            <line x1="240" y1="0" x2="310" y2="1500" />
            <line x1="490" y1="0" x2="430" y2="1500" />
            <line x1="740" y1="0" x2="810" y2="1500" />
            <line x1="1010" y1="0" x2="960" y2="1500" />
            <line x1="1280" y1="0" x2="1340" y2="1500" />
            <line x1="1560" y1="0" x2="1490" y2="1500" />
            <line x1="1840" y1="0" x2="1910" y2="1500" />
          </g>

          <g stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round">
            <path d="M-50,390 Q780,320 2250,490" fill="none" />
            <path d="M580,-20 Q860,640 930,1520" fill="none" />
            <path d="M1390,-20 Q1290,620 1620,1520" fill="none" />
            <path d="M-40,840 Q1020,660 2240,740" fill="none" />
            <ellipse
              cx="1110"
              cy="640"
              rx="480"
              ry="290"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="8"
            />
          </g>

          <g fill="#8D939E" fontSize="13" fontWeight="700" letterSpacing="1.3">
            <text x="640" y="310">QENDRA</text>
            <text x="820" y="455">DARDANIA</text>
            <text x="1520" y="540">ULPIANA</text>
            <text x="1080" y="655">BREGU I DIELLIT</text>
            <text x="450" y="690">ARBERIA</text>
            <text x="860" y="810">LAKRISHTE</text>
            <text x="1320" y="395">MATI 1</text>
            <text x="480" y="965">VETERNIK</text>
          </g>
        </svg>
      </div>

      {/* HEADER KONTROLLET SIPËR */}
      <header className="relative z-30 w-full px-4 sm:px-8 pt-4 pb-2 bg-gradient-to-b from-white/80 via-white/40 to-transparent">
        <div className="max-w-6xl mx-auto flex flex-col gap-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Link
                href="/"
                aria-label="Kthehu mbrapa"
                className="w-11 h-11 rounded-full bg-white shadow-[0_4px_16px_rgba(0,0,0,0.07)] border border-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-50 transition shrink-0"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  className="w-5 h-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 19.5 8.25 12l7.5-7.5"
                  />
                </svg>
              </Link>

              <div className="flex-1 bg-white rounded-full px-4 py-2 shadow-[0_4px_18px_rgba(0,0,0,0.07)] border border-gray-100 grid grid-cols-2 divide-x divide-gray-200 items-center min-w-0">
                <div className="flex items-center gap-2.5 pr-3 min-w-0">
                  <span className="text-sm shrink-0">📍</span>
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={cityName}
                      onChange={(e) => setCityName(e.target.value)}
                      className="bg-transparent text-xs sm:text-sm font-extrabold text-gray-950 focus:outline-none w-full truncate block"
                    />
                    <span className="text-[10px] font-semibold text-gray-400 block leading-none">
                      RKS • PRN
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pl-3 min-w-0">
                  <span className="text-sm shrink-0">📅</span>
                  <input
                    type="text"
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                    className="bg-transparent text-xs sm:text-sm font-bold text-gray-900 focus:outline-none w-full truncate"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0 scrollbar-hide shrink-0">
              {[
                { id: "Total price", label: "Total price", dropdown: true },
                { id: "City", label: "City", dropdown: true },
                { id: "Pickup method", label: "Pickup method", dropdown: true },
                { id: "More filters", label: "More filters", icon: true },
              ].map((pill) => {
                const isActive = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setActiveFilter(pill.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shadow-xs border transition cursor-pointer inline-flex items-center gap-1.5 ${
                      isActive
                        ? "bg-[#D6FF00] border-[#C4EC00] text-gray-950"
                        : "bg-white border-gray-100 text-gray-800 hover:bg-gray-50"
                    }`}
                  >
                    {pill.icon && <span>🎛️</span>}
                    <span>{pill.label}</span>
                    {pill.dropdown && <span className="text-[11px]">⌄</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSearchHere}
              className="px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-[0_4px_16px_rgba(0,0,0,0.08)] border border-gray-100 text-xs font-extrabold text-gray-900 hover:bg-white active:scale-95 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className={searchingPulse ? "animate-spin" : ""}>↻</span>
              <span>Search here</span>
            </button>
          </div>
        </div>
      </header>

      {/* PIN-ET E ÇMIMEVE NË HARTË */}
      <div className="relative flex-1 w-full z-20">
        {cars.map((car, idx) => {
          const coord = PIN_COORDS[idx % PIN_COORDS.length];
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={car.id}
              type="button"
              onClick={() => selectCar(idx)}
              style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
              className={`-translate-x-1/2 -translate-y-1/2 absolute px-3.5 py-2 rounded-full font-extrabold text-xs sm:text-sm shadow-[0_6px_18px_rgba(0,0,0,0.12)] border transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer ${
                isSelected
                  ? "bg-[#D6FF00] border-[#B8DF00] text-gray-950 scale-115 z-30 ring-4 ring-[#D6FF00]/30"
                  : "bg-white border-gray-100 text-gray-950 hover:scale-105 z-10"
              }`}
            >
              <span>🚗</span>
              <span>€{car.price}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleSearchHere}
          style={{ left: "35%", top: "24%" }}
          className="-translate-x-1/2 -translate-y-1/2 absolute px-4 py-2 rounded-full bg-white shadow-[0_6px_20px_rgba(0,0,0,0.1)] border border-gray-100 text-xs sm:text-sm font-extrabold text-gray-900 hover:bg-gray-50 transition inline-flex items-center gap-2 z-20 whitespace-nowrap cursor-pointer"
        >
          <span>📍</span>
          <span>10+ cars delivered here</span>
          <span className="text-gray-400">›</span>
        </button>

        <button
          type="button"
          onClick={handleSearchHere}
          aria-label="Lokacioni im"
          className="absolute right-4 sm:right-8 bottom-4 w-11 h-11 rounded-full bg-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] border border-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-50 transition z-20 cursor-pointer"
        >
          🧭
        </button>
      </div>

      {/* KARUSELI EDGE-TO-EDGE */}
      <div className="relative z-30 w-full pb-20 md:pb-5 group">
        {cars.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => selectCar(selectedIndex - 1)}
              aria-label="Kartela e mëparshme"
              className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 shadow-[0_8px_24px_rgba(0,0,0,0.14)] border border-gray-100 items-center justify-center text-gray-950 font-black text-xl hover:bg-[#D6FF00] transition z-40 cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => selectCar(selectedIndex + 1)}
              aria-label="Kartela tjetër"
              className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/95 shadow-[0_8px_24px_rgba(0,0,0,0.14)] border border-gray-100 items-center justify-center text-gray-950 font-black text-xl hover:bg-[#D6FF00] transition z-40 cursor-pointer"
            >
              ›
            </button>
          </>
        )}

        <div
          ref={carouselRef}
          className="w-full flex gap-4 overflow-x-auto px-4 sm:px-8 pb-1 snap-x snap-mandatory scrollbar-hide"
        >
          {cars.map((car, idx) => {
            const isSelected = idx === selectedIndex;
            const coord = PIN_COORDS[idx % PIN_COORDS.length];
            const liked = !!likedIds[car.id];

            return (
              <div
                key={car.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                onClick={() => setSelectedIndex(idx)}
                className={`snap-center shrink-0 w-[85vw] sm:w-[340px] md:w-[360px] bg-white rounded-[28px] p-2.5 shadow-[0_12px_35px_rgba(0,0,0,0.12)] border-2 transition-all cursor-pointer ${
                  isSelected ? "border-[#D6FF00]" : "border-white"
                }`}
              >
                <div className="relative w-full h-36 sm:h-40 rounded-[20px] bg-[#F5F6F8] overflow-hidden">
                  <Image
                    src={car.images[0]}
                    alt={car.name}
                    fill
                    unoptimized
                    className="object-cover object-[50%_54%] scale-[1.22]"
                  />

                  <div className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-gray-950/85 backdrop-blur-md text-white text-[11px] font-extrabold tracking-wide flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D6FF00]" />
                    <span>RENTO CONNECT</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => toggleLike(e, car.id)}
                    aria-label="Ruaj veturën"
                    className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 shadow flex items-center justify-center hover:bg-white transition cursor-pointer"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className={`w-4 h-4 ${
                        liked
                          ? "fill-[#D6FF00] stroke-gray-900"
                          : "fill-none stroke-gray-900"
                      }`}
                      strokeWidth={2.2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                      />
                    </svg>
                  </button>
                </div>

                <div className="px-2 pt-3 pb-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-base sm:text-lg font-black text-gray-950 truncate">
                      {car.name}
                    </h3>
                    {car.agencyLogo && (
                      <img
                        src={car.agencyLogo}
                        alt="Agency"
                        className="h-5 w-auto max-w-[68px] object-contain shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 mb-3">
                    <span className="inline-flex items-center gap-1 text-gray-900 font-extrabold">
                      <span className="text-[#D4F500] text-sm">★</span>
                      {car.rating.toFixed(1)}({car.reviewsCount})
                    </span>
                    <span className="text-gray-300">|</span>
                    <span>📍 {coord.distance}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-black text-[#C4EC00] tracking-tight">
                        €{car.price}
                      </span>
                      <span className="text-xs text-gray-400 font-semibold">
                        / day
                      </span>
                    </div>

                    <Link
                      href={`/cars/${encodeURIComponent(car.id)}`}
                      className="bg-[#D6FF00] hover:bg-[#c8f000] text-gray-950 font-extrabold px-4 py-2 rounded-full text-xs sm:text-sm transition inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <span>Book Now</span>
                      <span>→</span>
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-2 text-[11px] font-bold text-gray-600">
                    <div className="flex items-center gap-1 truncate">
                      <span>🛡️</span>
                      <span className="truncate">Insurance included</span>
                    </div>
                    <div className="flex items-center gap-1 truncate">
                      <span>⛽</span>
                      <span className="truncate">Full to full</span>
                    </div>
                    <div className="flex items-center gap-1 truncate">
                      <span>💺</span>
                      <span className="truncate">5 seats</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM NAVIGATION BAR (Mobile) */}
      <nav className="fixed bottom-2 inset-x-3 bg-white/95 backdrop-blur-md border border-gray-100 rounded-full px-4 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.08)] flex justify-around items-center md:hidden z-40">
        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">⌂</span>
          <span className="text-[11px] font-semibold">Home</span>
        </Link>

        <Link
          href="/map"
          className="flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full bg-[#D6FF00] text-gray-950"
        >
          <span className="text-sm font-bold">📍</span>
          <span className="text-[11px] font-extrabold">Map</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">📅</span>
          <span className="text-[11px] font-semibold">Reservation</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">👤</span>
          <span className="text-[11px] font-semibold">Profile</span>
        </Link>
      </nav>
    </div>
  );
}