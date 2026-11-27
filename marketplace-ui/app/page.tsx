import Link from "next/link";
import { getCars } from "./lib/cars";
import MarketplaceClient from "./components/MarketplaceClient";

export default async function Home() {
  const cars = await getCars();

  return (
    <main className="min-h-screen bg-[#F7F8FA] text-gray-900 pb-24 sm:pb-12 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
        <header className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2">
            <span className="text-3xl font-black italic tracking-tighter text-[#D6FF00] select-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]">
              R
            </span>
            <span className="text-2xl font-black tracking-tight text-gray-900">
              Rento
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/map"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-gray-100 shadow-xs text-sm font-bold text-gray-900 hover:bg-[#D6FF00] transition"
            >
              <span>📍</span>
              <span>Shiko në hartë</span>
            </Link>
            <button
              type="button"
              aria-label="Kërko"
              className="w-11 h-11 rounded-full bg-white border border-gray-100 flex items-center justify-center shadow-xs cursor-pointer hover:bg-gray-50 transition"
            >
              🔍
            </button>
            <button
              type="button"
              aria-label="Njoftimet"
              className="w-11 h-11 rounded-full bg-white border border-gray-100 flex items-center justify-center shadow-xs cursor-pointer hover:bg-gray-50 transition"
            >
              🔔
            </button>
          </div>
        </header>

        <div className="mb-6">
          <p className="text-sm sm:text-base font-semibold text-gray-500 mb-0.5">
            Mirë se vini! 👋
          </p>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-gray-950">
            Rento Kosovo
          </h1>
        </div>

        <MarketplaceClient cars={cars} />
      </div>

      {/* Bottom Navigation Bar (Mobile) */}
      <nav className="fixed bottom-2 inset-x-3 bg-white/95 backdrop-blur-md border border-gray-100 rounded-full px-4 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.08)] flex justify-around items-center md:hidden z-40">
        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full bg-[#D6FF00] text-gray-950"
        >
          <span className="text-sm font-bold">⌂</span>
          <span className="text-[11px] font-extrabold">Home</span>
        </Link>

        <Link
          href="/map"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">📍</span>
          <span className="text-[11px] font-semibold">Map</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">📅</span>
          <span className="text-[11px] font-semibold">Rezervimet</span>
        </Link>

        <Link
          href="/"
          className="flex flex-col items-center gap-0.5 text-gray-500 px-3 py-1"
        >
          <span className="text-base">👤</span>
          <span className="text-[11px] font-semibold">Profili</span>
        </Link>
      </nav>
    </main>
  );
}