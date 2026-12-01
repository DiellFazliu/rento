"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { CarListing } from "../lib/cars";

export interface SavedBooking {
  bookingCode: string;
  carId: string;
  carName: string;
  carImage?: string;
  pickupDate: string;
  returnDate: string;
  pickupLocation?: string;
  days: number;
  dailyPrice?: number;
  totalPrice: number;
  fullName: string;
  email: string;
  phone: string;
  status?: "confirmed" | "cancelled";
  createdAt?: string;
}

export default function ReservationsClient({ cars }: { cars: CarListing[] }) {
  const [bookings, setBookings] = useState<SavedBooking[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<"all" | "confirmed" | "cancelled">("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("rento_bookings");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setBookings(
            parsed.map((b, i) => {
              const car = cars.find((c) => c.id === b.carId);
              const days = Number(b.days) || 1;
              const resolvedTotal =
                b.totalPrice ??
                b.total ??
                b.amount ??
                (car ? car.price * days : 0);

              return {
                ...b,
                bookingCode:
                  b.bookingCode || b.code || b.id || `RNT-${100000 + i}`,
                days,
                totalPrice: resolvedTotal,
                status: b.status || "confirmed",
              };
            })
          );
        }
      }
    } catch {
      // Injoro gabimet e localStorage
    } finally {
      setLoaded(true);
    }
  }, []);

  const handleCancelBooking = (bookingCode: string) => {
    const updated = bookings.map((b) =>
      b.bookingCode === bookingCode ? { ...b, status: "cancelled" as const } : b
    );
    setBookings(updated);
    try {
      localStorage.setItem("rento_bookings", JSON.stringify(updated));
    } catch {
      // Injoro
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredBookings = bookings.filter((b) => {
    if (filter === "all") return true;
    return (b.status || "confirmed") === filter;
  });

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    try {
      return new Intl.DateTimeFormat("sq-AL", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(new Date(dateStr));
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 antialiased pb-24">
      <main className="max-w-5xl mx-auto px-4 sm:px-8 pt-10 space-y-8">
        {/* Titulli & Filtrat */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
              Rezervimet dhe Voucher-at
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Menaxho rezervimet aktive, shkarko faturën ose paraqit kodin e
              rezervimit gjatë marrjes së veturës.
            </p>
          </div>

          {bookings.length > 0 && (
            <div className="inline-flex p-1 rounded-full bg-zinc-100 border border-zinc-200 self-start">
              {[
                { id: "all", label: `Të gjitha (${bookings.length})` },
                {
                  id: "confirmed",
                  label: `Aktive (${
                    bookings.filter((b) => b.status !== "cancelled").length
                  })`,
                },
                {
                  id: "cancelled",
                  label: `Të anuluara (${
                    bookings.filter((b) => b.status === "cancelled").length
                  })`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setFilter(tab.id as "all" | "confirmed" | "cancelled")
                  }
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                    filter === tab.id
                      ? "bg-zinc-900 text-white shadow-xs"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Gjendja e Ngarkimit */}
        {!loaded ? (
          <div className="py-20 flex justify-center">
            <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
          </div>
        ) : filteredBookings.length === 0 ? (
          /* Empty State */
          <section className="rounded-3xl border border-zinc-200/90 bg-zinc-50/50 p-10 sm:p-14 text-center max-w-xl mx-auto my-8 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-white border border-zinc-200 mx-auto flex items-center justify-center text-zinc-900 shadow-2xs">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                className="w-6 h-6"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-zinc-950">
              {bookings.length === 0
                ? "Ende nuk keni asnjë rezervim"
                : "Nuk ka rezervime në këtë kategori"}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 leading-relaxed">
              Zgjidhni veturën tuaj të preferuar nga katalogu ynë me foto të
              verifikuara në studio dhe përfundoni rezervimin brenda 1 minute.
            </p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold transition"
              >
                Eksploro Veturat
              </Link>
            </div>
          </section>
        ) : (
          /* Lista e Voucher-ave */
          <section className="space-y-6">
            {filteredBookings.map((booking, index) => {
              const matchedCar = cars.find((c) => c.id === booking.carId);
              const imageSrc =
                booking.carImage ||
                matchedCar?.images?.[0] ||
                "/placeholder.png";
              const isCancelled = booking.status === "cancelled";

              return (
                <article
                  key={`${booking.bookingCode}-${index}`}
                  className={`bg-white rounded-3xl border overflow-hidden transition ${
                    isCancelled
                      ? "border-zinc-200/70 opacity-75"
                      : "border-zinc-200/90 shadow-2xs"
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    {/* Kolona Majtas: Fotoja në Studio + Kodi */}
                    <div className="lg:col-span-5 bg-zinc-50/70 border-b lg:border-b-0 lg:border-r border-zinc-200/80 p-6 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isCancelled
                              ? "bg-zinc-200 text-zinc-600"
                              : "bg-zinc-950 text-white"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCancelled ? "bg-zinc-500" : "bg-emerald-400"
                            }`}
                          />
                          {isCancelled ? "Anuluar" : "Konfirmuar"}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleCopyCode(booking.bookingCode)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-mono font-semibold text-zinc-900 transition cursor-pointer"
                          title="Kopjo kodin e rezervimit"
                        >
                          <span>{booking.bookingCode}</span>
                          <span className="text-[10px] text-zinc-400 font-sans">
                            {copiedCode === booking.bookingCode ? "✓" : "Kopjo"}
                          </span>
                        </button>
                      </div>

                      <div className="relative w-full aspect-[16/10] my-4 bg-white rounded-2xl border border-zinc-200/60 overflow-hidden">
                        <Image
                          src={imageSrc}
                          alt={booking.carName}
                          fill
                          unoptimized
                          className="object-contain"
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Targë e branduar RENTO</span>
                        <span>
                          {matchedCar?.transmission || "Automatik"} •{" "}
                          {matchedCar?.fuel || "Dizel"}
                        </span>
                      </div>
                    </div>

                    {/* Kolona Djathtas: Detajet e Rezervimit */}
                    <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <h2 className="text-xl font-semibold text-zinc-950 tracking-tight">
                              {booking.carName}
                            </h2>
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {booking.pickupLocation ||
                                matchedCar?.location ||
                                "Prishtinë / Aeroporti PRN"}
                            </p>
                          </div>

                          <div className="text-right">
                            <div className="text-2xl font-bold text-zinc-950 tracking-tight">
                              €{booking.totalPrice}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Totali për {booking.days}{" "}
                              {booking.days === 1 ? "ditë" : "ditë"}
                            </div>
                          </div>
                        </div>

                        {/* Datat & Qiramarrësi */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-zinc-100 text-xs">
                          <div>
                            <span className="block text-[11px] text-zinc-400">
                              Marrja e veturës
                            </span>
                            <span className="font-semibold text-zinc-900 mt-0.5 block">
                              {formatDate(booking.pickupDate)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-zinc-400">
                              Kthimi i veturës
                            </span>
                            <span className="font-semibold text-zinc-900 mt-0.5 block">
                              {formatDate(booking.returnDate)}
                            </span>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <span className="block text-[11px] text-zinc-400">
                              Klienti
                            </span>
                            <span className="font-semibold text-zinc-900 mt-0.5 block truncate">
                              {booking.fullName || "Klient Rento"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Butonat e Veprimit */}
                      <div className="pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3 print:hidden">
                        <div className="flex items-center gap-2.5">
                          <Link
                            href={`/cars/${encodeURIComponent(booking.carId)}`}
                            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-medium transition"
                          >
                            Shiko veturën
                          </Link>

                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-4 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-300 text-zinc-700 text-xs font-medium transition cursor-pointer"
                          >
                            Printo Voucher
                          </button>
                        </div>

                        {isCancelled ? (
                          <Link
                            href={`/cars/${encodeURIComponent(
                              booking.carId
                            )}/checkout`}
                            className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                          >
                            Rezervo përsëri
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleCancelBooking(booking.bookingCode)
                            }
                            className="text-xs font-medium text-zinc-400 hover:text-red-600 transition cursor-pointer"
                          >
                            Anulo rezervimin
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}