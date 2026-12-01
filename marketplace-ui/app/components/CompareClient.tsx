"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useMemo } from "react";
import { CarListing } from "../lib/cars";

export default function CompareClient({ cars }: { cars: CarListing[] }) {
  // Zgjidh automatikisht deri në 3 veturat e para nga katalogu
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    cars.slice(0, 3).map((c) => c.id)
  );
  const [photoAngleIdx, setPhotoAngleIdx] = useState<number>(0);
  const [highlightBest, setHighlightBest] = useState<boolean>(true);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);

  const selectedCars = useMemo(() => {
    return selectedIds
      .map((id) => cars.find((c) => c.id === id))
      .filter((c): c is CarListing => Boolean(c));
  }, [selectedIds, cars]);

  const lowestPrice = useMemo(() => {
    if (selectedCars.length === 0) return null;
    return Math.min(...selectedCars.map((c) => c.price));
  }, [selectedCars]);

  const highestRating = useMemo(() => {
    if (selectedCars.length === 0) return null;
    return Math.max(...selectedCars.map((c) => c.rating));
  }, [selectedCars]);

  const handleSelectCarForSlot = (slotIndex: number, carId: string) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      const existingIdx = next.indexOf(carId);
      if (existingIdx !== -1 && existingIdx !== slotIndex) {
        // Shkëmbe vendet nëse vetura është tashmë e zgjedhur në një kolonë tjetër
        next[existingIdx] = next[slotIndex];
      }
      next[slotIndex] = carId;
      return next;
    });
    setPickerSlot(null);
  };

  const handleAddSlot = () => {
    if (selectedIds.length >= 3) return;
    const nextAvailable = cars.find((c) => !selectedIds.includes(c.id));
    if (nextAvailable) {
      setSelectedIds((prev) => [...prev, nextAvailable.id]);
    }
  };

  const handleRemoveSlot = (slotIndex: number) => {
    if (selectedIds.length <= 2) return;
    setSelectedIds((prev) => prev.filter((_, idx) => idx !== slotIndex));
  };

  const maxImagesCount = useMemo(() => {
    if (selectedCars.length === 0) return 1;
    return Math.max(...selectedCars.map((c) => c.images?.length || 1));
  }, [selectedCars]);

  return (
    <div className="flex-1 bg-white text-zinc-900 antialiased pb-6">
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-4 space-y-4">
        {/* Intro */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200/80 pb-3">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
              Krahaso veturat krah për krah.
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
              Të gjitha veturat janë të përpunuara në të njëjtin ambient studioje
              me ndriçim të unifikuar dhe targë të branduar, për një krahasim të
              pastër pa shpërqendrime.
            </p>
          </div>

          {/* Kontrollet e pamjes */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {maxImagesCount > 1 && (
              <div className="inline-flex p-0.5 rounded-full bg-zinc-100 border border-zinc-200">
                {Array.from({ length: Math.min(maxImagesCount, 4) }).map(
                  (_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPhotoAngleIdx(idx)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                        photoAngleIdx === idx
                          ? "bg-zinc-900 text-white shadow-xs"
                          : "text-zinc-600 hover:text-zinc-950"
                      }`}
                    >
                      Këndi {idx + 1}
                    </button>
                  )
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setHighlightBest((p) => !p)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                highlightBest
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
              }`}
            >
              {highlightBest ? "✓ Thekso vlerat më të mira" : "Thekso vlerat"}
            </button>

            {selectedIds.length < 3 && cars.length > selectedIds.length && (
              <button
                type="button"
                onClick={handleAddSlot}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-zinc-300 hover:bg-zinc-50 text-zinc-900 transition cursor-pointer"
              >
                + Shto veturë
              </button>
            )}
          </div>
        </section>

        {/* Showroom Cards Grid (Side-by-Side Unified Studio Stage) */}
        <section
          className={`grid grid-cols-1 gap-4 ${
            selectedCars.length === 2
              ? "md:grid-cols-2"
              : "md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {selectedCars.map((car, slotIdx) => {
            const imgSrc =
              car.images[photoAngleIdx] || car.images[0] || "/placeholder.png";
            const isBestPrice = highlightBest && car.price === lowestPrice;

            return (
              <div
                key={`${car.id}-${slotIdx}`}
                className="group bg-white rounded-2xl border border-zinc-200/90 overflow-hidden flex flex-col shadow-2xs hover:border-zinc-300 transition"
              >
                {/* Header i kartës: Zgjedhësi i modelit */}
                <div className="px-4 py-2 flex items-center justify-between gap-2 border-b border-zinc-100">
                  <button
                    type="button"
                    onClick={() =>
                      setPickerSlot(pickerSlot === slotIdx ? null : slotIdx)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 hover:text-zinc-950 py-0.5 px-2 -ml-2 rounded-lg hover:bg-zinc-100 transition cursor-pointer"
                  >
                    <span>Ndrysho modelin</span>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      className="w-3.5 h-3.5 text-zinc-500"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="m19.5 8.25-7.5 7.5-7.5-7.5"
                      />
                    </svg>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {isBestPrice && (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-900 text-white text-[10px] font-semibold uppercase tracking-wider">
                        Çmimi më i mirë
                      </span>
                    )}
                    {selectedCars.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slotIdx)}
                        title="Hiq nga krahasimi"
                        className="w-5 h-5 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition cursor-pointer text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Dropdown për ndërrimin e veturës */}
                {pickerSlot === slotIdx && (
                  <div className="px-3 py-2 bg-zinc-50 border-b border-zinc-200 max-h-40 overflow-y-auto space-y-1">
                    {cars.map((option) => {
                      const active = option.id === car.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() =>
                            handleSelectCarForSlot(slotIdx, option.id)
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition cursor-pointer ${
                            active
                              ? "bg-zinc-900 text-white font-semibold"
                              : "hover:bg-white text-zinc-700"
                          }`}
                        >
                          <span className="truncate">{option.name}</span>
                          <span
                            className={
                              active ? "text-zinc-300" : "text-zinc-500"
                            }
                          >
                            €{option.price}/ditë
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Skena e Unifikuar e Studios */}
                <div className="relative w-full aspect-[16/9] bg-white overflow-hidden">
                  <Image
                    src={imgSrc}
                    alt={car.name}
                    fill
                    unoptimized
                    className="object-contain p-1 transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                {/* Titulli & Çmimi */}
                <div className="px-4 py-3 flex-1 flex flex-col justify-between border-t border-zinc-100/80">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-semibold text-zinc-950 tracking-tight truncate">
                        {car.name}
                      </h2>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {car.transmission} • {car.location || "Prishtinë"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-base sm:text-lg font-bold text-zinc-950 tracking-tight">
                        €{car.price}
                      </span>
                      <span className="text-[11px] text-zinc-400"> / ditë</span>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2.5 border-t border-zinc-100 flex items-center gap-2">
                    <Link
                      href={`/cars/${encodeURIComponent(car.id)}/checkout`}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold text-center transition"
                    >
                      Rezervo tani
                    </Link>
                    <Link
                      href={`/cars/${encodeURIComponent(car.id)}`}
                      className="py-1.5 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium transition"
                    >
                      Detajet
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Tabela e Specifikimeve Teknike */}
        {selectedCars.length > 0 && (
          <section className="bg-white rounded-2xl border border-zinc-200/90 overflow-hidden">
            <div className="px-5 py-2.5 border-b border-zinc-200/80 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-950">
                Specifikimet dhe pajisjet
              </h3>
              <span className="text-[11px] text-zinc-400">
                Të gjitha çmimet përfshijnë sigurimin bazë dhe TVSH-në
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-100 bg-zinc-50/60 text-[11px] font-semibold text-zinc-500">
                    <th className="py-2 px-5 w-44">Karakteristika</th>
                    {selectedCars.map((car) => (
                      <th
                        key={car.id}
                        className="py-2 px-5 text-zinc-950 font-semibold"
                      >
                        {car.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Çmimi ditor
                    </td>
                    {selectedCars.map((car) => {
                      const best = highlightBest && car.price === lowestPrice;
                      return (
                        <td key={car.id} className="py-2 px-5">
                          <span
                            className={`font-semibold ${
                              best
                                ? "text-zinc-950 bg-zinc-100 px-2 py-0.5 rounded-md"
                                : "text-zinc-800"
                            }`}
                          >
                            €{car.price} / ditë
                          </span>
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Transmisioni
                    </td>
                    {selectedCars.map((car) => (
                      <td
                        key={car.id}
                        className="py-2 px-5 font-medium text-zinc-900"
                      >
                        {car.transmission || "Automatik"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Fuqia e motorit
                    </td>
                    {selectedCars.map((car) => (
                      <td
                        key={car.id}
                        className="py-2 px-5 font-medium text-zinc-900"
                      >
                        {car.horsepower || "150 KF"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Karburanti
                    </td>
                    {selectedCars.map((car) => (
                      <td
                        key={car.id}
                        className="py-2 px-5 font-medium text-zinc-900"
                      >
                        {car.fuel || "Dizel / Benzinë"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Vlerësimi i klientëve
                    </td>
                    {selectedCars.map((car) => {
                      const best =
                        highlightBest && car.rating === highestRating;
                      return (
                        <td key={car.id} className="py-2 px-5">
                          <span
                            className={`font-semibold ${
                              best ? "text-zinc-950" : "text-zinc-700"
                            }`}
                          >
                            ★ {car.rating.toFixed(2)}{" "}
                            <span className="text-zinc-400 font-normal">
                              ({car.reviewsCount})
                            </span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Lokacioni i marrjes
                    </td>
                    {selectedCars.map((car) => (
                      <td
                        key={car.id}
                        className="py-2 px-5 font-medium text-zinc-800"
                      >
                        {car.location || "Aeroporti i Prishtinës (PRN)"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2 px-5 font-medium text-zinc-500">
                      Prezantimi Studio AI
                    </td>
                    {selectedCars.map((car) => (
                      <td key={car.id} className="py-2 px-5">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 bg-zinc-100 px-2.5 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-zinc-900" />
                          Verifikuar • Targë RENTO
                        </span>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}