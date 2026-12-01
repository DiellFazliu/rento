"use client";

import { useState, useMemo } from "react";
import CarCard, { CarListing } from "./CarCard";

const TRANSMISSION_FILTERS = [
  { id: "all", label: "Të gjitha" },
  { id: "Automatik", label: "Automatik" },
  { id: "Manual", label: "Manual" },
];

const FUEL_FILTERS = [
  { id: "all", label: "Karburanti" },
  { id: "Diesel", label: "Diesel" },
  { id: "Benzinë", label: "Benzinë" },
  { id: "Hibrid", label: "Hibrid" },
  { id: "Elektrike", label: "Elektrike" },
];

export default function MarketplaceClient({ cars }: { cars: CarListing[] }) {
  const [search, setSearch] = useState("");
  const [transmission, setTransmission] = useState("all");
  const [fuel, setFuel] = useState("all");
  const [location, setLocation] = useState("all");
  const [sortBy, setSortBy] = useState<"default" | "price-asc" | "price-desc" | "rating">("default");

  const locations = useMemo(() => {
    const unique = Array.from(new Set(cars.map((c) => c.location).filter(Boolean)));
    return unique;
  }, [cars]);

  const filteredCars = useMemo(() => {
    const query = search.trim().toLowerCase();

    const list = cars.filter((car) => {
      if (query) {
        const matchName = car.name.toLowerCase().includes(query);
        const matchLoc = car.location?.toLowerCase().includes(query);
        const matchSpecs = `${car.transmission} ${car.fuel} ${car.horsepower}`
          .toLowerCase()
          .includes(query);
        if (!matchName && !matchLoc && !matchSpecs) return false;
      }

      if (transmission !== "all" && car.transmission !== transmission) {
        return false;
      }

      if (fuel !== "all" && car.fuel !== fuel) {
        return false;
      }

      if (location !== "all" && car.location !== location) {
        return false;
      }

      return true;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === "rating") {
      return [...list].sort((a, b) => b.rating - a.rating);
    }

    return list;
  }, [cars, search, transmission, fuel, location, sortBy]);

  const hasActiveFilters =
    search.trim() !== "" ||
    transmission !== "all" ||
    fuel !== "all" ||
    location !== "all" ||
    sortBy !== "default";

  const resetFilters = () => {
    setSearch("");
    setTransmission("all");
    setFuel("all");
    setLocation("all");
    setSortBy("default");
  };

  return (
    <div className="space-y-8">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Search + Transmission Segmented Control */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-64">
            <svg
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.8}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kërko modelin ose lokacionin..."
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Pastro kërkimin"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Segmented Transmission Filter */}
          <div className="inline-flex p-1 rounded-lg bg-zinc-100 border border-zinc-200/70 self-start sm:self-auto">
            {TRANSMISSION_FILTERS.map((item) => {
              const active = transmission === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTransmission(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-white text-zinc-950 shadow-2xs"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Dropdown Filters & Sort */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={fuel}
            onChange={(e) => setFuel(e.target.value)}
            aria-label="Filtro sipas karburantit"
            className={`px-3 py-2 rounded-lg border text-xs font-medium bg-white focus:outline-none focus:border-zinc-900 transition-colors cursor-pointer ${
              fuel !== "all"
                ? "border-zinc-950 text-zinc-950"
                : "border-zinc-200 text-zinc-700 hover:border-zinc-300"
            }`}
          >
            {FUEL_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>

          {locations.length > 0 && (
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              aria-label="Filtro sipas lokacionit"
              className={`px-3 py-2 rounded-lg border text-xs font-medium bg-white focus:outline-none focus:border-zinc-900 transition-colors cursor-pointer max-w-[190px] truncate ${
                location !== "all"
                  ? "border-zinc-950 text-zinc-950"
                  : "border-zinc-200 text-zinc-700 hover:border-zinc-300"
              }`}
            >
              <option value="all">Të gjitha lokacionet</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as "default" | "price-asc" | "price-desc" | "rating"
              )
            }
            aria-label="Rendit veturat"
            className={`px-3 py-2 rounded-lg border text-xs font-medium bg-white focus:outline-none focus:border-zinc-900 transition-colors cursor-pointer ${
              sortBy !== "default"
                ? "border-zinc-950 text-zinc-950"
                : "border-zinc-200 text-zinc-700 hover:border-zinc-300"
            }`}
          >
            <option value="default">Renditja: Standarde</option>
            <option value="price-asc">Çmimi: Nga më i ulëti</option>
            <option value="price-desc">Çmimi: Nga më i larti</option>
            <option value="rating">Vlerësimi: Më i larti</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              Pastro filtrat
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {filteredCars.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCars.map((car, index) => (
            <CarCard key={car.id} car={car} priority={index < 3} />
          ))}
        </div>
      ) : (
        <div className="py-16 px-4 text-center rounded-2xl border border-zinc-200/80 bg-[#FAFAFA]">
          <p className="text-sm font-semibold text-zinc-950">
            Nuk u gjet asnjë veturë me këto kritere
          </p>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            Provo të ndryshosh filtrat e transmisionit, karburantit ose fjalën e kërkimit.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            Shfaq të gjitha veturat
          </button>
        </div>
      )}
    </div>
  );
}