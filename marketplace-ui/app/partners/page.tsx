import { Suspense } from "react";
import { getCars } from "../lib/cars";
import PartnersClient from "../components/PartnersClient";

export const metadata = {
  title: "Rento për Agjenci & Partnerë — Studio AI & Menaxhimi i Flotës",
  description:
    "Unifiko fotot e flotës sate në studio me ndriçim profesional dhe targë të branduar brenda sekondave.",
};

async function PartnersContent() {
  const cars = await getCars();
  return <PartnersClient cars={cars} />;
}

export default function PartnersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
        </div>
      }
    >
      <PartnersContent />
    </Suspense>
  );
}