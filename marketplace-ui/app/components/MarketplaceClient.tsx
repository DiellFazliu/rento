"use client";

import { useState, useMemo } from "react";
import CarCard, { CarListing } from "./CarCard";

const BRAND_FILTERS = ["Të gjitha", "Tesla", "Mercedes", "Audi", "BMW"];

export default function MarketplaceClient({
  cars = [],
}: {
  cars?: CarListing[];
}) {
  const [selectedBrand, setSelectedBrand] = useState("Të gjitha");
  const [location, setLocation] = useState("Aeroporti i Prishtinës (PRN)");
  const [pickupDate, setPickupDate] = useState("20 Qershor");
  const [returnDate, setReturnDate] = useState("25 Qershor");

  const filteredCars = useMemo(() => {
    const safeCars = Array.isArray(cars) ? cars : [];
    if (selectedBrand === "Të gjitha") return safeCars;
    return safeCars.filter((car) =>
      car.name.toLowerCase().includes(selectedBrand.toLowerCase())
    );
  }, [cars, selectedBrand]);

  return (
    <>
      {/* Kutia e Kërkimit */}
      <div className="bg-white rounded-[28px] p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-gray-100 mb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-5 flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#F8F9FA] border border-gray-100">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-xs text-sm shrink-0">
                📍
              </span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="bg-transparent font-bold text-sm text-gray-900 focus:outline-none w-full truncate"
              />
            </div>
            <span className="text-gray-400 text-xs">⌄</span>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 divide-x divide-gray-200 rounded-2xl bg-[#F8F9FA] border border-gray-100 py-2.5">
            <div className="px-3.5 flex items-center gap-2.5">
              <span className="text-gray-400 text-base">📅</span>
              <div className="min-w-0">
                <div className="text-[11px] text-gray-400 font-medium">
                  Marja
                </div>
                <input
                  type="text"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="bg-transparent font-bold text-xs sm:text-sm text-gray-900 focus:outline-none w-full"
                />
              </div>
            </div>

            <div className="px-3.5 flex items-center gap-2.5">
              <span className="text-gray-400 text-base">📅</span>
              <div className="min-w-0">
                <div className="text-[11px] text-gray-400 font-medium">
                  Kthimi
                </div>
                <input
                  type="text"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="bg-transparent font-bold text-xs sm:text-sm text-gray-900 focus:outline-none w-full"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              className="w-full bg-[#D6FF00] hover:bg-[#c8f000] active:scale-[0.99] text-gray-950 font-extrabold py-4 px-6 rounded-full transition-all flex items-center justify-center gap-2 text-sm shadow-sm cursor-pointer"
            >
              <span>🔍</span>
              <span>Kërko vetura</span>
            </button>
          </div>
        </div>
      </div>

      {/* Header i seksionit */}
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">
          Vetura të disponueshme
        </h2>
        <button
          type="button"
          onClick={() => setSelectedBrand("Të gjitha")}
          className="text-sm font-semibold text-gray-500 hover:text-gray-900 transition-colors cursor-pointer"
        >
          Shiko të gjitha ({filteredCars.length}) →
        </button>
      </div>

      {/* Filtrat pilulë */}
      <div className="flex gap-2.5 mb-7 overflow-x-auto pb-2 scrollbar-hide">
        {BRAND_FILTERS.map((brand) => {
          const active = selectedBrand === brand;
          return (
            <button
              key={brand}
              type="button"
              onClick={() => setSelectedBrand(brand)}
              className={`px-5 py-2.5 rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? "bg-[#D6FF00] text-gray-950 shadow-xs"
                  : "bg-white border border-gray-200/80 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {brand}
            </button>
          );
        })}
      </div>

      {/* Grid-i i kartave */}
      {filteredCars.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCars.map((car, index) => (
            <CarCard key={car.id} car={car} priority={index < 3} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-100 text-gray-500">
          Nuk u gjet asnjë veturë për filtrin &ldquo;{selectedBrand}&rdquo;.
        </div>
      )}
    </>
  );
}