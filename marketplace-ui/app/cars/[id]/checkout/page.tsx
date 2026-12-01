import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCarById } from "../../../lib/cars";
import CheckoutClient from "../../../components/CheckoutClient";

async function CheckoutContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const car = await getCarById(id);

  if (!car) {
    notFound();
  }

  return <CheckoutClient car={car} />;
}

export default function CheckoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" />
        </div>
      }
    >
      <CheckoutContent params={params} />
    </Suspense>
  );
}