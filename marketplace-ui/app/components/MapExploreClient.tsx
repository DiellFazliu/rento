"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useRef } from "react";
import { CarListing } from "../lib/cars";

const PIN_COORDS = [
  { x: 54, y: 47, distance: "900 m larg" },
  { x: 26, y: 34, distance: "1.2 km larg" },
  { x: 74, y: 31, distance: "1.5 km larg" },
  { x: 43, y: 38, distance: "650 m larg" },
  { x: 71, y: 45, distance: "1.8 km larg" },
  { x: 37, y: 55, distance: "1.1 km larg" },
  { x: 79, y: 56, distance: "2.1 km larg" },
  { x: 64, y: 36, distance: "1.4 km larg" },
];

export default function MapExploreClient({ cars }: { cars: CarListing[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState("Qyteti");
  const [cityName, setCityName] = useState("Prishtinë, Kosovë");
  const [dateRange, setDateRange] = useState("13 Nën 19:00 – 20 Nën 19:00");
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
    setTimeout(() => setSearchingPulse(false), 500);
  };

  const toggleLike = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-100 text-zinc-900 font-sans select-none flex flex-col justify-between">
      {/* HARTA VEKTORIALE MONOKROMATIME EDITORIAL */}
      <div
        className={`fixed inset-0 w-full h-full transition-transform duration-500 ${
          searchingPulse ? "scale-[1.01]" : "scale-100"
        }`}
      >
        <svg
          viewBox="0 0 2200 1500"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
        >
          <rect width="2200" height="1500" fill="#F4F4F5" />
          {/* Zonat e gjelbra / parqet në ton të butë arkitekturor */}
          <path d="M0,140 L310,210 L260,460 L0,410 Z" fill="#E4E4E7" />
          <path d="M1680,80 L2200,130 L2200,490 L1780,440 Z" fill="#E4E4E7" />
          <path d="M140,860 L480,910 L430,1260 L90,1220 Z" fill="#EAEAEF" />
          <path d="M1460,790 L1940,840 L1880,1220 L1410,1170 Z" fill="#E4E4E7" />
          <path d="M880,160 L1140,180 L1110,340 L850,310 Z" fill="#EAEAEF" />

          {/* Korridoret ujore në gri të ftohtë */}
          <path
            d="M-80,580 C410,610 780,680 1120,860 C1390,1005 1560,1190 1680,1540"
            fill="none"
            stroke="#D4D4D8"
            strokeWidth="24"
            strokeLinecap="round"
          />
          <path
            d="M-80,580 C410,610 780,680 1120,860 C1390,1005 1560,1190 1680,1540"
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M1120,860 C1380,790 1720,740 2240,790"
            fill="none"
            stroke="#D4D4D8"
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Rrjeti i rrugëve dytësore */}
          <g stroke="#FFFFFF" strokeWidth="3.5" opacity="0.95">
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

          {/* Bulevardet kryesore */}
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

          {/* Emërtimet e lagjeve */}
          <g fill="#71717A" fontSize="12" fontWeight="600" letterSpacing="1.8">
            <text x="640" y="310">QENDRA</text>
            <text x="820" y="455">DARDANIA</text>
            <text x="1520" y="540">ULPIANA</text>
            <text x="1080" y="655">BREGU I DIELLIT</text>
            <text x="450" y="690">ARBËRIA</text>
            <text x="860" y="810">LAKRISHTË</text>
            <text x="1320" y="395">MATI 1</text>
            <text x="480" y="965">VETERNIK</text>
          </g>
        </svg>
      </div>

      {/* HEADER KONTROLLET SIPËR */}
      <header className="relative z-30 w-full px-4 sm:px-8 pt-4 pb-2 bg-gradient-to-b from-white/95 via-white/75 to-transparent">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Link
                href="/"
                aria-label="Kthehu në katalog"
                className="w-11 h-11 rounded-full bg-white shadow-sm border border-zinc-200 flex items-center justify-center text-zinc-900 hover:bg-zinc-50 transition shrink-0"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className="w-4 h-4"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 19.5 8.25 12l7.5-7.5"
                  />
                </svg>
              </Link>

              <div className="flex-1 bg-white rounded-full px-4 py-2 shadow-sm border border-zinc-200 grid grid-cols-2 divide-x divide-zinc-200 items-center min-w-0">
                <div className="flex items-center gap-2.5 pr-3 min-w-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="w-4 h-4 text-zinc-400 shrink-0"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                    />
                  </svg>
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={cityName}
                      onChange={(e) => setCityName(e.target.value)}
                      className="bg-transparent text-xs sm:text-sm font-semibold text-zinc-900 focus:outline-none w-full truncate block"
                    />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 block leading-none mt-0.5">
                      RKS • PRN
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pl-3 min-w-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="w-4 h-4 text-zinc-400 shrink-0"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
                    />
                  </svg>
                  <input
                    type="text"
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                    className="bg-transparent text-xs sm:text-sm font-medium text-zinc-800 focus:outline-none w-full truncate"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0 scrollbar-hide shrink-0">
              {[
                { id: "Çmimi total", label: "Çmimi total", dropdown: true },
                { id: "Qyteti", label: "Qyteti", dropdown: true },
                { id: "Dorëzimi", label: "Dorëzimi", dropdown: true },
                { id: "Filtra", label: "Filtra", icon: true },
              ].map((pill) => {
                const isActive = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setActiveFilter(pill.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap border transition cursor-pointer inline-flex items-center gap-1.5 ${
                      isActive
                        ? "bg-zinc-900 border-zinc-900 text-white shadow-xs"
                        : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {pill.icon && (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="w-3.5 h-3.5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75"
                        />
                      </svg>
                    )}
                    <span>{pill.label}</span>
                    {pill.dropdown && (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        className="w-3 h-3 opacity-70"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m19.5 8.25-7.5 7.5-7.5-7.5"
                        />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSearchHere}
              className="px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-sm border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-zinc-50 active:scale-95 transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className={`w-3.5 h-3.5 text-zinc-500 ${
                  searchingPulse ? "animate-spin" : ""
                }`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
                />
              </svg>
              <span>Kërko në këtë zonë</span>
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
              className={`-translate-x-1/2 -translate-y-1/2 absolute px-3.5 py-1.5 rounded-full font-semibold text-xs sm:text-sm border transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer ${
                isSelected
                  ? "bg-zinc-900 border-zinc-900 text-white scale-110 z-30 shadow-lg ring-4 ring-zinc-900/15"
                  : "bg-white border-zinc-200 text-zinc-900 shadow-sm hover:border-zinc-400 hover:scale-105 z-10"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSelected ? "bg-white" : "bg-zinc-400"
                }`}
              />
              <span>€{car.price}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleSearchHere}
          style={{ left: "35%", top: "24%" }}
          className="-translate-x-1/2 -translate-y-1/2 absolute px-4 py-2 rounded-full bg-white shadow-sm border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition inline-flex items-center gap-2 z-20 whitespace-nowrap cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-zinc-900" />
          <span>10+ vetura me dorëzim këtu</span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="w-3.5 h-3.5 text-zinc-400"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m8.25 4.5 7.5 7.5-7.5 7.5"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleSearchHere}
          aria-label="Lokacioni im"
          className="absolute right-4 sm:right-8 bottom-4 w-11 h-11 rounded-full bg-white shadow-sm border border-zinc-200 flex items-center justify-center text-zinc-800 hover:bg-zinc-50 transition z-20 cursor-pointer"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="w-5 h-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 2.25v2.25m0 15v2.25M2.25 12h2.25m15 0h2.25M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"
            />
          </svg>
        </button>
      </div>

      {/* KARUSELI ME 3 KARTA NË QENDËR + 10% ANASH */}
      <div className="relative z-30 w-full pb-20 md:pb-6">
        {cars.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => selectCar(selectedIndex - 1)}
              aria-label="Vetura e mëparshme"
              className="flex absolute left-1.5 sm:left-3 top-[38%] -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 backdrop-blur-md shadow-lg border border-zinc-200 items-center justify-center text-zinc-900 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition z-40 cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="w-4 h-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5 8.25 12l7.5-7.5"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => selectCar(selectedIndex + 1)}
              aria-label="Vetura tjetër"
              className="flex absolute right-1.5 sm:right-3 top-[38%] -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 backdrop-blur-md shadow-lg border border-zinc-200 items-center justify-center text-zinc-900 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition z-40 cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="w-4 h-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m8.25 4.5 7.5 7.5-7.5 7.5"
                />
              </svg>
            </button>
          </>
        )}

        <div
          ref={carouselRef}
          className="w-full flex gap-4 overflow-x-auto px-[10vw] sm:px-[8vw] lg:px-[7vw] pb-1 snap-x snap-mandatory scrollbar-hide"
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
                onClick={() => selectCar(idx)}
                className={`snap-center shrink-0 w-[80vw] sm:w-[calc((84vw-1rem)/2)] lg:w-[calc((86vw-2rem)/3)] bg-white rounded-2xl p-3 transition-all cursor-pointer border ${
                  isSelected
                    ? "border-zinc-900 shadow-lg ring-1 ring-zinc-900"
                    : "border-zinc-200 shadow-sm hover:border-zinc-300 opacity-95 hover:opacity-100"
                }`}
              >
                <div className="relative w-full h-36 sm:h-40 rounded-xl bg-zinc-50 border border-zinc-100 overflow-hidden">
                  <Image
                    src={car.images[0]}
                    alt={car.name}
                    fill
                    unoptimized
                    className="object-cover object-[50%_54%] scale-[1.18]"
                  />

                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-zinc-200 text-zinc-800 text-[10px] font-semibold tracking-wider uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-900" />
                    <span>RENTO CONNECT</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => toggleLike(e, car.id)}
                    aria-label="Ruaj veturën"
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border border-zinc-200 shadow-xs flex items-center justify-center hover:bg-zinc-50 transition cursor-pointer"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className={`w-4 h-4 ${
                        liked
                          ? "fill-zinc-900 stroke-zinc-900"
                          : "fill-none stroke-zinc-700"
                      }`}
                      strokeWidth={1.9}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                      />
                    </svg>
                  </button>
                </div>

                <div className="px-1 pt-3 pb-0.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-base font-semibold tracking-tight text-zinc-900 truncate">
                      {car.name}
                    </h3>
                    {car.agencyLogo && (
                      <img
                        src={car.agencyLogo}
                        alt="Agency"
                        className="h-4 w-auto max-w-[64px] object-contain shrink-0 opacity-85"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-500 mb-3">
                    <span className="inline-flex items-center gap-1 text-zinc-900 font-medium">
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-3.5 h-3.5 text-zinc-900"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z"
                          clipRule="evenodd"
                        />
                      </svg>
                      {car.rating.toFixed(1)}
                      <span className="text-zinc-400 font-normal">
                        ({car.reviewsCount})
                      </span>
                    </span>
                    <span className="text-zinc-300">•</span>
                    <span>{coord.distance}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-semibold text-zinc-900 tracking-tight">
                        €{car.price}
                      </span>
                      <span className="text-xs text-zinc-500">/ ditë</span>
                    </div>

                    <Link
                      href={`/cars/${encodeURIComponent(car.id)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="bg-zinc-900 hover:bg-zinc-800 text-white font-medium px-4 py-2 rounded-full text-xs transition inline-flex items-center gap-1.5"
                    >
                      <span>Rezervo</span>
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        className="w-3.5 h-3.5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
                        />
                      </svg>
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-2.5 text-[11px] font-medium text-zinc-500">
                    <div className="flex items-center gap-1 truncate">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                        />
                      </svg>
                      <span className="truncate">Sigurim</span>
                    </div>
                    <div className="flex items-center gap-1 truncate">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"
                        />
                      </svg>
                      <span className="truncate">Full-to-full</span>
                    </div>
                    <div className="flex items-center gap-1 truncate">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
                        />
                      </svg>
                      <span className="truncate">{car.seats || 5} ulëse</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM NAVIGATION BAR (Mobile) */}
      <nav className="fixed bottom-3 inset-x-4 bg-white/95 backdrop-blur-md border border-zinc-200 rounded-full px-4 py-1.5 shadow-md flex justify-around items-center md:hidden z-40">
        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-zinc-500 hover:text-zinc-900 px-3 py-1 transition"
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
              d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
            />
          </svg>
          <span className="text-[11px] font-medium">Ballina</span>
        </Link>

        <Link
          href="/map"
          className="flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full bg-zinc-900 text-white"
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
              d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
            />
          </svg>
          <span className="text-[11px] font-semibold">Harta</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-zinc-500 hover:text-zinc-900 px-3 py-1 transition"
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
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
            />
          </svg>
          <span className="text-[11px] font-medium">Rezervimet</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-zinc-500 hover:text-zinc-900 px-3 py-1 transition"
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
              d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
            />
          </svg>
          <span className="text-[11px] font-medium">Profili</span>
        </Link>
      </nav>
    </div>
  );
}