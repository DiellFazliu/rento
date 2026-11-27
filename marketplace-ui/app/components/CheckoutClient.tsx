"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CarListing } from "../lib/cars";

export default function CheckoutClient({ car }: { car: CarListing }) {
  const [days, setDays] = useState(5);
  const [pickupLocation, setPickupLocation] = useState(
    car.location || "Aeroporti i Prishtinës (PRN)"
  );
  const [pickupDate, setPickupDate] = useState("20 Qershor");
  const [returnDate, setReturnDate] = useState("25 Qershor");
  const [fullInsurance, setFullInsurance] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "cash">("card");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const baseTotal = car.price * days;
  const insuranceFee = fullInsurance ? 10 * days : 0;
  const grandTotal = baseTotal + insuranceFee;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-gray-900 font-sans flex justify-center sm:py-8 sm:px-4">
      <div className="w-full max-w-2xl bg-white sm:rounded-[36px] sm:shadow-[0_12px_45px_rgba(0,0,0,0.06)] sm:border sm:border-gray-100 overflow-hidden flex flex-col">
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-gray-100">
          <Link
            href={`/cars/${encodeURIComponent(car.id)}`}
            aria-label="Kthehu te vetura"
            className="w-11 h-11 rounded-full bg-[#F7F8FA] border border-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-100 transition"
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

          <h1 className="text-lg sm:text-xl font-black text-gray-950 tracking-tight">
            Konfirmo rezervimin
          </h1>

          {car.agencyLogo ? (
            <div className="h-10 px-2.5 rounded-2xl bg-[#F7F8FA] border border-gray-100 flex items-center justify-center">
              <img
                src={car.agencyLogo}
                alt="Agency logo"
                className="h-5 w-auto max-w-[74px] object-contain"
              />
            </div>
          ) : (
            <div className="w-11" />
          )}
        </div>

        <form onSubmit={handleConfirm} className="px-6 py-6 flex-1 flex flex-col gap-6">
          <div className="bg-[#F6F7F9] rounded-[24px] p-3.5 flex items-center gap-4">
            <div className="relative w-28 sm:w-32 aspect-[16/10] rounded-2xl bg-white overflow-hidden shrink-0 border border-gray-100">
              <Image
                src={car.images[0]}
                alt={car.name}
                fill
                unoptimized
                className="object-cover object-[50%_54%] scale-[1.22]"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-900 mb-0.5">
                <span className="text-[#D4F500] text-sm">★</span>
                <span>{car.rating.toFixed(2)}</span>
                <span className="text-gray-400 font-medium">
                  ({car.reviewsCount})
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-gray-950 truncate">
                {car.name}
              </h2>
              <p className="text-xs text-gray-500 font-medium truncate mt-0.5">
                {car.horsepower} • {car.transmission} • {car.fuel}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-gray-950 mb-3">
              Detajet e marrjes & kthimit
            </h3>

            <div className="bg-[#F6F7F9] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-200/70">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center text-sm shrink-0">
                    📍
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-gray-400">
                      Lokacioni
                    </div>
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      className="bg-transparent text-sm font-bold text-gray-900 focus:outline-none w-full truncate"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-xl p-3 border border-gray-100">
                  <div className="text-[11px] font-semibold text-gray-400 mb-0.5">
                    Marja
                  </div>
                  <input
                    type="text"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="bg-transparent text-sm font-extrabold text-gray-900 focus:outline-none w-full"
                  />
                </div>

                <div className="bg-white rounded-xl p-3 border border-gray-100">
                  <div className="text-[11px] font-semibold text-gray-400 mb-0.5">
                    Kthimi
                  </div>
                  <input
                    type="text"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="bg-transparent text-sm font-extrabold text-gray-900 focus:outline-none w-full"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-gray-500">
                  Kohëzgjatja totale
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDays((d) => Math.max(1, d - 1))}
                    className="w-7 h-7 rounded-full bg-white border border-gray-200 font-bold text-gray-900 hover:bg-gray-100 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="text-sm font-extrabold text-gray-950 min-w-[52px] text-center">
                    {days} ditë
                  </span>
                  <button
                    type="button"
                    onClick={() => setDays((d) => d + 1)}
                    className="w-7 h-7 rounded-full bg-white border border-gray-200 font-bold text-gray-900 hover:bg-gray-100 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-gray-950 mb-3">
              Të dhënat e shoferit
            </h3>

            <div className="space-y-3">
              <input
                type="text"
                required
                placeholder="Emri dhe mbiemri"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-3.5 rounded-2xl bg-[#F6F7F9] border border-transparent focus:border-gray-300 focus:bg-white text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none transition"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  required
                  placeholder="Numri i telefonit (+383 ...)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-[#F6F7F9] border border-transparent focus:border-gray-300 focus:bg-white text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none transition"
                />
                <input
                  type="email"
                  required
                  placeholder="Email adresa"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-[#F6F7F9] border border-transparent focus:border-gray-300 focus:bg-white text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none transition"
                />
              </div>
            </div>
          </div>

          <div
            onClick={() => setFullInsurance((p) => !p)}
            className="bg-[#F6F7F9] rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer select-none"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#EEFF99] flex items-center justify-center shrink-0">
                🛡️
              </div>
              <div>
                <div className="text-[15px] font-extrabold text-gray-900">
                  Full Kasko Protection (+€10/ditë)
                </div>
                <div className="text-xs text-gray-500 font-medium">
                  Mbulim 100% pa franshizë + 24/7 Roadside Assistance
                </div>
              </div>
            </div>

            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 transition ${
                fullInsurance
                  ? "bg-[#D6FF00] text-gray-950"
                  : "bg-white border border-gray-200 text-transparent"
              }`}
            >
              ✓
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-gray-950 mb-3">
              Mënyra e pagesës
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod("card")}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center gap-3 ${
                  paymentMethod === "card"
                    ? "bg-[#EEFF99]/45 border-[#C4EC00]"
                    : "bg-[#F6F7F9] border-transparent hover:bg-gray-100"
                }`}
              >
                <span className="text-lg">💳</span>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-gray-900">
                    Kartelë Bankare
                  </div>
                  <div className="text-[11px] text-gray-500">Visa / Mastercard</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("cash")}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center gap-3 ${
                  paymentMethod === "cash"
                    ? "bg-[#EEFF99]/45 border-[#C4EC00]"
                    : "bg-[#F6F7F9] border-transparent hover:bg-gray-100"
                }`}
              >
                <span className="text-lg">💵</span>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-gray-900">
                    Në dorëzim
                  </div>
                  <div className="text-[11px] text-gray-500">Paguaj kur merr veturën</div>
                </div>
              </button>
            </div>
          </div>

          <div className="bg-[#F6F7F9] rounded-2xl p-4 space-y-2 text-sm">
            <div className="flex justify-between text-gray-600 font-medium">
              <span>
                €{car.price} × {days} ditë
              </span>
              <span className="font-bold text-gray-900">€{baseTotal}</span>
            </div>
            <div className="flex justify-between text-gray-600 font-medium">
              <span>Sigurimi bazë & taksat</span>
              <span className="font-bold text-gray-900">Falas</span>
            </div>
            {fullInsurance && (
              <div className="flex justify-between text-gray-600 font-medium">
                <span>Full Kasko (€10 × {days} ditë)</span>
                <span className="font-bold text-gray-900">€{insuranceFee}</span>
              </div>
            )}
            <div className="pt-2.5 border-t border-gray-200/80 flex justify-between items-baseline">
              <span className="font-extrabold text-gray-950">Totali</span>
              <span className="text-2xl font-black text-[#C4EC00]">
                €{grandTotal}
              </span>
            </div>
          </div>

          {submitted && (
            <div className="rounded-2xl bg-[#EEFF99] border border-[#C4EC00] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-gray-950">
                  Rezervimi u konfirmua me sukses! 🎉
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5">
                  Detajet për {car.name} u dërguan në {email || "email-in tuaj"}.
                </div>
              </div>
              <Link
                href="/"
                className="px-4 py-2 rounded-full bg-gray-950 text-white text-xs font-bold shrink-0"
              >
                Ballina
              </Link>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-2 pb-4 border-b border-gray-100 mt-auto">
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black text-[#C4EC00] tracking-tight">
                €{grandTotal}
              </span>
              <span className="text-sm text-gray-400 font-medium">
                / {days} ditë
              </span>
            </div>

            <button
              type="submit"
              className="bg-[#D6FF00] hover:bg-[#c8f000] active:scale-[0.99] text-gray-950 font-extrabold px-7 py-4 rounded-full text-sm sm:text-base transition-all inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <span>{submitted ? "U rezervua ✓" : "Paguaj & Rezervo"}</span>
              {!submitted && <span>→</span>}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-bold text-gray-700">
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
        </form>
      </div>
    </div>
  );
}