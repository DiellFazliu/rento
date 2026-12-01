import Link from "next/link";
import { getCars } from "./lib/cars";
import MarketplaceClient from "./components/MarketplaceClient";

export default async function Home() {
  const cars = await getCars();

  return (
    <main className="min-h-screen bg-white text-zinc-900 antialiased pb-24 md:pb-16">
      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div className="mb-8 pb-6 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
              Veturat e disponueshme
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Zgjidh veturën dhe rezervo direkt pa komisione shtesë.
            </p>
          </div>

          <div className="text-xs font-medium text-zinc-500">
            {cars.length} {cars.length === 1 ? "veturë" : "vetura"} në katalog
          </div>
        </div>

        <MarketplaceClient cars={cars} />
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-zinc-200 px-6 py-2 flex justify-around items-center md:hidden z-40">
        <Link
          href="/"
          className="flex flex-col items-center gap-1 py-1 text-zinc-950"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
            />
          </svg>
          <span className="text-[11px] font-medium">Katalogu</span>
        </Link>

        <Link
          href="/map"
          className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-zinc-900 transition-colors"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.75}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
            />
          </svg>
          <span className="text-[11px] font-medium">Harta</span>
        </Link>

        <Link
          href="/studio/upload"
          className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-zinc-900 transition-colors"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.75}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4.5v15m7.5-7.5h-15"
            />
          </svg>
          <span className="text-[11px] font-medium">Shto</span>
        </Link>
      </nav>
    </main>
  );
}