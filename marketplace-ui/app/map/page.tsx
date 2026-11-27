import { getCars } from "../lib/cars";
import MapExploreClient from "././../components/MapExploreClient";

export default async function MapPage() {
  const cars = await getCars();
  return <MapExploreClient cars={cars} />;
}