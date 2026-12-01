"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useMemo } from "react";
import { CarListing } from "../lib/cars";

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysIso(baseIso: string, add: number): string {
  const dt = parseIsoDate(baseIso);
  dt.setDate(dt.getDate() + add);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function CheckoutClient({ car }: { car: CarListing }) {
  const [pickupLocation, setPickupLocation] = useState(
    car.location || "Aeroporti i Prishtinës (PRN)"
  );
  const [pickupDate, setPickupDate] = useState("2026-12-05");
  const [returnDate, setReturnDate] = useState("2026-12-10");
  const [fullInsurance, setFullInsurance] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "cash">("card");

  // Fushat e kartelës
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");

  // Të dhënat e shoferit
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Gjendja e konfirmimit
  const [bookingCode, setBookingCode] = useState<string | null>(null);

  const days = useMemo(() => {
    const start = parseIsoDate(pickupDate).getTime();
    const end = parseIsoDate(returnDate).getTime();
    const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
    return Math.max(1, diff);
  }, [pickupDate, returnDate]);

  const handlePickupDateChange = (newPickup: string) => {
    setPickupDate(newPickup);
    if (parseIsoDate(returnDate) <= parseIsoDate(newPickup)) {
      setReturnDate(addDaysIso(newPickup, 1));
    }
  };

  const baseTotal = car.price * days;
  const insuranceFee = fullInsurance ? 10 * days : 0;
  const grandTotal = baseTotal + insuranceFee;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const code = `RNT-${Math.floor(100000 + Math.random() * 900000)}`;
    setBookingCode(code);

    try {
      const existing = JSON.parse(localStorage.getItem("rento_bookings") || "[]");
      existing.unshift({
        code,
        carId: car.id,
        carName: car.name,
        carImage: car.images[0],
        pickupLocation,
        pickupDate,
        returnDate,
        days,
        fullInsurance,
        paymentMethod,
        grandTotal,
        fullName,
        phone,
        email,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem("rento_bookings", JSON.stringify(existing));
    } catch {
      // Injoro nëse localStorage është i bllokuar
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex-1 bg-[#FAFAFA] text-zinc-900 antialiased flex flex-col justify-center py-8">
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8">
        {/* Top Breadcrumb Bar */}
        <div className="flex items-center justify-between mb-5">
          <Link
            href={`/cars/${encodeURIComponent(car.id)}`}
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
            <span>Kthehu te {car.name}</span>
          </Link>

          <h1 className="text-base sm:text-lg font-semibold text-zinc-950">
            Konfirmimi i rezervimit
          </h1>

          <div className="w-24 text-right">
            {car.agencyLogo && (
              <img
                src={car.agencyLogo}
                alt="Agjencia"
                className="h-5 w-auto inline-block object-contain"
              />
            )}
          </div>
        </div>

        {bookingCode && (
          <div className="mb-5 bg-white rounded-2xl border border-zinc-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-zinc-900" />
                <span className="text-sm font-semibold text-zinc-950">
                  Rezervimi u konfirmua ({bookingCode})
                </span>
              </div>
              <p className="text-xs text-zinc-600 mt-0.5">
                Detajet për{" "}
                <span className="font-medium text-zinc-900">{car.name}</span> (
                {days} ditë, €{grandTotal}) u dërguan në{" "}
                <span className="font-medium text-zinc-900">{email}</span>.
              </p>
            </div>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium shrink-0 text-center transition"
            >
              Kthehu në katalog
            </Link>
          </div>
        )}

        <form
          onSubmit={handleConfirm}
          className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch"
        >
          {/* Left Column: Form Inputs */}
          <div className="lg:col-span-7 space-y-4">
            {/* Rental Dates & Location */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-sm font-semibold text-zinc-950">
                  Detajet e qirasë
                </h2>
                <span className="text-xs font-semibold text-zinc-950 bg-zinc-100 px-2.5 py-1 rounded-md">
                  {days} {days === 1 ? "ditë" : "ditë"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Lokacioni i marrjes &amp; kthimit
                  </label>
                  <select
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  >
                    <option value="Aeroporti i Prishtinës (PRN)">
                      Aeroporti i Prishtinës (PRN)
                    </option>
                    <option value="Prishtinë — Qendra">
                      Prishtinë — Qendra
                    </option>
                    <option value="Prizren — Qendra">Prizren — Qendra</option>
                    <option value="Pejë — Qendra">Pejë — Qendra</option>
                    <option value="Ferizaj — Qendra">Ferizaj — Qendra</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Data e marrjes
                  </label>
                  <input
                    type="date"
                    required
                    value={pickupDate}
                    onChange={(e) => handlePickupDateChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Data e kthimit
                  </label>
                  <input
                    type="date"
                    required
                    min={addDaysIso(pickupDate, 1)}
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>
              </div>
            </section>

            {/* Driver Information */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-zinc-950 mb-3.5">
                Të dhënat e shoferit
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Emri dhe mbiemri
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Emri Mbiemri"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Telefoni
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+383 4X XXX XXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="emri@shembull.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                  />
                </div>
              </div>
            </section>

            {/* Insurance Option */}
            <section
              onClick={() => setFullInsurance((p) => !p)}
              className={`bg-white rounded-2xl border px-5 sm:px-6 py-4 flex items-center justify-between gap-4 cursor-pointer transition ${
                fullInsurance
                  ? "border-zinc-950"
                  : "border-zinc-200/80 hover:border-zinc-300"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-950">
                    Mbulim i plotë Kasko
                  </span>
                  <span className="text-xs font-medium text-zinc-500">
                    +€10 / ditë
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  Zero franshizë në rast dëmi dhe asistencë rrugore 24/7.
                </p>
              </div>

              <div
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                  fullInsurance
                    ? "bg-zinc-950 border-zinc-950 text-white"
                    : "border-zinc-300 bg-white"
                }`}
              >
                {fullInsurance && (
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4.5 12.75l6 6 9-13.5"
                    />
                  </svg>
                )}
              </div>
            </section>

            {/* Payment Method */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-zinc-950 mb-3.5">
                Mënyra e pagesës
              </h2>
              <div className="grid grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("card")}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    paymentMethod === "card"
                      ? "border-zinc-950 bg-zinc-50/70"
                      : "border-zinc-200 hover:border-zinc-300"
                  }`}
                >
                  <div className="text-xs sm:text-sm font-semibold text-zinc-950">
                    Kartelë bankare
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Visa ose Mastercard
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    paymentMethod === "cash"
                      ? "border-zinc-950 bg-zinc-50/70"
                      : "border-zinc-200 hover:border-zinc-300"
                  }`}
                >
                  <div className="text-xs sm:text-sm font-semibold text-zinc-950">
                    Në dorëzim
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Pagesë kur merr veturën
                  </div>
                </button>
              </div>

              {paymentMethod === "card" && (
                <div className="mt-4 pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                      Numri i kartelës
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={19}
                      placeholder="4532 •••• •••• 8910"
                      value={cardNumber}
                      onChange={(e) => {
                        const digits = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 16);
                        const formatted = digits.replace(/(.{4})/g, "$1 ").trim();
                        setCardNumber(formatted);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                      Skadimi (MM/VV)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={5}
                      placeholder="09/29"
                      value={cardExpiry}
                      onChange={(e) => {
                        const raw = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 4);
                        const formatted =
                          raw.length > 2
                            ? `${raw.slice(0, 2)}/${raw.slice(2)}`
                            : raw;
                        setCardExpiry(formatted);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                      CVC
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="123"
                      value={cardCvc}
                      onChange={(e) =>
                        setCardCvc(
                          e.target.value.replace(/\D/g, "").slice(0, 4)
                        )
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                    />
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Summary Card */}
          <aside className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4 pb-5 border-b border-zinc-100">
                <div className="relative w-32 aspect-[16/10] rounded-xl bg-zinc-50 overflow-hidden shrink-0 border border-zinc-200/60">
                  <Image
                    src={car.images[0]}
                    alt={car.name}
                    fill
                    unoptimized
                    className="object-contain p-1.5"
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold text-zinc-950 truncate">
                    {car.name}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1 truncate">
                    {car.transmission} • {car.horsepower}
                  </p>
                  <div className="flex items-center gap-1 text-xs font-medium text-zinc-700 mt-1">
                    <span>★ {car.rating.toFixed(2)}</span>
                    <span className="text-zinc-400">({car.reviewsCount})</span>
                  </div>
                </div>
              </div>

              <div className="py-5 space-y-3.5 text-sm border-b border-zinc-100">
                <div className="flex justify-between text-zinc-600">
                  <span>
                    €{car.price} × {days} ditë
                  </span>
                  <span className="font-medium text-zinc-950">€{baseTotal}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Sigurimi bazë dhe taksat</span>
                  <span className="font-medium text-zinc-950">Përfshirë</span>
                </div>
                {fullInsurance && (
                  <div className="flex justify-between text-zinc-600">
                    <span>Mbulim Kasko (€10 × {days} ditë)</span>
                    <span className="font-medium text-zinc-950">
                      €{insuranceFee}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-600">
                  <span>Anulim falas</span>
                  <span className="font-medium text-zinc-950">
                    Deri 24h para
                  </span>
                </div>
              </div>

              <div className="py-5 flex items-baseline justify-between">
                <span className="text-base font-semibold text-zinc-950">
                  Totali
                </span>
                <span className="text-3xl font-bold text-zinc-950 tracking-tight">
                  €{grandTotal}
                </span>
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={!!bookingCode}
                className="w-full bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-700 text-white text-sm font-medium py-3.5 rounded-xl transition-colors cursor-pointer disabled:cursor-default"
              >
                {bookingCode
                  ? `Konfirmuar (${bookingCode})`
                  : "Konfirmo rezervimin"}
              </button>

              <p className="text-xs text-zinc-400 text-center mt-3">
                Nuk tarifoheni deri në konfirmimin e dorëzimit të veturës.
              </p>
            </div>
          </aside>
        </form>
      </main>
    </div>
  );
}