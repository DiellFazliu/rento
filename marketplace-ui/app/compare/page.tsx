import { Suspense } from "react";
import { getCars } from "../lib/cars";
import CompareClient from "../components/CompareClient";

export const metadata = {
  title: "Krahasimi i Veturave — Galeria e Flotës | Rento",
  description:
    "Krahaso veturat krah për krah në të njëjtin ambient studioje me spesifikasiome, çmime dhe foto të unifikuara.",
};

async function CompareContent() {
  const cars = await getCars();
  return <CompareClient cars={cars} />;
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
        </div>
      }
    >
      <CompareContent />
    </Suspense>
  );
}