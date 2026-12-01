"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";

const NAV_LINKS = [
  { href: "/", label: "Katalogu" },
  { href: "/showcase", label: "Para & Pas" },
  { href: "/compare", label: "Krahaso" },
  { href: "/partners", label: "Për Agjenci" },
  { href: "/reservations", label: "Rezervimet" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeBookingsCount, setActiveBookingsCount] = useState(0);

  useEffect(() => {
    const syncCount = () => {
      try {
        const raw = localStorage.getItem("rento_bookings");
        if (!raw) {
          setActiveBookingsCount(0);
          return;
        }
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const active = parsed.filter((b) => b.status !== "cancelled").length;
          setActiveBookingsCount(active);
        }
      } catch {
        setActiveBookingsCount(0);
      }
    };

    syncCount();
    window.addEventListener("storage", syncCount);
    return () => window.removeEventListener("storage", syncCount);
  }, [pathname]);

  // Fshihe vetëm në /map ku harta zë ekranin e plotë
  if (pathname === "/map") {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-zinc-200/80 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo (Rento Kosovo) */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-baseline gap-1.5 shrink-0"
        >
          <span className="text-lg font-bold tracking-tight text-zinc-950">
            Rento
          </span>
          <span className="text-xs font-normal text-zinc-400">Kosovo</span>
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-1"
        >
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-2 rounded-full text-xs font-medium transition inline-flex items-center gap-1.5 ${
                  isActive
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100"
                }`}
              >
                <span>{link.label}</span>
                {link.href === "/reservations" && activeBookingsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive
                        ? "bg-white text-zinc-950"
                        : "bg-zinc-200 text-zinc-900"
                    }`}
                  >
                    {activeBookingsCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions — Look identik me rreshtin e poshtëm */}
        <div className="flex items-center gap-5">
          <Link
            href="/map"
            className="hidden sm:inline-block text-sm font-medium text-zinc-600 hover:text-zinc-950 transition"
          >
            Harta
          </Link>

          <Link
            href="/studio/upload"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-medium transition shadow-2xs"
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
                d="M12 4.5v15m7.5-7.5h-15"
              />
            </svg>
            <span>Shto veturë</span>
          </Link>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label="Hap menunë"
            className="md:hidden w-9 h-9 rounded-xl border border-zinc-200 flex items-center justify-center text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
          >
            {mobileOpen ? (
              <span className="text-sm font-semibold">✕</span>
            ) : (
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
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-zinc-200/80 bg-white px-4 py-4 space-y-1.5">
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                <span>{link.label}</span>
                {link.href === "/reservations" && activeBookingsCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      isActive
                        ? "bg-white text-zinc-950"
                        : "bg-zinc-200 text-zinc-900"
                    }`}
                  >
                    {activeBookingsCount}
                  </span>
                )}
              </Link>
            );
          })}
          <Link
            href="/map"
            onClick={() => setMobileOpen(false)}
            className="block px-4 py-2.5 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-100 transition"
          >
            Harta
          </Link>
        </div>
      )}
    </header>
  );
}