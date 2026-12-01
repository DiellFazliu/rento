"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();

  if (pathname === "/map") {
    return null;
  }

  return (
    <footer className="w-full bg-white border-t border-zinc-200/80 text-zinc-500 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-sm font-semibold tracking-tight text-zinc-900 flex items-center gap-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-zinc-900" />
            <span>RENTO</span>
          </Link>
          <span className="text-zinc-300">|</span>
          <span className="text-xs text-zinc-500">
            Platformë moderne për qira veturash në Kosovë
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-zinc-600"
        >
          <Link href="/" className="hover:text-zinc-900 transition">
            Katalogu
          </Link>
          <Link href="/map" className="hover:text-zinc-900 transition">
            Harta
          </Link>
          <Link href="/studio/upload" className="hover:text-zinc-900 transition">
            Studio AI
          </Link>
          <Link href="/showcase" className="hover:text-zinc-900 transition">
            Para &amp; Pas
          </Link>
          <Link href="/compare" className="hover:text-zinc-900 transition">
            Krahaso
            </Link>
            <Link href="/partners" className="hover:text-zinc-900 transition">
            Për Agjenci
            </Link>
            <Link href="/reservations" className="hover:text-zinc-900 transition">
            Rezervimet
            </Link>
          <a
            href="mailto:info@rento-ks.com"
            className="hover:text-zinc-900 transition"
          >
            Kontakti
          </a>
        </nav>

        <div className="text-xs text-zinc-400 flex items-center gap-2">
          <span>Prishtinë, RKS</span>
          <span>•</span>
          <span>© 2026 Rento</span>
        </div>
      </div>
    </footer>
  );
}