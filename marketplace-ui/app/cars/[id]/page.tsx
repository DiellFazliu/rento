import { notFound } from "next/navigation";
import { getCarById } from "../../lib/cars";
import CarDetailClient from "../../components/CarDetailClient";

export default async function CarDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const car = await getCarById(id);

  if (!car) {
    notFound();
  }

  return <CarDetailClient car={car} />;
}