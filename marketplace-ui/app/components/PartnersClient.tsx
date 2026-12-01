"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CarListing } from "../lib/cars";

type StudioEnvId = "oem_white" | "concrete" | "obsidian" | "taupe";

interface StudioEnvironment {
  id: StudioEnvId;
  label: string;
  subtitle: string;
  swatchClass: string;
  stageStyle: React.CSSProperties;
  carFilterClass: string;
  floorGlowClass: string;
  isDark: boolean;
}

const STUDIO_ENVIRONMENTS: StudioEnvironment[] = [
  {
    id: "oem_white",
    label: "OEM White",
    subtitle: "Showroom zyrtar i pastër",
    swatchClass: "bg-white border-zinc-300",
    stageStyle: {
      background:
        "radial-gradient(ellipse at 50% 42%, #ffffff 0%, #f4f4f5 68%, #e4e4e7 100%)",
    },
    carFilterClass: "brightness-[1.02] contrast-[1.03]",
    floorGlowClass: "bg-zinc-900/10",
    isDark: false,
  },
  {
    id: "concrete",
    label: "Architectural Concrete",
    subtitle: "Beton modern industrial",
    swatchClass: "bg-zinc-400 border-zinc-500",
    stageStyle: {
      background:
        "radial-gradient(ellipse at 50% 40%, #e4e4e7 0%, #a1a1aa 62%, #71717a 100%)",
    },
    carFilterClass: "brightness-[0.98] contrast-[1.06] saturate-[0.95]",
    floorGlowClass: "bg-zinc-950/25",
    isDark: false,
  },
  {
    id: "obsidian",
    label: "Obsidian Dark",
    subtitle: "Studio luksoze me kontrast",
    swatchClass: "bg-zinc-950 border-zinc-800",
    stageStyle: {
      background:
        "radial-gradient(ellipse at 50% 38%, #27272a 0%, #121215 62%, #09090b 100%)",
    },
    carFilterClass: "brightness-[0.95] contrast-[1.12] saturate-[1.05]",
    floorGlowClass: "bg-black/60",
    isDark: true,
  },
  {
    id: "taupe",
    label: "Warm Taupe",
    subtitle: "Ton i ngrohtë editorial",
    swatchClass: "bg-[#d6ccc2] border-[#b8aba0]",
    stageStyle: {
      background:
        "radial-gradient(ellipse at 50% 42%, #f5ebe0 0%, #e3d5ca 65%, #d5bdaf 100%)",
    },
    carFilterClass: "brightness-[1.0] contrast-[1.04] sepia-[0.06]",
    floorGlowClass: "bg-stone-900/15",
    isDark: false,
  },
];

export default function PartnersClient({ cars }: { cars: CarListing[] }) {
  const [selectedEnvId, setSelectedEnvId] = useState<StudioEnvId>("oem_white");
  const [plateText, setPlateText] = useState("RENTO");
  const [selectedCarIdx, setSelectedCarIdx] = useState(0);
  const [batchViewMode, setBatchViewMode] = useState<"unified" | "raw">(
    "unified"
  );
  const [fleetSize, setFleetSize] = useState(15);

  // Formulari i partneritetit
  const [agencyName, setAgencyName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [city, setCity] = useState("Prishtinë");
  const [submitted, setSubmitted] = useState(false);

  const activeEnv =
    STUDIO_ENVIRONMENTS.find((e) => e.id === selectedEnvId) ||
    STUDIO_ENVIRONMENTS[0];

  const demoCars = cars.length > 0 ? cars : [];
  const activeCar = demoCars[selectedCarIdx] || demoCars[0];
  const fleetGrid = demoCars.slice(0, 4);

  const estimatedExtraBookings = Math.round(fleetSize * 2.4);
  const estimatedMonthlyGain = estimatedExtraBookings * 45;

  const handlePartnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    try {
      const existing = JSON.parse(
        localStorage.getItem("rento_partner_leads") || "[]"
      );
      existing.unshift({
        agencyName,
        contactPhone,
        city,
        fleetSize,
        preferredStudio: selectedEnvId,
        plateText,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem("rento_partner_leads", JSON.stringify(existing));
    } catch {
      // Injoro nëse localStorage nuk lejohet
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 antialiased pb-16">
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-10">
        {/* HERO + SECTION 1 BASHKË: Titulli, Nëntitulli & Testuesi Live */}
        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-zinc-200/80 pb-3.5">
            <div className="max-w-3xl space-y-1.5">
              <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 leading-[1.12]">

                Ktheje gjithë flotën tënde në një katalog zyrtar showroom-i.
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 leading-relaxed max-w-2xl">
                Ngarko 10–20 foto të shkrepura me telefon në parking. AI ynë heq
                sfondet e rrëmujshme, unifikon ndriçimin në 4 ambiente studioje
                dhe vendos targën e branduar të agjencisë sate automatikisht.
              </p>
            </div>

            {demoCars.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {demoCars.slice(0, 8).map((car, idx) => (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => setSelectedCarIdx(idx)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      selectedCarIdx === idx
                        ? "bg-zinc-900 text-white border-zinc-900"
                        : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
                    }`}
                  >
                    {car.name.split(" ").slice(0, 2).join(" ")}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-950">
              1. Testuesi Live i Studios &amp; Targës
            </h2>
            <p className="text-xs text-zinc-500">
              Zgjidh ambientin e studios dhe shkruaj emrin e agjencisë për të
              parë rezultatin në kohë reale.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Kontrollet (Majtas) */}
            <div className="lg:col-span-4 bg-zinc-50/70 rounded-3xl border border-zinc-200/80 p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Ambienti i Studios (4 Preset)
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {STUDIO_ENVIRONMENTS.map((env) => {
                      const active = env.id === selectedEnvId;
                      return (
                        <button
                          key={env.id}
                          type="button"
                          onClick={() => setSelectedEnvId(env.id)}
                          className={`p-2.5 rounded-2xl border text-left flex items-center gap-3 transition cursor-pointer ${
                            active
                              ? "bg-white border-zinc-950 shadow-xs"
                              : "bg-white/70 border-zinc-200 hover:bg-white hover:border-zinc-300"
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full border shrink-0 ${env.swatchClass}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-zinc-950 flex items-center justify-between">
                              <span>{env.label}</span>
                              <code className="text-[10px] text-zinc-400 font-mono">
                                {env.id}
                              </code>
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {env.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Plate Input */}
                <div className="pt-2.5 border-t border-zinc-200/80">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                    Teksti i Targës (Plate Branding)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={plateText}
                    onChange={(e) =>
                      setPlateText(e.target.value.toUpperCase() || "RENTO")
                    }
                    placeholder="P.sh. RENTO ose AUTO ADI"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-zinc-300 text-sm font-bold tracking-wider text-zinc-950 uppercase focus:outline-none focus:border-zinc-950 transition"
                  />

                  {/* Preview e mini-targës EU/RKS */}
                  <div className="mt-2.5 flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-zinc-200">
                    <span className="text-[11px] text-zinc-500">
                      Proporcioni EU (4.7:1):
                    </span>
                    <div className="inline-flex items-stretch h-6 rounded-[4px] border-[1.5px] border-zinc-900 overflow-hidden shadow-2xs bg-white">
                      <div className="w-3.5 bg-[#003399] flex flex-col items-center justify-end pb-0.5">
                        <span className="text-[6px] font-bold text-white leading-none">
                          RKS
                        </span>
                      </div>
                      <div className="px-2.5 flex items-center justify-center font-extrabold text-[11px] tracking-[0.14em] text-zinc-950">
                        {plateText || "RENTO"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-zinc-500 leading-relaxed pt-2.5 border-t border-zinc-200/80">
                Sistemi detekton automatikisht 4 qoshet e targës ekzistuese dhe
                projektion logon me perspektivë 3D + mbajtëse të zezë poshtë.
              </div>
            </div>

            {/* Skena Live (Djathtas) */}
            <div
              style={activeEnv.stageStyle}
              className="lg:col-span-8 relative rounded-3xl border border-zinc-200 overflow-hidden min-h-[340px] sm:min-h-[395px] flex flex-col justify-between p-5 transition-all duration-500"
            >
              {/* Top Badges */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border ${
                    activeEnv.isDark
                      ? "bg-white/10 border-white/15 text-white"
                      : "bg-white/90 border-zinc-200/80 text-zinc-800"
                  }`}
                >
                  Studio: {activeEnv.label}
                </span>

                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-mono backdrop-blur-md border ${
                    activeEnv.isDark
                      ? "bg-white/10 border-white/15 text-zinc-200"
                      : "bg-white/90 border-zinc-200/80 text-zinc-600"
                  }`}
                >
                  Targa: [{plateText || "RENTO"}]
                </span>
              </div>

              {/* Vetura e renditur në studio */}
              {activeCar ? (
                <div className="relative flex-1 my-2 flex items-center justify-center">
                  <div className="relative w-full max-w-2xl aspect-[16/10]">
                    <Image
                      src={activeCar.images[0]}
                      alt={activeCar.name}
                      fill
                      unoptimized
                      className={`object-contain mix-blend-multiply transition-all duration-500 ${
                        activeEnv.isDark ? "mix-blend-normal rounded-2xl" : ""
                      } ${activeEnv.carFilterClass}`}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-sm text-zinc-400">
                  Nuk u gjetën vetura për parashikim.
                </div>
              )}

              {/* Bottom Info Bar */}
              <div
                className={`relative z-10 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t text-xs ${
                  activeEnv.isDark
                    ? "border-white/10 text-zinc-300"
                    : "border-zinc-900/10 text-zinc-600"
                }`}
              >
                <span className="font-medium">
                  {activeCar?.name || "Flota Rento"} • Ndriçim i unifikuar
                </span>
                <Link
                  href="/studio/upload"
                  className={`font-semibold underline underline-offset-4 ${
                    activeEnv.isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  Ngarko fotot e tua →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 & 3 BASHKË: Batch Studio Preview + Kalkulatori & Partneriteti */}
        <section
          id="apply-partner"
          className="space-y-5 pt-6 border-t border-zinc-200/80"
        >
          {/* Pjesa e sipërme: Batch Studio Preview */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-950">
                2. Batch Studio Preview — Efekti i Unifikimit të Flotës
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Shiko si duket katalogu kur 10–20 vetura përpunohen njekohesisht
                me të njëjtin sfond, shkallë dhe targë.
              </p>
            </div>

            <div className="inline-flex p-1 rounded-full bg-zinc-100 border border-zinc-200 self-start">
              <button
                type="button"
                onClick={() => setBatchViewMode("unified")}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  batchViewMode === "unified"
                    ? "bg-zinc-900 text-white shadow-xs"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Me Rento Studio AI
              </button>
              <button
                type="button"
                onClick={() => setBatchViewMode("raw")}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  batchViewMode === "raw"
                    ? "bg-zinc-900 text-white shadow-xs"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Pa Unifikim (Sfonde të përziera)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {fleetGrid.map((car, index) => {
              const rawBgVariants = [
                "bg-amber-950/15",
                "bg-sky-900/15",
                "bg-stone-400/25",
                "bg-emerald-950/15",
              ];
              const rawTilt = [
                "scale-95 -rotate-1",
                "scale-105 translate-y-1",
                "scale-90 rotate-1",
                "scale-100 -translate-x-1",
              ];

              return (
                <div
                  key={car.id}
                  className="bg-white rounded-2xl border border-zinc-200/90 overflow-hidden flex flex-col transition-all duration-300"
                >
                  <div
                    className={`relative aspect-[16/9] overflow-hidden transition-colors duration-300 ${
                      batchViewMode === "unified"
                        ? "bg-white"
                        : rawBgVariants[index % rawBgVariants.length]
                    }`}
                  >
                    <Image
                      src={car.images[0]}
                      alt={car.name}
                      fill
                      unoptimized
                      className={`object-contain transition-all duration-500 ${
                        batchViewMode === "unified"
                          ? "scale-100 rotate-0"
                          : rawTilt[index % rawTilt.length]
                      }`}
                    />
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                        batchViewMode === "unified"
                          ? "bg-zinc-900 text-white"
                          : "bg-white/90 text-zinc-600 border border-zinc-200"
                      }`}
                    >
                      {batchViewMode === "unified"
                        ? `Targa: ${plateText || "RENTO"}`
                        : "Targë origjinale"}
                    </span>
                  </div>

                  <div className="px-3 py-2.5 flex items-center justify-between border-t border-zinc-100">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-950 truncate">
                        {car.name}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {car.transmission}
                      </div>
                    </div>
                    <div className="text-xs font-bold text-zinc-950 shrink-0">
                      €{car.price}/d
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pjesa e poshtme: Kalkulatori ROI & Formulari i Regjistrimit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1 items-stretch">
            {/* Kalkulatori */}
            <div className="lg:col-span-6 bg-zinc-950 text-white rounded-3xl p-6 flex flex-col justify-between space-y-4">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Ndikimi në Rezervime
                </span>
                <h3 className="text-xl font-semibold tracking-tight mt-0.5">
                  Llogarit potencialin e flotës sate
                </h3>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                  Katalogët me fotografi të unifikuara në studio rrisin klikimet
                  dhe besimin e klientëve ndërkombëtarë që rezervojnë online.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-zinc-300">Numri i veturave në flotë</span>
                  <span className="text-white font-bold text-sm">
                    {fleetSize} vetura
                  </span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={60}
                  value={fleetSize}
                  onChange={(e) => setFleetSize(Number(e.target.value))}
                  className="w-full accent-white cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>3 vetura</span>
                  <span>30 vetura</span>
                  <span>60+ vetura</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-800">
                <div className="bg-zinc-900 rounded-2xl p-3.5">
                  <div className="text-[11px] text-zinc-400">
                    Rezervime shtesë / muaj
                  </div>
                  <div className="text-xl font-bold text-white mt-0.5">
                    +{estimatedExtraBookings}
                  </div>
                </div>
                <div className="bg-zinc-900 rounded-2xl p-3.5">
                  <div className="text-[11px] text-zinc-400">
                    Të ardhura shtesë vlerësuar
                  </div>
                  <div className="text-xl font-bold text-white mt-0.5">
                    +€{estimatedMonthlyGain.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Formulari i Regjistrimit */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-zinc-200/90 p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-semibold text-zinc-950">
                  Regjistro agjencinë tënde në Rento
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Ekipi ynë aktivizon llogarinë e agjencisë dhe përpunon flotën
                  tënde të parë falas.
                </p>
              </div>

              {submitted ? (
                <div className="mt-4 p-4 rounded-2xl bg-zinc-50 border border-zinc-900 space-y-1.5">
                  <div className="text-sm font-semibold text-zinc-950">
                    Kërkesa u dërgua me sukses!
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Faleminderit,{" "}
                    <strong className="text-zinc-900">{agencyName}</strong>. Do
                    t&apos;ju kontaktojmë në{" "}
                    <strong className="text-zinc-900">{contactPhone}</strong> për
                    aktivizimin e flotës ({fleetSize} vetura) me ambientin{" "}
                    <code className="text-zinc-900 font-semibold">
                      {selectedEnvId}
                    </code>
                    .
                  </p>
                </div>
              ) : (
                <form onSubmit={handlePartnerSubmit} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Emri i agjencisë (Rent a Car)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="P.sh. Auto Prishtina Rent"
                      value={agencyName}
                      onChange={(e) => setAgencyName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Numri i telefonit / WhatsApp
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+383 4X XXX XXX"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Qyteti kryesor
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-950 focus:outline-none focus:border-zinc-900 transition"
                      >
                        <option value="Prishtinë">
                          Prishtinë / Aeroporti PRN
                        </option>
                        <option value="Prizren">Prizren</option>
                        <option value="Pejë">Pejë</option>
                        <option value="Ferizaj">Ferizaj</option>
                        <option value="Gjilan">Gjilan</option>
                        <option value="Gjakovë">Gjakovë</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-medium py-3 rounded-xl transition cursor-pointer mt-1"
                  >
                    Dërgo aplikimin për partneritet
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}