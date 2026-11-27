import fs from "fs";
import path from "path";

export interface CarListing {
  id: string;
  name: string;
  price: number;
  deposit?: number;
  specs: string;
  location: string;
  transmission: string;
  horsepower: string;
  fuel: string;
  seats?: number;
  available?: boolean;
  rating: number;
  reviewsCount: number;
  description: string;
  images: string[];
  agencyLogo?: string;
}

const MOCK_CARS = [
  {
    name: "BMW 320d Touring",
    price: 85,
    specs: "190 HP • Automatik • Diesel",
    horsepower: "190 HP",
    transmission: "Automatik",
    fuel: "Diesel",
    description:
      "Komoditet dhe ekonomi e lartë për udhëtime të gjata apo ditore. BMW 320d Touring ofron hapësirë të bollshme, teknologji moderne dhe siguri maksimale në çdo rrugë.",
  },
  {
    name: "Mercedes-Benz C220d",
    price: 95,
    specs: "194 HP • Automatik • Diesel",
    horsepower: "194 HP",
    transmission: "Automatik",
    fuel: "Diesel",
    description:
      "Elegancë dhe rehati superiore me interier luksoz dhe transmision automatik 9G-TRONIC. Zgjedhja ideale për udhëtime biznesi dhe pushime në Kosovë e rajon.",
  },
  {
    name: "BMW 520d xDrive",
    price: 110,
    specs: "190 HP • Automatik • Diesel",
    horsepower: "190 HP",
    transmission: "Automatik",
    fuel: "Diesel",
    description:
      "Tërheqje në të katër rrotat xDrive dhe stabilitet i jashtëzakonshëm në çdo stinë. Përfshin asistencë moderne të shoferit, navigacion dhe sedilje komode.",
  },
  {
    name: "Audi RS3 Sportback",
    price: 85,
    specs: "400 HP • Automatik • Benzinë",
    horsepower: "400 HP",
    transmission: "Automatik",
    fuel: "Benzinë",
    description:
      "Performancë e jashtëzakonshme dhe dizajn sportiv. Audi RS3 është zgjedhja perfekte për udhëtime në Kosovë dhe më gjerë, me reagim të menjëhershëm dhe komoditet premium.",
  },
];

const SUPPORTED_IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function formatFolderName(folder: string): string {
  return folder
    .replace(/^\d+-/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getAgencyLogos(logosDir: string): { key: string; url: string }[] {
  const supported = new Set([".jpg", ".jpeg", ".png", ".webp", ".svg"]);
  try {
    if (!fs.existsSync(logosDir)) return [];
    return fs
      .readdirSync(logosDir)
      .filter((file) => supported.has(path.extname(file).toLowerCase()))
      .sort()
      .map((file) => ({
        key: path.parse(file).name.toLowerCase(),
        url: `/images2/${encodeURIComponent(file)}`,
      }));
  } catch {
    return [];
  }
}

function resolveAgencyLogo(
  identifier: string,
  index: number,
  logos: { key: string; url: string }[]
): string | undefined {
  if (logos.length === 0) return undefined;
  const normalized = identifier.toLowerCase();
  const matched = logos.find(
    (logo) => normalized.includes(logo.key) || logo.key.includes(normalized)
  );
  return matched ? matched.url : logos[index % logos.length].url;
}

/**
 * Lexon direkt folderat e veturave në public/cars/<car_id>/ (secili me fotot dhe car.json e vet)
 */
function readCarsFromFolderStructure(
  carsDir: string,
  agencyLogos: { key: string; url: string }[]
): CarListing[] {
  if (!fs.existsSync(carsDir)) return [];

  const subdirs = fs
    .readdirSync(carsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const listings: CarListing[] = [];

  subdirs.forEach((dir, idx) => {
    const folderPath = path.join(carsDir, dir.name);
    const photoFiles = fs
      .readdirSync(folderPath)
      .filter((file) => SUPPORTED_IMAGE_EXTS.has(path.extname(file).toLowerCase()))
      .sort();

    if (photoFiles.length === 0) return;

    const imageUrls = photoFiles.map(
      (file) =>
        `/cars/${encodeURIComponent(dir.name)}/${encodeURIComponent(file)}`
    );

    const mock = MOCK_CARS[idx % MOCK_CARS.length];
    const carJsonPath = path.join(folderPath, "car.json");
    let meta: Partial<CarListing> = {};

    if (fs.existsSync(carJsonPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(carJsonPath, "utf-8"));
      } catch (e) {
        console.error(`Failed to parse ${carJsonPath}:`, e);
      }
    }

    if (meta.available === false) return;

    const horsepower = meta.horsepower || mock.horsepower;
    const transmission = meta.transmission || mock.transmission;
    const fuel = meta.fuel || mock.fuel;
    const name = meta.name || formatFolderName(dir.name);

    listings.push({
      id: meta.id || dir.name,
      name,
      price: typeof meta.price === "number" ? meta.price : mock.price,
      deposit: meta.deposit,
      specs: meta.specs || `${horsepower} • ${transmission} • ${fuel}`,
      location: meta.location || "Aeroporti i Prishtinës",
      transmission,
      horsepower,
      fuel,
      seats: meta.seats ?? 5,
      available: true,
      rating: typeof meta.rating === "number" ? meta.rating : 4.98,
      reviewsCount:
        typeof meta.reviewsCount === "number" ? meta.reviewsCount : 124,
      description: meta.description || mock.description,
      agencyLogo:
        meta.agencyLogo ||
        resolveAgencyLogo(`${dir.name} ${name}`, idx, agencyLogos),
      images: imageUrls,
    });
  });

  return listings;
}

export async function getCars(): Promise<CarListing[]> {
  const publicDir = path.join(process.cwd(), "public");
  const carsDir = path.join(publicDir, "cars");
  const logosDir = path.join(publicDir, "images2");
  const agencyLogos = getAgencyLogos(logosDir);

  // 1. Lexo direkt folderat në public/cars/<car_id>/ të gjeneruara nga run_pipeline.py
  const folderCars = readCarsFromFolderStructure(carsDir, agencyLogos);
  if (folderCars.length > 0) {
    return folderCars;
  }

  // 2. Fallback në catalog.json nëse ekziston
  const catalogPath = path.join(carsDir, "catalog.json");
  if (fs.existsSync(catalogPath)) {
    try {
      const raw = fs.readFileSync(catalogPath, "utf-8");
      const items: CarListing[] = JSON.parse(raw);
      if (items.length > 0) {
        return items
          .filter((car) => car.available !== false)
          .map((car, idx) => ({
            ...car,
            agencyLogo:
              car.agencyLogo ||
              resolveAgencyLogo(`${car.id} ${car.name}`, idx, agencyLogos),
          }));
      }
    } catch (e) {
      console.error("Failed to parse catalog.json:", e);
    }
  }

  // 3. Fallback i fundit në public/images/
  const imagesDir = path.join(publicDir, "images");
  try {
    if (!fs.existsSync(imagesDir)) return [];
    const entries = fs
      .readdirSync(imagesDir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));

    const listings: CarListing[] = [];

    const folders = entries.filter((entry) => entry.isDirectory());
    folders.forEach((dir, idx) => {
      const folderPath = path.join(imagesDir, dir.name);
      const carFiles = fs
        .readdirSync(folderPath)
        .filter((file) =>
          SUPPORTED_IMAGE_EXTS.has(path.extname(file).toLowerCase())
        )
        .sort();

      if (carFiles.length > 0) {
        const mock = MOCK_CARS[idx % MOCK_CARS.length];
        listings.push({
          id: dir.name,
          name: formatFolderName(dir.name),
          price: mock.price,
          specs: mock.specs,
          horsepower: mock.horsepower,
          transmission: mock.transmission,
          fuel: mock.fuel,
          seats: 5,
          location: "Aeroporti i Prishtinës",
          rating: 4.98,
          reviewsCount: 124,
          description: mock.description,
          agencyLogo: resolveAgencyLogo(dir.name, idx, agencyLogos),
          images: carFiles.map(
            (file) =>
              `/images/${encodeURIComponent(dir.name)}/${encodeURIComponent(file)}`
          ),
        });
      }
    });

    const looseFiles = entries.filter(
      (entry) =>
        entry.isFile() &&
        SUPPORTED_IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())
    );
    looseFiles.forEach((file) => {
      const totalIdx = listings.length;
      const mock = MOCK_CARS[totalIdx % MOCK_CARS.length];
      listings.push({
        id: file.name,
        name: mock.name,
        price: mock.price,
        specs: mock.specs,
        horsepower: mock.horsepower,
        transmission: mock.transmission,
        fuel: mock.fuel,
        seats: 5,
        location: "Aeroporti i Prishtinës",
        rating: 4.98,
        reviewsCount: 124,
        description: mock.description,
        agencyLogo: resolveAgencyLogo(file.name, totalIdx, agencyLogos),
        images: [`/images/${encodeURIComponent(file.name)}`],
      });
    });

    return listings;
  } catch (e) {
    console.error("Failed to read images directory:", e);
    return [];
  }
}

export async function getCarById(id: string): Promise<CarListing | undefined> {
  const decodedId = decodeURIComponent(id);
  const cars = await getCars();
  return cars.find((c) => c.id === decodedId || c.id === id);
}