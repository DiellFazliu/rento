import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";

const IMAGE_EXTS = new Set([".webp", ".jpg", ".jpeg", ".png"]);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getNextCarFolderId(carsDir: string, name: string): string {
  const slug = slugify(name) || "veture-e-re";
  if (!fs.existsSync(carsDir)) return `01-${slug}`;

  const existing = fs
    .readdirSync(carsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  let maxNum = 0;
  for (const folder of existing) {
    const match = folder.match(/^(\d+)-/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const prefix = String(maxNum + 1).padStart(2, "0");
  return `${prefix}-${slug}`;
}

function runPythonPipeline(
  projectRoot: string,
  scriptPath: string,
  args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const pythonBin = process.env.PYTHON_BIN || "python";
    const child = spawn(pythonBin, [scriptPath, ...args], {
      cwd: projectRoot,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });
    child.on("close", (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
    child.on("error", (err) => {
      resolve({ code: 1, stdout, stderr: err.message });
    });
  });
}

function collectImages(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectImages(fullPath));
    } else if (IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getReportItems(outputDir: string): JsonRecord[] {
  const reportPath = path.join(outputDir, "pipeline_report.json");
  if (!fs.existsSync(reportPath)) return [];

  const report: unknown = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
  if (Array.isArray(report)) return report.filter(isRecord);
  if (!isRecord(report)) return [];

  const items = report.items ?? report.results;
  return Array.isArray(items) ? items.filter(isRecord) : [];
}

function getReportString(item: JsonRecord, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

function resolveBatchImage(
  batchRoot: string,
  relativePath: unknown,
  defaultDirectory: "input" | "output"
): string | null {
  if (typeof relativePath !== "string" || relativePath.trim() === "") return null;

  const normalizedPath = relativePath.replace(/\\/g, "/");
  if (normalizedPath.startsWith("/") || /^[a-zA-Z]:/.test(normalizedPath)) {
    return null;
  }
  const parts = normalizedPath.split("/").filter(Boolean);
  if (parts.length === 0 || parts.some((part) => part === "." || part === "..")) {
    return null;
  }
  if (parts.length === 1) parts.unshift(defaultDirectory);

  const absolutePath = path.resolve(batchRoot, ...parts);
  const relativeToBatch = path.relative(batchRoot, absolutePath);
  if (
    relativeToBatch.startsWith("..") ||
    path.isAbsolute(relativeToBatch) ||
    !fs.existsSync(absolutePath) ||
    !fs.statSync(absolutePath).isFile()
  ) {
    return null;
  }
  return absolutePath;
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "Studio processing endpoint ready. Use POST to generate or publish.",
  });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const action = String(formData.get("action") || "generate");

    const cwd = process.cwd();
    const repoRoot = fs.existsSync(path.join(cwd, "run_pipeline.py"))
      ? cwd
      : path.resolve(cwd, "..");
    const scriptPath = path.join(repoRoot, "run_pipeline.py");
    const publicDir = path.join(cwd, "public");
    const carsDir = path.join(publicDir, "cars");

    if (action === "publish") {
      const batchId = String(formData.get("batchId") || "").replace(/[^a-zA-Z0-9_-]/g, "");
      if (!batchId) {
        return NextResponse.json({ error: "Mungon batchId për publikim." }, { status: 400 });
      }

      const previewOutDir = path.join(publicDir, "studio-previews", batchId, "output");
      const batchRoot = path.dirname(previewOutDir);
      const generatedFiles = collectImages(previewOutDir);
      const originalFiles = collectImages(path.join(batchRoot, "input"));
      if (generatedFiles.length === 0) {
        return NextResponse.json(
          { error: "Nuk u gjetën foto të gjeneruara për këtë sesion." },
          { status: 404 }
        );
      }
      const reportItems = getReportItems(previewOutDir);

      const name = String(formData.get("name") || "Veturë e re").trim();
      const price = Number(formData.get("price") || 85);
      const location = String(formData.get("location") || "Aeroporti i Prishtinës").trim();
      const horsepower = String(formData.get("horsepower") || "190 HP").trim();
      const transmission = String(formData.get("transmission") || "Automatik").trim();
      const fuel = String(formData.get("fuel") || "Diesel").trim();
      const seats = Number(formData.get("seats") || 5);
      const description = String(
        formData.get("description") ||
          `${name} me transmision ${transmission.toLowerCase()}, ${horsepower} dhe komoditet maksimal për çdo udhëtim.`
      ).trim();

      const carId = getNextCarFolderId(carsDir, name);
      const targetCarDir = path.join(carsDir, carId);
      fs.mkdirSync(targetCarDir, { recursive: true });

      const savedImageUrls: string[] = [];
      const showcasePairs: JsonRecord[] = [];
      generatedFiles.forEach((srcFile, index) => {
        const ext = path.extname(srcFile).toLowerCase() || ".webp";
        const destName = `${String(index + 1).padStart(2, "0")}-studio${ext}`;
        fs.copyFileSync(srcFile, path.join(targetCarDir, destName));
        savedImageUrls.push(`/cars/${encodeURIComponent(carId)}/${encodeURIComponent(destName)}`);

        const outputBaseName = path.basename(srcFile);
        const reportItem = reportItems.find((item) => {
          const outputName = getReportString(item, "output_rel", "output");
          return (
            outputName !== null &&
            path.posix.basename(outputName.replace(/\\/g, "/")) === outputBaseName
          );
        });
        const reportInput = reportItem
          ? resolveBatchImage(
              batchRoot,
              reportItem.input_rel ?? reportItem.file,
              "input"
            )
          : null;
        const fallbackInput =
          reportItems.length === 0 && originalFiles.length === generatedFiles.length
            ? originalFiles[index]
            : null;
        const originalFile = reportInput ?? fallbackInput;
        if (!originalFile) return;

        const beforeDir = path.join(targetCarDir, "before");
        fs.mkdirSync(beforeDir, { recursive: true });
        const originalExt = path.extname(originalFile).toLowerCase() || ".jpg";
        const beforeName = `${String(index + 1).padStart(2, "0")}-original${originalExt}`;
        fs.copyFileSync(originalFile, path.join(beforeDir, beforeName));
        showcasePairs.push({
          beforeImage: `before/${beforeName}`,
          afterImage: destName,
          beforeAlign: reportItem?.before_align,
          plateBoxNorm: reportItem?.plate_box_norm,
          angle: reportItem
            ? getReportString(reportItem, "angle", "view_type") ?? "Studio"
            : "Studio",
          bgStyle: reportItem
            ? getReportString(reportItem, "bg_style") ?? "OEM White Showroom"
            : "OEM White Showroom",
        });
      });

      const carJson = {
        id: carId,
        name,
        price,
        specs: `${horsepower} • ${transmission} • ${fuel}`,
        horsepower,
        transmission,
        fuel,
        seats,
        location,
        rating: 4.98,
        reviewsCount: 1,
        available: true,
        description,
        images: savedImageUrls,
        showcasePairs,
      };

      fs.writeFileSync(
        path.join(targetCarDir, "car.json"),
        JSON.stringify(carJson, null, 2),
        "utf-8"
      );

      fs.rmSync(path.join(publicDir, "studio-previews", batchId), {
        recursive: true,
        force: true,
      });

      return NextResponse.json({
        ok: true,
        carId,
        car: carJson,
      });
    }

    const files = formData.getAll("photos").filter((f): f is File => f instanceof File);
    if (files.length === 0 || files.length > 5) {
      return NextResponse.json(
        { error: "Ju lutem ngarkoni nga 1 deri në 5 foto të veturës." },
        { status: 400 }
      );
    }

    if (!fs.existsSync(scriptPath)) {
      return NextResponse.json(
        { error: `Nuk u gjet run_pipeline.py në ${scriptPath}` },
        { status: 500 }
      );
    }

    const bgStyle = String(formData.get("bgStyle") || "oem_white");
    const batchId = `batch_${Date.now()}`;
    const batchRoot = path.join(publicDir, "studio-previews", batchId);
    const inputDir = path.join(batchRoot, "input");
    const outputDir = path.join(batchRoot, "output");
    fs.mkdirSync(inputDir, { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });

    const originalUrls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = path.extname(file.name).toLowerCase() || ".jpg";
      const safeName = `${String(i + 1).padStart(2, "0")}-raw${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(path.join(inputDir, safeName), buf);
      originalUrls.push(`/studio-previews/${batchId}/input/${safeName}`);
    }

    const runResult = await runPythonPipeline(repoRoot, scriptPath, [
      "--input-dir",
      inputDir,
      "--output-dir",
      outputDir,
      "--bg-style",
      bgStyle,
      "--skip-catalog",
    ]);

    if (runResult.code !== 0) {
      fs.rmSync(batchRoot, { recursive: true, force: true });
      return NextResponse.json(
        {
          error: "Ekzekutimi i run_pipeline.py dështoi.",
          logs: (runResult.stderr || runResult.stdout).slice(-2000),
        },
        { status: 500 }
      );
    }

    const generatedFiles = collectImages(outputDir);
    if (generatedFiles.length === 0) {
      const tailLogs = (runResult.stdout + "\n" + runResult.stderr).trim().slice(-2000);
      fs.rmSync(batchRoot, { recursive: true, force: true });
      return NextResponse.json(
        {
          error:
            "Asnjë veturë nuk u detektua me sukses në fotot e ngarkuara. Kontrolloni që vetura të jetë e dukshme dhe e qartë.",
          logs: tailLogs,
        },
        { status: 422 }
      );
    }

    const previewUrls = generatedFiles.map((fullPath) => {
      const rel = path
        .relative(outputDir, fullPath)
        .split(path.sep)
        .map(encodeURIComponent)
        .join("/");
      return `/studio-previews/${batchId}/output/${rel}`;
    });

    return NextResponse.json({
      ok: true,
      batchId,
      originalUrls,
      previewUrls,
      logs: runResult.stdout.slice(-1500),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gabim i panjohur në server.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}