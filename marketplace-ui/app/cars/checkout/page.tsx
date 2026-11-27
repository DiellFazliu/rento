import { notFound } from "next/navigation";
import { getCarById } from "../../lib/cars";
import CheckoutClient from "../../components/CheckoutClient";

export default async function CheckoutPage({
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