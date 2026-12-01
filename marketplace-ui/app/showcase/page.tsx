import fs from "fs";
import path from "path";
import { connection } from "next/server";
import ShowcaseClient, { type ShowcasePair } from "../components/ShowcaseClient";

export const metadata = {
  title: "AI Studio Showcase — Para & Pas | Rento",
  description:
    "Krahaso fotot origjinale me rezultatin e përpunuar nga Rento Studio AI: heqje sfondi, ndriçim showroom-i dhe ribrandim i targës.",
};

export const instant = false;

type JsonRecord = Record<string, unknown>;

const LEGACY_ALIGNMENT: ShowcasePair["beforeAlign"] = {
  scale: 1,
  translateX: 0,
  translateY: 0,
  rotate: 0,
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getBeforeAlignment(value: unknown): ShowcasePair["beforeAlign"] {
  if (!isRecord(value)) {
    return LEGACY_ALIGNMENT;
  }

  const scale = getFiniteNumber(value.scale);
  const translateX = getFiniteNumber(value.translateX);
  const translateY = getFiniteNumber(value.translateY);
  const rotate = getFiniteNumber(value.rotate) ?? 0;
  if (
    scale === null ||
    scale <= 0 ||
    translateX === null ||
    translateY === null
  ) {
    return LEGACY_ALIGNMENT;
  }
  return { scale, translateX, translateY, rotate };
}

function getPlateFocus(value: unknown): string {
  if (!Array.isArray(value) || value.length < 2) {
    return "50% 68%";
  }
  const x = getFiniteNumber(value[0]);
  const y = getFiniteNumber(value[1]);
  if (x === null || y === null) {
    return "50% 68%";
  }
  const clamp = (coordinate: number) =>
    Math.min(1, Math.max(0, coordinate)) * 100;
  return `${clamp(x).toFixed(2)}% ${clamp(y).toFixed(2)}%`;
}

function resolveCarAsset(
  carId: string,
  carDir: string,
  relativePath: unknown
): string | null {
  if (typeof relativePath !== "string" || relativePath.trim() === "") {
    return null;
  }

  const normalizedPath = relativePath.replace(/\\/g, "/");
  if (normalizedPath.startsWith("/") || /^[a-zA-Z]:/.test(normalizedPath)) {
    return null;
  }
  const parts = normalizedPath.split("/").filter(Boolean);
  if (parts.length === 0 || parts.some((part) => part === "." || part === "..")) {
    return null;
  }
  const absolutePath = path.resolve(carDir, ...parts);
  const relativeToCar = path.relative(carDir, absolutePath);
  if (
    relativeToCar.startsWith("..") ||
    path.isAbsolute(relativeToCar) ||
    !fs.existsSync(absolutePath) ||
    !fs.statSync(absolutePath).isFile()
  ) {
    return null;
  }

  return `/cars/${encodeURIComponent(carId)}/${parts
    .map(encodeURIComponent)
    .join("/")}`;
}

function loadPairsFromPublishedCars(): ShowcasePair[] {
  const carsDir = path.join(process.cwd(), "public", "cars");
  if (!fs.existsSync(carsDir)) {
    return [];
  }

  const cars = fs
    .readdirSync(carsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse();

  const pairs: ShowcasePair[] = [];
  for (const carId of cars) {
    const carDir = path.join(carsDir, carId);
    const metadataPath = path.join(carDir, "car.json");
    if (!fs.existsSync(metadataPath)) {
      continue;
    }

    let car: JsonRecord;
    try {
      const metadata: unknown = JSON.parse(fs.readFileSync(metadataPath, "utf-8"));
      if (!isRecord(metadata)) continue;
      car = metadata;
    } catch (error) {
      console.error(`Showcase: failed to read published car ${metadataPath}`, error);
      continue;
    }

    if (car.available !== true || !Array.isArray(car.showcasePairs)) continue;

    const carName =
      typeof car.name === "string" && car.name.trim() !== ""
        ? car.name
        : carId;
    for (const item of car.showcasePairs) {
      if (!isRecord(item)) continue;
      const beforePath = resolveCarAsset(carId, carDir, item.beforeImage);
      const afterPath = resolveCarAsset(carId, carDir, item.afterImage);
      if (!beforePath || !afterPath) continue;

      const angle =
        typeof item.angle === "string" && item.angle.trim() !== ""
          ? item.angle
          : "Three-Quarter Front";
      const bgStyle =
        typeof item.bgStyle === "string" && item.bgStyle.trim() !== ""
          ? item.bgStyle
          : "OEM White Showroom";
      pairs.push({
        id: `${carId}-${pairs.length}`,
        title: `${carName} (${angle})`,
        angle,
        bgStyle,
        beforeImg: beforePath,
        afterImg: afterPath,
        beforeAlign: getBeforeAlignment(item.beforeAlign),
        plateFocus: getPlateFocus(item.plateBoxNorm),
        wheelFocus: "52% 74%",
        glassFocus: "48% 32%",
      });
    }
  }

  return pairs;
}

export default async function ShowcasePage() {
  await connection();
  const dynamicPairs = loadPairsFromPublishedCars();

  return (
    <ShowcaseClient pairs={dynamicPairs} />
  );
}
