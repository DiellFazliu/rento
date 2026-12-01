import { Suspense } from "react";
import { getCars } from "../lib/cars";
import ReservationsClient from "../components/ReservationsClient";

export const metadata = {
  title: "Rezervimet e Mia — Voucher-at Dixhitalë | Rento",
  description:
    "Shiko dhe menaxho rezervimet e tua të veturave në Rento me konfirmim të menjëhershëm.",
};

async function ReservationsContent() {
  const cars = await getCars();
  return <ReservationsClient cars={cars} />;
}

export default function ReservationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
        </div>
      }
    >
      <ReservationsContent />
    </Suspense>
  );
}