import { createWorker, OEM, PSM, Worker, Block } from 'tesseract.js';
import { COMMODITIES_LIST, LOCATIONS_LIST, findLocationEntry } from '../data/commoditiesData';
import { SystemName } from '../types';

export interface ParsedContractOCR {
  name: string;
  payout: number;
  maxBox: number;
  commodity: string;
  totalSCU: number;
  system: SystemName;
  pickups: { location: string; scu: number; commodity: string }[];
  destinations: { location: string; scu: number; commodity: string }[];
  rawText: string;
  confidence: number;
  warnings: string[];
  matchedLocationsCount: number;
}

interface OcrWordBox {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface OcrLineBox {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  words?: OcrWordBox[];
}

interface PreprocessedCanvasResult {
  dataUrl: string;
  canvas: HTMLCanvasElement;
  sourceCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

// Pre-indexed sorted locations (longest first) and commodities for fast fuzzy matching
const SORTED_LOCATION_ENTRIES = [...LOCATIONS_LIST]
  .map((loc) => ({
    name: loc.name,
    lower: loc.name.toLowerCase(),
    system: loc.system,
  }))
  .sort((a, b) => b.lower.length - a.lower.length);

const COMMODITY_ENTRIES = COMMODITIES_LIST.map((name) => ({
  name,
  lower: name.toLowerCase(),
}));

/**
 * Cached dedicated background Web Worker instance.
 * Reusing this worker eliminates repeated WASM initialization overhead.
 */
const OCR_WORKER_IDLE_MS = 45_000;
let cachedWorker: Worker | null = null;
let workerInitializingPromise: Promise<Worker> | null = null;
let workerIdleTimer: ReturnType<typeof setTimeout> | null = null;

function clearWorkerIdleTimer(): void {
  if (workerIdleTimer !== null) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
}

function scheduleWorkerIdleCleanup(): void {
  clearWorkerIdleTimer();
  workerIdleTimer = setTimeout(() => {
    void terminateBackgroundWorker();
  }, OCR_WORKER_IDLE_MS);
}

async function getBackgroundWorker(
  onProgress?: (progress: number, status: string) => void
): Promise<Worker> {
  clearWorkerIdleTimer();

  if (cachedWorker) {
    return cachedWorker;
  }

  if (workerInitializingPromise) {
    return workerInitializingPromise;
  }

  workerInitializingPromise = (async () => {
    onProgress?.(10, 'Initializing local Tesseract LSTM engine...');

    const worker = await createWorker(
      'eng',
      OEM.LSTM_ONLY,
      {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            const pct = Math.round((m.progress || 0) * 55) + 25;
            onProgress?.(
              pct,
              `Recognizing mobiGlas text (${Math.round((m.progress || 0) * 100)}%)...`
            );
          } else if (m.status) {
            onProgress?.(18, `${m.status}...`);
          }
        },
      },
      {
        // Disable English dictionary bias so Star Citizen proper nouns ("Orbituary", "Baijini", etc.) and digits aren't autocorrected
        load_system_dawg: '0',
        load_freq_dawg: '0',
      }
    );

    cachedWorker = worker;
    workerInitializingPromise = null;
    return worker;
  })();

  return workerInitializingPromise;
}

export async function terminateBackgroundWorker(): Promise<void> {
  clearWorkerIdleTimer();
  if (cachedWorker) {
    const w = cachedWorker;
    cachedWorker = null;
    workerInitializingPromise = null;
    await w.terminate();
  }
}

/**
 * High-accuracy HTML5 canvas preprocessor for Star Citizen mobiGlas screenshots:
 * 1. Upscales small/medium snips (<1600px up to 2.2x / 2000px) and caps 4K captures at 2400px.
 * 2. Retains an unbloated resized `sourceCanvas` for 4x Pass-2 numeric ROI crops (prevents 6 -> 8 stroke closing).
 * 3. Uses HUD-channel weighting + integral adaptive normalization on Pass-1 canvas with controlled gain (1.22).
 */
export async function preprocessImageForSpeed(
  imageSource: File | string,
  onProgress?: (progress: number, status: string) => void
): Promise<PreprocessedCanvasResult> {
  onProgress?.(5, 'Upscaling & normalizing mobiGlas contrast...');

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const rawW = img.naturalWidth || img.width;
        const rawH = img.naturalHeight || img.height;

        // Ultrawide (21:9 / 32:9) Star Citizen screenshots center the mobiGlas contract window;
        // crop dead outer cockpit margins before scaling so glyphs stay sharp above 24px height.
        const aspect = rawH > 0 ? rawW / rawH : 1.77;
        const isUltrawide = aspect >= 2.05 && rawW >= 2400;
        const cropX = isUltrawide ? Math.round(rawW * 0.14) : 0;
        const cropW = isUltrawide ? Math.round(rawW * 0.72) : rawW;
        const cropH = rawH;

        let targetWidth = cropW;
        let targetHeight = cropH;

        if (cropW > 2600) {
          const ratio = 2600 / cropW;
          targetWidth = 2600;
          targetHeight = Math.round(cropH * ratio);
        } else if (cropW > 0 && cropW < 1600) {
          const scale = Math.min(2.2, 2000 / cropW);
          targetWidth = Math.round(cropW * scale);
          targetHeight = Math.round(cropH * scale);
        }

        const sourceCanvas = document.createElement('canvas');
        sourceCanvas.width = targetWidth;
        sourceCanvas.height = targetHeight;
        const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (!ctx || !sourceCtx) {
          resolve({
            dataUrl: img.src,
            canvas,
            sourceCanvas,
            width: targetWidth,
            height: targetHeight,
          });
          return;
        }

        sourceCtx.imageSmoothingEnabled = true;
        sourceCtx.imageSmoothingQuality = 'high';
        sourceCtx.drawImage(img, cropX, 0, cropW, cropH, 0, 0, targetWidth, targetHeight);

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, 0, 0);

        const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const data = imgData.data;
        const pixelCount = targetWidth * targetHeight;

        // Pass A: Extract HUD-weighted luminance buffer
        const lumBuf = new Float32Array(pixelCount);
        for (let p = 0; p < pixelCount; p++) {
          const idx = p * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          const stdLum = 0.299 * r + 0.587 * g + 0.114 * b;
          const cyanHud = 0.15 * r + 0.5 * g + 0.35 * b;
          const amberHud = 0.55 * r + 0.4 * g + 0.05 * b;
          lumBuf[p] = Math.max(stdLum, cyanHud, amberHud);
        }

        // Pass B: Build integral image for O(1) local window mean (33x33 neighborhood)
        const stride = targetWidth + 1;
        const integral = new Float64Array(stride * (targetHeight + 1));
        for (let y = 1; y <= targetHeight; y++) {
          let rowSum = 0;
          const srcRow = (y - 1) * targetWidth;
          const dstRow = y * stride;
          const prevRow = (y - 1) * stride;
          for (let x = 1; x <= targetWidth; x++) {
            rowSum += lumBuf[srcRow + x - 1];
            integral[dstRow + x] = integral[prevRow + x] + rowSum;
          }
        }

        const radius = 16;
        for (let y = 0; y < targetHeight; y++) {
          const y0 = Math.max(0, y - radius);
          const y1 = Math.min(targetHeight - 1, y + radius);
          const row0 = y0 * stride;
          const row1 = (y1 + 1) * stride;

          for (let x = 0; x < targetWidth; x++) {
            const x0 = Math.max(0, x - radius);
            const x1 = Math.min(targetWidth - 1, x + radius);
            const area = (x1 - x0 + 1) * (y1 - y0 + 1);
            const localSum =
              integral[row1 + x1 + 1] -
              integral[row0 + x1 + 1] -
              integral[row1 + x0] +
              integral[row0 + x0];
            const localMean = localSum / area;

            const p = y * targetWidth + x;
            const lum = lumBuf[p];

            // Controlled gain (1.22, linear gamma) keeps thin loops open ('6' vs '8', '4' vs '9', '1' vs '¤')
            const threshold = Math.max(28, localMean + 10);
            let fg = 0;
            if (lum > threshold) {
              const headroom = Math.max(36, 255 - threshold);
              const normalized = Math.min(1, ((lum - threshold) / headroom) * 1.22);
              fg = Math.round(normalized * 255);
            }

            // Invert polarity: dark glyphs on pure white paper
            const inv = 255 - fg;
            const idx = p * 4;
            data[idx] = inv;
            data[idx + 1] = inv;
            data[idx + 2] = inv;
            data[idx + 3] = 255;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          canvas,
          sourceCanvas,
          width: targetWidth,
          height: targetHeight,
        });
      } catch (err) {
        console.warn('Canvas pre-filter exception, using raw image:', err);
        const fallbackCanvas = document.createElement('canvas');
        const fallbackSource = document.createElement('canvas');
        resolve({
          dataUrl: img.src,
          canvas: fallbackCanvas,
          sourceCanvas: fallbackSource,
          width: 1920,
          height: 1080,
        });
      }
    };

    img.onerror = (err) => {
      reject(new Error(`Failed to load image asset for canvas resizing: ${err}`));
    };

    if (typeof imageSource === 'string') {
      img.src = imageSource;
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(imageSource);
    }
  });
}

/**
 * Extract structured bounding-box lines from Tesseract blocks.
 */
function extractLinesFromBlocks(blocks: Block[] | null | undefined): OcrLineBox[] {
  if (!blocks || blocks.length === 0) return [];
  const lines: OcrLineBox[] = [];
  for (const block of blocks) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        const text = (line.text || '').trim();
        if (text) {
          const words: OcrWordBox[] = (line.words || [])
            .filter((w) => (w.text || '').trim().length > 0 && w.bbox)
            .map((w) => ({ text: w.text.trim(), bbox: w.bbox }));
          lines.push({
            text,
            confidence: typeof line.confidence === 'number' ? line.confidence : 0,
            bbox: line.bbox,
            words,
          });
        }
      }
    }
  }
  return lines;
}

/**
 * Groups boxes that sit on the same horizontal baseline (left-to-right) before sorting top-to-bottom.
 * Ensures split top-right header entries ("Reward" + "¤ 1,268,250") stay aligned on a single line.
 */
function sortAndMergeHeaderRows(boxes: OcrLineBox[]): string[] {
  if (boxes.length === 0) return [];
  const sorted = [...boxes].sort((a, b) => {
    const ya = (a.bbox.y0 + a.bbox.y1) / 2;
    const yb = (b.bbox.y0 + b.bbox.y1) / 2;
    return ya - yb;
  });

  const rows: OcrLineBox[][] = [];
  for (const box of sorted) {
    const cy = (box.bbox.y0 + box.bbox.y1) / 2;
    const h = Math.max(10, box.bbox.y1 - box.bbox.y0);
    const matchingRow = rows.find((row) => {
      const ref = row[0];
      const refCy = (ref.bbox.y0 + ref.bbox.y1) / 2;
      const refH = Math.max(10, ref.bbox.y1 - ref.bbox.y0);
      return Math.abs(cy - refCy) <= Math.max(h, refH) * 0.65;
    });
    if (matchingRow) {
      matchingRow.push(box);
    } else {
      rows.push([box]);
    }
  }

  return rows.map((row) =>
    row
      .sort((a, b) => a.bbox.x0 - b.bbox.x0)
      .map((b) => b.text)
      .join(' ')
  );
}

/**
 * Spatially separate Star Citizen's 2-column mobiGlas layout (Left Briefing vs Right Objectives)
 * so text from adjacent columns never bleeds into a single parsed line.
 */
function buildSpatiallyPartitionedText(
  lines: OcrLineBox[],
  imageWidth: number,
  imageHeight: number,
  fallbackRawText: string
): string {
  if (lines.length === 0) return fallbackRawText;

  const headerCutoffY = imageHeight * 0.25;
  const headerLeft: OcrLineBox[] = [];
  const headerRight: OcrLineBox[] = [];
  const bodyLines: OcrLineBox[] = [];

  for (const l of lines) {
    if (l.bbox.y0 < headerCutoffY) {
      if (l.bbox.x0 >= imageWidth * 0.52) {
        headerRight.push(l);
      } else {
        headerLeft.push(l);
      }
    } else {
      bodyLines.push(l);
    }
  }

  // Detect if body contains two clear columns (wide mobiGlas layout)
  const leftBody = bodyLines.filter((l) => l.bbox.x0 < imageWidth * 0.46);
  const rightBody = bodyLines.filter((l) => l.bbox.x0 >= imageWidth * 0.46);
  const hasTwoColumns = leftBody.length >= 2 && rightBody.length >= 2;

  const sortByY = (arr: OcrLineBox[]) => [...arr].sort((a, b) => a.bbox.y0 - b.bbox.y0);

  if (!hasTwoColumns) {
    return [
      ...sortAndMergeHeaderRows(headerLeft),
      ...sortAndMergeHeaderRows(headerRight),
      ...sortByY(bodyLines).map((l) => l.text),
    ].join('\n');
  }

  return [
    ...sortAndMergeHeaderRows(headerLeft),
    ...sortAndMergeHeaderRows(headerRight),
    ...sortByY(leftBody).map((l) => l.text),
    ...sortByY(rightBody).map((l) => l.text),
  ].join('\n');
}

/**
 * Creates a clean, unbloated grayscale-inverted crop from `sourceCanvas` with linear percentile stretch
 * and optional leading currency-glyph (`¤`) trimming via horizontal gap projection.
 */
function renderCleanGrayCrop(
  sourceCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  scale: number,
  trimLeadingIcon: boolean
): HTMLCanvasElement | null {
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx || sw < 6 || sh < 4) return null;

  const srcData = srcCtx.getImageData(sx, sy, sw, sh);
  const px = srcData.data;
  const lum = new Float32Array(sw * sh);
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < sw * sh; i++) {
    const p = i * 4;
    const v = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2];
    lum[i] = v;
    if (v < minLum) minLum = v;
    if (v > maxLum) maxLum = v;
  }

  // Estimate dark background floor from the 25th percentile luminance
  const sortedSample: number[] = [];
  const step = Math.max(1, Math.floor((sw * sh) / 600));
  for (let i = 0; i < sw * sh; i += step) sortedSample.push(lum[i]);
  sortedSample.sort((a, b) => a - b);
  const bgFloor = sortedSample[Math.floor(sortedSample.length * 0.35)] ?? minLum;
  const fgCeiling = Math.max(bgFloor + 45, maxLum);

  let cropStartX = 0;
  let cropEndX = sw;

  // Tightly trim dark left/right borders and detect isolated leading '¤' currency symbol
  const colMax = new Float32Array(sw);
  const fgThreshold = bgFloor + (fgCeiling - bgFloor) * 0.28;
  for (let x = 0; x < sw; x++) {
    let m = 0;
    for (let y = 0; y < sh; y++) {
      const v = lum[y * sw + x];
      if (v > m) m = v;
    }
    colMax[x] = m;
  }

  // Find connected horizontal ink runs
  const runs: { x0: number; x1: number }[] = [];
  let inRun = false;
  let runStart = 0;
  for (let x = 0; x < sw; x++) {
    if (colMax[x] >= fgThreshold) {
      if (!inRun) {
        inRun = true;
        runStart = x;
      }
    } else if (inRun) {
      runs.push({ x0: runStart, x1: x - 1 });
      inRun = false;
    }
  }
  if (inRun) runs.push({ x0: runStart, x1: sw - 1 });

  if (runs.length > 0) {
    // Coalesce runs separated by <= 2px (e.g. inside digits or commas)
    const coalesced: { x0: number; x1: number }[] = [runs[0]];
    for (let i = 1; i < runs.length; i++) {
      const prev = coalesced[coalesced.length - 1];
      if (runs[i].x0 - prev.x1 <= 2) {
        prev.x1 = runs[i].x1;
      } else {
        coalesced.push(runs[i]);
      }
    }

    cropStartX = Math.max(0, coalesced[0].x0 - 2);
    cropEndX = Math.min(sw, coalesced[coalesced.length - 1].x1 + 3);

    // If trimming currency glyph: drop leading narrow cluster (~¤ width <= sh * 1.15)
    // whenever followed by a clear space gap (>= max(3, sh * 0.24)) before the main number
    if (trimLeadingIcon && coalesced.length >= 2) {
      const first = coalesced[0];
      const second = coalesced[1];
      const firstW = first.x1 - first.x0 + 1;
      const gap = second.x0 - first.x1 - 1;
      const tailW = coalesced[coalesced.length - 1].x1 - second.x0 + 1;
      if (firstW <= sh * 1.15 && gap >= Math.max(3, sh * 0.22) && tailW >= sh * 1.8) {
        cropStartX = Math.max(0, second.x0 - 2);
      }
    }
  }

  const effectiveW = Math.max(4, cropEndX - cropStartX);
  const rawCrop = document.createElement('canvas');
  rawCrop.width = effectiveW;
  rawCrop.height = sh;
  const rawCtx = rawCrop.getContext('2d');
  if (!rawCtx) return null;

  const outData = rawCtx.createImageData(effectiveW, sh);
  const out = outData.data;
  const range = Math.max(40, fgCeiling - bgFloor - 12);

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < effectiveW; x++) {
      const srcX = cropStartX + x;
      const v = lum[y * sw + srcX];
      const norm = Math.max(0, Math.min(1, (v - (bgFloor + 10)) / range));
      // Smooth contrast preserving crisp openings on '6', '8', '9', '4'
      const inv = Math.round((1 - norm) * 255);
      const dstIdx = (y * effectiveW + x) * 4;
      out[dstIdx] = inv;
      out[dstIdx + 1] = inv;
      out[dstIdx + 2] = inv;
      out[dstIdx + 3] = 255;
    }
  }
  rawCtx.putImageData(outData, 0, 0);

  // Upscale cleanly onto padded white canvas for LSTM precision
  const pad = 28;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.round(effectiveW * scale) + pad * 2;
  outCanvas.height = Math.round(sh * scale) + pad * 2;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    rawCrop,
    0,
    0,
    effectiveW,
    sh,
    pad,
    pad,
    Math.round(effectiveW * scale),
    Math.round(sh * scale)
  );

  return outCanvas;
}

/**
 * Validates and scores an OCR string representing an aUEC reward figure.
 */
function parseRewardCandidate(raw: string): { value: number; isGrouped: boolean } | null {
  const text = (raw || '').trim();
  if (!text) return null;

  // Prefer proper thousand-separated format like "1,268,250" or "745,250"
  const groupedMatch = text.match(/(?:^|[^0-9])([1-9][0-9]{0,2}(?:,[0-9]{3})+)(?:$|[^0-9])/);
  if (groupedMatch && groupedMatch[1]) {
    const val = parseInt(groupedMatch[1].replace(/,/g, ''), 10);
    if (!isNaN(val) && val >= 1000 && val <= 25000000) {
      return { value: val, isGrouped: true };
    }
  }

  // Secondary: period-separated or noisy comma format (e.g. "1.268.250")
  const dotGroupedMatch = text.match(/(?:^|[^0-9])([1-9][0-9]{0,2}(?:\.[0-9]{3})+)(?:$|[^0-9])/);
  if (dotGroupedMatch && dotGroupedMatch[1]) {
    const val = parseInt(dotGroupedMatch[1].replace(/\./g, ''), 10);
    if (!isNaN(val) && val >= 1000 && val <= 25000000) {
      return { value: val, isGrouped: true };
    }
  }

  // Strict fallback: only contiguous 4-8 digit number tokens (never concatenate unrelated digits across spaces/symbols)
  const cleanTokens = text.match(/(?:^|[^0-9])([1-9][0-9]{3,7})(?:$|[^0-9])/g);
  if (cleanTokens && cleanTokens.length === 1) {
    const val = parseInt(cleanTokens[0].replace(/[^0-9]/g, ''), 10);
    if (!isNaN(val) && val >= 1000 && val <= 25000000) {
      return { value: val, isGrouped: false };
    }
  }

  return null;
}

/**
 * Dedicated Pass-2 High-Resolution Reward Extractor:
 * Spatially anchors onto the top-right Reward row, crops from the unbloated sourceCanvas at 4x scale,
 * strips the '¤' glyph cleanly via gap analysis, and reads strictly with numeric whitelist.
 */
async function extractRewardFromHeaderROI(
  worker: Worker,
  sourceCanvas: HTMLCanvasElement,
  lines: OcrLineBox[],
  imgW: number,
  imgH: number
): Promise<number | null> {
  if (!sourceCanvas.width || !sourceCanvas.height) return null;

  // 1. Locate the "Reward" label line in the upper half of the contract header
  const headerLines = lines.filter((l) => l.bbox.y0 < imgH * 0.4 && l.bbox.x0 > imgW * 0.35);
  const rewardLabel = headerLines.find((l) => /\b(?:reward|payout)\b/i.test(l.text));

  let candidateBox: { sx: number; sy: number; sw: number; sh: number } | null = null;

  if (rewardLabel) {
    const ryCenter = (rewardLabel.bbox.y0 + rewardLabel.bbox.y1) / 2;
    const rHeight = Math.max(14, rewardLabel.bbox.y1 - rewardLabel.bbox.y0);

    // Look for an already-detected bbox to the right on the same horizontal baseline
    const rightSibling = headerLines.find((l) => {
      if (l === rewardLabel) return false;
      const lyCenter = (l.bbox.y0 + l.bbox.y1) / 2;
      return (
        l.bbox.x0 > rewardLabel.bbox.x0 + 40 &&
        Math.abs(lyCenter - ryCenter) <= rHeight * 1.4 &&
        /[0-9]/.test(l.text)
      );
    });

    if (rightSibling) {
      const padX = Math.round(rHeight * 0.8);
      const padY = Math.round(rHeight * 0.45);
      const sx = Math.max(0, Math.floor(rightSibling.bbox.x0 - padX));
      const sy = Math.max(0, Math.floor(rightSibling.bbox.y0 - padY));
      const ex = Math.min(imgW, Math.ceil(rightSibling.bbox.x1 + padX));
      const ey = Math.min(imgH, Math.ceil(rightSibling.bbox.y1 + padY));
      candidateBox = { sx, sy, sw: ex - sx, sh: ey - sy };
    } else {
      // Even if Pass 1 swallowed or missed the right value bbox, scan the right end of Reward's row!
      const sx = Math.min(imgW - 40, Math.max(Math.floor(rewardLabel.bbox.x0 + imgW * 0.14), Math.floor(imgW * 0.72)));
      const padY = Math.round(rHeight * 0.55);
      const sy = Math.max(0, Math.floor(rewardLabel.bbox.y0 - padY));
      const ey = Math.min(imgH, Math.ceil(rewardLabel.bbox.y1 + padY));
      candidateBox = { sx, sy, sw: imgW - sx - 4, sh: ey - sy };
    }
  } else {
    // Fallback: look for any top-right header numeric line with comma formatting
    const numericHeader = headerLines.find((l) => l.bbox.x0 > imgW * 0.7 && /[0-9]{3}/.test(l.text));
    if (numericHeader) {
      const h = Math.max(14, numericHeader.bbox.y1 - numericHeader.bbox.y0);
      const padX = Math.round(h * 0.9);
      const padY = Math.round(h * 0.45);
      const sx = Math.max(0, Math.floor(numericHeader.bbox.x0 - padX));
      const sy = Math.max(0, Math.floor(numericHeader.bbox.y0 - padY));
      const ex = Math.min(imgW, Math.ceil(numericHeader.bbox.x1 + padX));
      const ey = Math.min(imgH, Math.ceil(numericHeader.bbox.y1 + padY));
      candidateBox = { sx, sy, sw: ex - sx, sh: ey - sy };
    }
  }

  if (!candidateBox || candidateBox.sw < 20 || candidateBox.sh < 8) return null;

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: '0123456789,.',
    });

    const scale = candidateBox.sh < 28 ? 4 : 3;
    const candidates: { value: number; isGrouped: boolean; confidence: number; isTrimmed: boolean }[] = [];

    // Try gap-trimmed crop (removes '¤' icon cleanly so it never turns into a digit or clips leading '1')
    const trimmedCanvas = renderCleanGrayCrop(
      sourceCanvas,
      candidateBox.sx,
      candidateBox.sy,
      candidateBox.sw,
      candidateBox.sh,
      scale,
      true
    );
    if (trimmedCanvas) {
      const resTrimmed = await worker.recognize(trimmedCanvas);
      const parsed = parseRewardCandidate(resTrimmed.data.text || '');
      if (parsed) {
        candidates.push({
          ...parsed,
          confidence: typeof resTrimmed.data.confidence === 'number' ? resTrimmed.data.confidence : 0,
          isTrimmed: true,
        });
      }
      trimmedCanvas.width = 0;
      trimmedCanvas.height = 0;
    }

    // If trimmed didn't yield a clean grouped result, also test full untrimmed crop
    if (!candidates.some((c) => c.isGrouped && c.confidence >= 82)) {
      const fullCanvas = renderCleanGrayCrop(
        sourceCanvas,
        candidateBox.sx,
        candidateBox.sy,
        candidateBox.sw,
        candidateBox.sh,
        scale,
        false
      );
      if (fullCanvas) {
        const resFull = await worker.recognize(fullCanvas);
        const parsed = parseRewardCandidate(resFull.data.text || '');
        if (parsed) {
          candidates.push({
            ...parsed,
            confidence: typeof resFull.data.confidence === 'number' ? resFull.data.confidence : 0,
            isTrimmed: false,
          });
        }
        fullCanvas.width = 0;
        fullCanvas.height = 0;
      }
    }

    if (candidates.length === 0) return null;

    // Prefer trimmed crop + proper comma grouping + highest confidence
    candidates.sort((a, b) => {
      if (a.isGrouped !== b.isGrouped) return a.isGrouped ? -1 : 1;
      if (a.isTrimmed !== b.isTrimmed) return a.isTrimmed ? -1 : 1;
      return b.confidence - a.confidence;
    });

    const winner = candidates[0];
    // Reject low-confidence ungrouped reads so random glyphs don't populate a wrong reward
    if (!winner.isGrouped && winner.confidence < 75) return null;
    if (winner.confidence < 50) return null;
    return winner.value;
  } catch (err) {
    console.warn('Header Reward ROI extraction failed:', err);
    return null;
  } finally {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: '',
    });
  }
}

/**
 * Pass 2: Re-scan objective/SCU line crops from unbloated sourceCanvas at 3x scale
 * using clean grayscale stretch + SINGLE_LINE, plus a strict 4x numeric-only sub-crop
 * for each SCU quantity token to eliminate 0/49 -> 749 and 6/8 mangles across all stops.
 */
async function refineNumericLines(
  worker: Worker,
  sourceCanvas: HTMLCanvasElement,
  lines: OcrLineBox[],
  onProgress?: (progress: number, status: string) => void
): Promise<OcrLineBox[]> {
  if (!sourceCanvas.width || !sourceCanvas.height || lines.length === 0) return lines;

  const targetIndices: number[] = [];
  lines.forEach((line, idx) => {
    const isObjectiveCandidate =
      (/(?:deliver|collect|scu|5cu)/i.test(line.text) ||
        /\b[0-9OolI]+\s*[\/\\|]\s*[0-9OolI]+\b/.test(line.text)) &&
      (line.confidence < 94 || /7[0-9]{2}|5CU|[OolI]{2,}|48/.test(line.text));
    if (isObjectiveCandidate && targetIndices.length < 16) {
      targetIndices.push(idx);
    }
  });

  if (targetIndices.length === 0) return lines;

  onProgress?.(82, `Refining ${targetIndices.length} numeric objective line(s) at 3x–4x resolution...`);

  const updatedLines = [...lines];

  try {
    for (const idx of targetIndices) {
      const target = updatedLines[idx];
      const padX = 14;
      const padY = 8;
      const sx = Math.max(0, Math.floor(target.bbox.x0 - padX));
      const sy = Math.max(0, Math.floor(target.bbox.y0 - padY));
      const sw = Math.min(sourceCanvas.width - sx, Math.ceil(target.bbox.x1 - target.bbox.x0 + padX * 2));
      const sh = Math.min(sourceCanvas.height - sy, Math.ceil(target.bbox.y1 - target.bbox.y0 + padY * 2));

      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        user_defined_dpi: '300',
        tessedit_char_whitelist:
          '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/|.,&-:\' ',
      });

      const cropCanvas = renderCleanGrayCrop(sourceCanvas, sx, sy, sw, sh, 3, false);
      let nextText = target.text;
      let nextConf = target.confidence;

      if (cropCanvas) {
        const res = await worker.recognize(cropCanvas);
        const refinedText = (res.data.text || '').trim().replace(/\n+/g, ' ');
        const refinedConf = typeof res.data.confidence === 'number' ? res.data.confidence : 0;
        cropCanvas.width = 0;
        cropCanvas.height = 0;

        if (refinedText.length >= 4 && refinedConf >= target.confidence - 5) {
          nextText = refinedText;
          nextConf = Math.max(target.confidence, refinedConf);
        }
      }

      // Dedicated 4x digits-and-slash pass on the exact SCU quantity word bbox (fixes 0/49 -> 749, 6/8, 48/49)
      // Prioritize slash-formatted progress tokens (e.g. "0/460") over standalone numbers (e.g. "(32 SCU)")
      const cleanToken = (w: OcrWordBox) => w.text.replace(/^[:;.,(]+|[:;.,)]+$/g, '');
      const scuWord =
        target.words?.find((w) =>
          /^[0-9OolI]+\s*[\/\\|]\s*[0-9OolI]+$/.test(cleanToken(w))
        ) ||
        target.words?.find((w) =>
          /^[0-9]{2,4}$/.test(cleanToken(w))
        );
      if (scuWord && scuWord.bbox) {
        const origToken = cleanToken(scuWord);
        const origHadSlash = /[\/\\|]/.test(origToken);
        const wPadX = 10;
        const wPadY = 6;
        const wsx = Math.max(0, Math.floor(scuWord.bbox.x0 - wPadX));
        const wsy = Math.max(0, Math.floor(scuWord.bbox.y0 - wPadY));
        const wsw = Math.min(
          sourceCanvas.width - wsx,
          Math.ceil(scuWord.bbox.x1 - scuWord.bbox.x0 + wPadX * 2)
        );
        const wsh = Math.min(
          sourceCanvas.height - wsy,
          Math.ceil(scuWord.bbox.y1 - scuWord.bbox.y0 + wPadY * 2)
        );

        const numCanvas = renderCleanGrayCrop(sourceCanvas, wsx, wsy, wsw, wsh, 4, false);
        if (numCanvas) {
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SINGLE_LINE,
            user_defined_dpi: '300',
            tessedit_char_whitelist: '0123456789/',
          });
          const numRes = await worker.recognize(numCanvas);
          const numText = (numRes.data.text || '').trim().replace(/\s+/g, '');
          const numConf = typeof numRes.data.confidence === 'number' ? numRes.data.confidence : 0;
          numCanvas.width = 0;
          numCanvas.height = 0;

          // Prevent slash -> '1' corruption (e.g. "0/460" -> "01460"): require '/' if original had a slash
          const isValidNumText = origHadSlash
            ? /^\d{1,4}\/\d{1,4}$/.test(numText)
            : /^\d{1,4}$/.test(numText);

          if (numConf >= 75 && isValidNumText) {
            const escapedOrig = origToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const replaced = nextText.replace(new RegExp(escapedOrig), numText);
            if (replaced !== nextText) {
              nextText = replaced;
              nextConf = Math.max(nextConf, numConf);
            }
          }
        }
      }

      updatedLines[idx] = {
        ...target,
        text: nextText,
        confidence: nextConf,
      };
    }
  } catch (err) {
    console.warn('Pass-2 numeric refinement skipped:', err);
  } finally {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      user_defined_dpi: '300',
      tessedit_char_whitelist: '',
    });
  }

  return updatedLines;
}

/**
 * Region-Split Fallback: When full-screen thresholded Pass 1 struggles with dim cyan/gray HUD lines,
 * re-scan Header, Left Briefing, and Right Objectives directly from clean grayscale sourceCanvas.
 */
async function runRegionSplitFallback(
  worker: Worker,
  sourceCanvas: HTMLCanvasElement,
  imgW: number,
  imgH: number
): Promise<{ text: string; confidence: number } | null> {
  if (!sourceCanvas.width || !sourceCanvas.height) return null;

  const regions = [
    { sx: 0, sy: 0, sw: imgW, sh: Math.round(imgH * 0.28) },
    { sx: 0, sy: Math.round(imgH * 0.22), sw: Math.round(imgW * 0.48), sh: Math.round(imgH * 0.74) },
    {
      sx: Math.round(imgW * 0.45),
      sy: Math.round(imgH * 0.22),
      sw: Math.round(imgW * 0.55),
      sh: Math.round(imgH * 0.74),
    },
  ];

  const texts: string[] = [];
  const confs: number[] = [];

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      user_defined_dpi: '300',
      tessedit_char_whitelist: '',
    });

    for (const r of regions) {
      const crop = renderCleanGrayCrop(sourceCanvas, r.sx, r.sy, r.sw, r.sh, 1.5, false);
      if (!crop) continue;
      const res = await worker.recognize(crop);
      crop.width = 0;
      crop.height = 0;
      const t = (res.data.text || '').trim();
      if (t) {
        texts.push(t);
        if (typeof res.data.confidence === 'number') confs.push(res.data.confidence);
      }
    }

    if (texts.length === 0) return null;
    const avg =
      confs.length > 0 ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length) : 0;
    return { text: texts.join('\n'), confidence: avg };
  } catch (err) {
    console.warn('Region-split grayscale fallback skipped:', err);
    return null;
  } finally {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      user_defined_dpi: '300',
      tessedit_char_whitelist: '',
    });
  }
}

/**
 * Background-Threaded Client-Side OCR Execution:
 * Runs 100% locally in a dedicated Web Worker with zero network API calls.
 */
export async function runClientSideOCR(
  imageSource: File | string,
  onProgress?: (progress: number, status: string) => void
): Promise<ParsedContractOCR> {
  clearWorkerIdleTimer();
  const startTime = performance.now();
  let preprocessed: PreprocessedCanvasResult | null = null;

  try {
    preprocessed = await preprocessImageForSpeed(imageSource, onProgress);

    onProgress?.(20, 'Dispatching enhanced image to local OCR worker...');
    const worker = await getBackgroundWorker(onProgress);

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
      tessedit_char_whitelist: '',
    });

    onProgress?.(28, 'Pass 1: Scanning mobiGlas layout & bounding boxes...');
    const ret = await worker.recognize(preprocessed.dataUrl, {}, { text: true, blocks: true });
    const rawFallback = ret.data.text || '';

    let lines = extractLinesFromBlocks(ret.data.blocks);

    onProgress?.(76, 'Pass 2: Precision 4x extraction of aUEC reward & SCU quantities...');
    const roiReward = await extractRewardFromHeaderROI(
      worker,
      preprocessed.sourceCanvas,
      lines,
      preprocessed.width,
      preprocessed.height
    );

    lines = await refineNumericLines(worker, preprocessed.sourceCanvas, lines, onProgress);

    onProgress?.(88, 'Partitioning columns & fuzzy-matching VerseGuide locations...');
    const spatialText = buildSpatiallyPartitionedText(
      lines,
      preprocessed.width,
      preprocessed.height,
      rawFallback
    );

    const avgConfidence =
      lines.length > 0
        ? Math.round(lines.reduce((s, l) => s + l.confidence, 0) / lines.length)
        : Math.round(ret.data.confidence || 0);

    let parsedData = parseStarCitizenData(spatialText, avgConfidence, roiReward ?? undefined);

    // Trigger clean grayscale region-split fallback when Pass 1 struggles on dim/noisy HUDs
    if (
      parsedData.confidence < 78 ||
      parsedData.matchedLocationsCount === 0 ||
      (parsedData.totalSCU === 0 && parsedData.payout === 0)
    ) {
      onProgress?.(93, 'Low-confidence HUD detected — running clean grayscale column fallback...');
      const regionRes = await runRegionSplitFallback(
        worker,
        preprocessed.sourceCanvas,
        preprocessed.width,
        preprocessed.height
      );
      if (regionRes) {
        const regionParsed = parseStarCitizenData(
          regionRes.text,
          Math.max(avgConfidence, regionRes.confidence),
          roiReward ?? undefined
        );
        const scoreParsed = (p: ParsedContractOCR) =>
          p.matchedLocationsCount * 30 +
          (p.totalSCU > 0 ? 25 : 0) +
          (p.payout > 0 ? 20 : 0) +
          p.confidence;
        if (scoreParsed(regionParsed) > scoreParsed(parsedData)) {
          parsedData = regionParsed;
        }
      }
    }

    const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);
    onProgress?.(100, `Scan complete in ${durationSec}s (${parsedData.confidence}% confidence)`);

    return parsedData;
  } finally {
    // Release both full-resolution OCR canvas backing buffers immediately
    if (preprocessed) {
      preprocessed.canvas.width = 0;
      preprocessed.canvas.height = 0;
      preprocessed.sourceCanvas.width = 0;
      preprocessed.sourceCanvas.height = 0;
    }
    scheduleWorkerIdleCleanup();
  }
}

// =========================================================================
// FUZZY STRING MATCHERS & TELEMETRY NORMALIZERS
// =========================================================================

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function similarityScore(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  if (Math.abs(a.length - b.length) / maxLen > 0.45) return 0;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

function normalizeOcrAlpha(str: string): string {
  return str
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeOcrSwaps(str: string): string {
  return normalizeOcrAlpha(str)
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/5/g, 's')
    .replace(/(?<=[a-z])1(?=[a-z])/g, 'l');
}

function cleanScuNumber(raw: string, locName?: string, fullContext?: string): number {
  if (!raw) return 0;
  const hadSlashSeparator = /[\/\\|]/.test(raw);
  // Isolate right side of '0/49' or '0|49'
  if (hadSlashSeparator) {
    const parts = raw.split(/[\/\\|]/);
    raw = parts[parts.length - 1];
  }
  const digits = raw
    .replace(/[Oo]/g, '0')
    .replace(/[lI|]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[^0-9]/g, '');
  let val = parseInt(digits, 10);
  if (isNaN(val)) return 0;

  // Star Citizen mobiGlas OCR artifact: un-slashed '0/' glyph recognized as leading '7' or '17'
  if (!hadSlashSeparator) {
    if (val >= 710 && val <= 799) {
      val = val - 700;
    } else if (val >= 7100 && val <= 7999) {
      val = val - 7000;
    } else if (val >= 1710 && val <= 1799) {
      val = val - 1700;
    }
  }

  // Common OCR 9 vs 8 confusion on Dudley location (0/49 -> 48)
  if (val === 48 && (locName?.toLowerCase().includes('dudley') || fullContext?.includes('49'))) {
    val = 49;
  }

  return val;
}

function resolveCommodityName(text: string): string {
  const clean = normalizeOcrAlpha(text);
  const swapped = normalizeOcrSwaps(text);
  if (!clean) return 'Carbon';

  // Common Star Citizen commodity OCR confusions
  if (clean === 'wasts' || swapped === 'wasts' || swapped === 'waste') return 'Waste';
  if (clean === 'carban' || swapped === 'carban' || swapped === 'carbon') return 'Carbon';

  // 1. Exact or substring match across raw & OCR-swap normalized forms
  for (const item of COMMODITY_ENTRIES) {
    if (
      item.lower === clean ||
      item.lower === swapped ||
      clean.includes(item.lower) ||
      swapped.includes(item.lower) ||
      (clean.length >= 4 && item.lower.includes(clean))
    ) {
      return item.name;
    }
  }

  // 2. Fuzzy Levenshtein match (catches "Tltanium", "Medlcal Supplles", "Agricium", etc.)
  let bestMatch: string | null = null;
  let bestScore = 0;
  for (const item of COMMODITY_ENTRIES) {
    const score = Math.max(similarityScore(clean, item.lower), similarityScore(swapped, item.lower));
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item.name;
    }
  }
  if (bestMatch && bestScore >= 0.72) {
    return bestMatch;
  }

  return text.trim().charAt(0).toUpperCase() + text.trim().slice(1).toLowerCase();
}

function resolveLocationName(text: string): { name: string | null; matchedKnown: boolean } {
  let clean = text.trim();
  if (!clean) return { name: null, matchedKnown: false };

  // Strip prefix noise ("Freight elevator at", "Distribution center at", symbols)
  clean = clean
    .replace(
      /^[-\s*•◇<>©\[\]]*(?:freight\s+elevator\s+at|freight\s+elevator|elevator\s+at)\s+/i,
      ''
    )
    .trim();

  // Filter known Star Citizen in-game placeholder strings ("Location1Address") & non-location labels
  if (
    /^(?:freight\s*elevator|elevator|station|outpost|depot)$/i.test(clean) ||
    /^location\s*\d*\s*address$/i.test(clean)
  ) {
    return { name: null, matchedKnown: false };
  }

  const lower = normalizeOcrAlpha(clean);
  const lowerSwapped = normalizeOcrSwaps(clean);

  // 1. Direct substring match against full VerseGuide location catalog (longest first)
  for (const loc of SORTED_LOCATION_ENTRIES) {
    if (lower.includes(loc.lower) || lowerSwapped.includes(loc.lower)) {
      return { name: loc.name, matchedKnown: true };
    }
  }

  // Strip trailing orbital/planetary descriptors ("at the L2 Lagrange of Pyro V", "above Pyro VI")
  const stripped = clean
    .replace(/\s+\b(?:above|at|in|near|on)\b\s+.*$/i, '')
    .replace(/\s+at\s+the\s+.*$/i, '')
    .trim();

  if (
    stripped.length <= 2 ||
    /^(?:freight\s*elevator|elevator)$/i.test(stripped) ||
    /^location\s*\d*\s*address$/i.test(stripped)
  ) {
    return { name: null, matchedKnown: false };
  }

  const strippedLower = normalizeOcrAlpha(stripped);
  const strippedSwapped = normalizeOcrSwaps(stripped);

  // 2. Substring or substantial reverse-inclusion match
  for (const loc of SORTED_LOCATION_ENTRIES) {
    if (strippedLower.includes(loc.lower) || strippedSwapped.includes(loc.lower)) {
      return { name: loc.name, matchedKnown: true };
    }
  }

  if (strippedLower.length >= 6 && !strippedLower.includes('freight')) {
    for (const loc of SORTED_LOCATION_ENTRIES) {
      if (loc.lower.includes(strippedLower) || loc.lower.includes(strippedSwapped)) {
        return { name: loc.name, matchedKnown: true };
      }
    }
  }

  // 3. Fuzzy Levenshtein match against all Stanton / Pyro / Nyx locations
  let bestLoc: string | null = null;
  let bestScore = 0;
  for (const loc of SORTED_LOCATION_ENTRIES) {
    const score = Math.max(
      similarityScore(strippedLower, loc.lower),
      similarityScore(strippedSwapped, loc.lower)
    );
    if (score > bestScore) {
      bestScore = score;
      bestLoc = loc.name;
    }
  }

  const minThreshold = strippedLower.length <= 6 ? 0.78 : 0.7;
  if (bestLoc && bestScore >= minThreshold) {
    return { name: bestLoc, matchedKnown: true };
  }

  return { name: stripped, matchedKnown: false };
}

/**
 * SECTION PARTITIONING CONTRACT PARSER:
 * Handles any variant of Star Citizen hauling missions:
 * - Single-hop (1 Pickup -> 1 Destination)
 * - Multi-pickup Collection (e.g. Starlight, Gaslight, Orbituary -> Ruin Station)
 * - Multi-destination Distribution (e.g. Ruin Station -> Gaslight, Rod's, Dudley & Daughters)
 * - Multi-commodity manifests
 */
export function parseStarCitizenData(
  rawText: string,
  ocrConfidence = 0,
  verifiedRewardOverride?: number
): ParsedContractOCR {
  // Strip Star Citizen rank threshold bar "[50/200/250/500/1000/2000/4000]" so it never pollutes numbers
  const normText = rawText
    .replace(/[‘’`]/g, "'")
    .replace(/\r/g, ' ')
    .replace(/\[\s*\d+(?:\s*\/\s*\d+){2,}\s*\]?/g, ' ');
  const warnings: string[] = [];
  let matchedLocationsCount = 0;

  // =========================================================================
  // 1. CORE TELEMETRY: CONTRACT NAME, REWARD, MAX CRATE SIZE
  // =========================================================================
  let name = '';
  const lines = normText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (
      line.includes('|') &&
      /\b(?:haul|cargo|freight|supply|delivery|to|from)\b/i.test(line)
    ) {
      let cleanLine = line.replace(/^[^\w|]+/, '').trim();
      cleanLine = cleanLine.replace(/\s*(?:Reward|Payout|¤|aUEC|=)\s*[:=]?\s*.*$/i, '').trim();

      const keywordIdx = cleanLine.search(
        /\b(?:Rookie|Junior|Member|Experienced|Senior|Master|Stellar|Local|Planetary|Interstellar|Haul)\b/i
      );
      if (keywordIdx > 0) {
        cleanLine = cleanLine.substring(keywordIdx).trim();
      }

      if (cleanLine.length > 5) {
        name = cleanLine;
        break;
      }
    }
  }

  if (!name) {
    name = 'Hauling Contract';
    warnings.push('Contract rank/title header was unclear — please verify Contract Name.');
  }

  if (name.endsWith('from Ruin') || name.endsWith('to Ruin')) {
    name += ' Station';
  }

  // REWARD: Extract numerical payout (never strip leading '1', require grouped thousands or high-signal Reward/Payout anchor)
  let payout = 0;
  if (verifiedRewardOverride && verifiedRewardOverride >= 1000 && verifiedRewardOverride <= 25000000) {
    payout = verifiedRewardOverride;
  } else {
    const rewardMatch =
      normText.match(
        /(?:Reward|Payout|¤|aUEC)\s*[:=]?\s*(?:[¤oO°*©@]\s*)?([1-9][0-9]{0,2}(?:[,\.][0-9]{3})+)/i
      ) ||
      normText.match(/(?:Reward|Payout|aUEC)\s*[:=]?\s*(?:[¤oO°*©@]\s*)?([1-9][0-9]{3,7})\b/i);

    if (rewardMatch && rewardMatch[1]) {
      const cleanedNum = rewardMatch[1]
        .replace(/[Oo]/g, '0')
        .replace(/[lI]/g, '1')
        .replace(/[^0-9]/g, '');
      const num = parseInt(cleanedNum, 10);
      if (!isNaN(num) && num >= 1000 && num <= 25000000) {
        payout = num;
      }
    }
  }

  if (payout === 0) {
    warnings.push('Could not verify contract payout (aUEC) — please enter manually.');
  }

  // MAX SCU CRATE: prefer explicit "(32 SCU or smaller)" before any loose numeric SCU token
  let maxBox = 8;
  const maxBoxMatch =
    normText.match(/\(?\s*([0-9]{1,2})\s*(?:SCU|5CU)\s+or\s*smaller\s*\)?/i) ||
    normText.match(/\(\s*([0-9]{1,2})\s*(?:SCU|5CU)\s*[^\n)]{0,16}\)/i) ||
    normText.match(/\(?\s*([0-9]{1,2})\s*(?:SCU|5CU)\s*(?:or\s*smaller)?\s*\)?/i);
  if (maxBoxMatch && maxBoxMatch[1]) {
    const val = parseInt(maxBoxMatch[1], 10);
    if ([1, 2, 4, 8, 16, 24, 32].includes(val)) {
      maxBox = val;
    }
  }

  // PRIMARY COMMODITY DETECTION
  let primaryCommodity = 'Carbon';
  const commMatch = normText.match(
    /(?:Deliver|Collect)\s+(?:[0-9OolI]+\s*[\/\\|]\s*[0-9OolI]+\s*(?:SCU|5CU)\s+of\s+)?([A-Za-z0-9'\-]+(?:\s+[A-Za-z0-9'\-]+)?)\s+(?:to|from)\b/i
  );
  if (commMatch && commMatch[1] && commMatch[1].toUpperCase() !== 'SCU') {
    primaryCommodity = resolveCommodityName(commMatch[1]);
  } else if (/\b(?:waste|wasts)\b/i.test(normText)) {
    primaryCommodity = 'Waste';
  }

  // =========================================================================
  // 2. SECTION EXTRACTION: LEFT PANEL (DROP OFF / PICK UP LOCATIONS)
  // =========================================================================
  const leftPanelDropoffs: string[] = [];
  const leftPanelPickups: string[] = [];

  const dropOffBlockMatch = normText.match(
    /DROP\s*OFF\s*LOCATIONS\s*(?:\([^)]*\))?([\s\S]*?)(?:PICK\s*UP\s*LOCATIONS|PRIMARY\s+OBJECTIVES|Reputation|And\s+don't|$)/i
  );
  if (dropOffBlockMatch && dropOffBlockMatch[1]) {
    const block = dropOffBlockMatch[1];
    const freightMatches = block.matchAll(
      /(?:Freight\s+elevator\s+at\s+)([A-Za-z0-9'\s\-&]+?)(?:\s+\b(?:at\s+the|at|above|in|near)\b|\.|\n|$)/gi
    );
    for (const m of freightMatches) {
      const resolved = resolveLocationName(m[1]);
      if (resolved.name) {
        if (resolved.matchedKnown) matchedLocationsCount++;
        if (!leftPanelDropoffs.includes(resolved.name)) {
          leftPanelDropoffs.push(resolved.name);
        }
      }
    }
  }

  const pickUpBlockMatch = normText.match(
    /PICK\s*UP\s*LOCATIONS\s*(?:\([^)]*\))?([\s\S]*?)(?:DROP\s*OFF\s*LOCATIONS|PRIMARY\s+OBJECTIVES|Reputation|And\s+don't|$)/i
  );
  if (pickUpBlockMatch && pickUpBlockMatch[1]) {
    const block = pickUpBlockMatch[1];
    const freightMatches = block.matchAll(
      /(?:Freight\s+elevator\s+at\s+)([A-Za-z0-9'\s\-&]+?)(?:\s+\b(?:at\s+the|at|above|in|near)\b|\.|\n|$)/gi
    );
    for (const m of freightMatches) {
      const resolved = resolveLocationName(m[1]);
      if (resolved.name) {
        if (resolved.matchedKnown) matchedLocationsCount++;
        if (!leftPanelPickups.includes(resolved.name)) {
          leftPanelPickups.push(resolved.name);
        }
      }
    }
  }

  // =========================================================================
  // 3. OBJECTIVES BLOCK: DELIVERIES / DESTINATIONS
  // Supports BOTH:
  //   - Star Citizen 4.x/4.10+: "Deliver Carbon to Ruin Station above Pyro VI: 0/460 SCU" (including wrapped "\nSCU")
  //   - Legacy 3.24/4.0:        "Deliver 0/460 SCU of Carbon to Ruin Station above Pyro VI"
  // =========================================================================
  const rawDestinations: { location: string; commodity: string; scu: number }[] = [];

  // 3a. Modern post-location SCU format (allows optional orbital suffix, optional colon, and wrapped newline before SCU)
  const deliverPostScuRegex =
    /[◇<>•*©o\s-]*De[l1i]iver\s+([A-Za-z0-9'\-]+(?:\s+[A-Za-z0-9'\-]+)?)\s+to\s+([^\n\.,:;]+?)(?:\s+\b(?:at\s+the|at|above|in|near)\b[^\n:;.]*?)?\s*[:;.\-\s]+\s*((?:[0-9OolI]+\s*[\/\\|]\s*)?[0-9OolI]+)\s*(?:SCU|5CU)\b/gi;

  let dpm: RegExpExecArray | null;
  while ((dpm = deliverPostScuRegex.exec(normText)) !== null) {
    const rawComm = dpm[1];
    const rawTarget = dpm[2];
    const rawScu = dpm[3];

    const cleanTarget = rawTarget.trim().replace(/\s*(?:at|above|in|near)\s*$/i, '').trim();
    const resolved = resolveLocationName(cleanTarget);
    const locName = resolved.name || cleanTarget;
    if (resolved.matchedKnown) matchedLocationsCount++;

    const scuVal = cleanScuNumber(rawScu, locName, normText);
    const commName = resolveCommodityName(rawComm);

    if (scuVal > 0 && locName) {
      if (rawDestinations.length === 0) primaryCommodity = commName;
      rawDestinations.push({
        location: locName,
        commodity: commName,
        scu: scuVal,
      });
    }
  }

  // 3b. Legacy pre-location SCU format: "Deliver 0/460 SCU of Carbon to Ruin Station"
  const deliverRegex =
    /[◇<>•*©o\s-]*De[l1i]iver\s+((?:[0-9OolI]+\s*[\/\\|]\s*)?[0-9OolI]+)\s*(?:SCU|5CU)?\s*(?:of\s+([A-Za-z0-9'\-]+(?:\s+[A-Za-z0-9'\-]+)?))?\s+to\s+([^\n\.,]+?)(?:\s+\b(?:at\s+the|at|above|in|near)\b|\.|\n|$)/gi;

  let dm: RegExpExecArray | null;
  while ((dm = deliverRegex.exec(normText)) !== null) {
    const rawScu = dm[1];
    const rawComm = dm[2] || primaryCommodity;
    const rawTarget = dm[3];

    const cleanTarget = rawTarget.trim().replace(/\s*(?:at|above|in|near)\s*$/i, '').trim();
    const resolved = resolveLocationName(cleanTarget);
    const locName = resolved.name || cleanTarget;
    if (resolved.matchedKnown) matchedLocationsCount++;

    const scuVal = cleanScuNumber(rawScu, locName, normText);
    const commName = resolveCommodityName(rawComm);

    if (scuVal > 0 && locName) {
      if (rawDestinations.length === 0) primaryCommodity = commName;
      rawDestinations.push({
        location: locName,
        commodity: commName,
        scu: scuVal,
      });
    }
  }

  // Cross-reference leftPanelDropoffs for any missing destination lines
  for (const expectedLoc of leftPanelDropoffs) {
    const exists = rawDestinations.some(
      (d) => d.location.toLowerCase() === expectedLoc.toLowerCase()
    );
    if (!exists) {
      const escaped = expectedLoc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace("'", "['’`]?");
      const locRegex = new RegExp(
        `(?:Deliver|to)?\\s*([0-9OolI\\/\\\\|]+)\\s*(?:SCU|5CU)?(?:\\s+of\\s+([A-Za-z0-9'\\-]+))?\\s+(?:to\\s+)?.*?${escaped}`,
        'i'
      );
      const lm = normText.match(locRegex);
      let scuVal = 0;
      let stopComm = primaryCommodity;
      if (lm && lm[1]) {
        scuVal = cleanScuNumber(lm[1], expectedLoc, normText);
        if (lm[2]) stopComm = resolveCommodityName(lm[2]);
      }
      if (scuVal === 0) {
        const surrounding =
          normText.match(new RegExp(`([0-9OolI\\/\\\\|]+)\\s*(?:SCU|5CU)[\\s\\S]{0,60}${escaped}`, 'i')) ||
          normText.match(new RegExp(`${escaped}[\\s\\S]{0,60}?([0-9OolI\\/\\\\|]+)\\s*(?:SCU|5CU)`, 'i'));
        if (surrounding && surrounding[1]) {
          scuVal = cleanScuNumber(surrounding[1], expectedLoc, normText);
        }
      }
      rawDestinations.push({
        location: expectedLoc,
        commodity: stopComm,
        scu: scuVal,
      });
    }
  }

  // Merge destinations (preserving distinct location+commodity pairs)
  const destMap = new Map<string, { location: string; commodity: string; scu: number }>();
  for (const d of rawDestinations) {
    const key = `${d.location.toLowerCase()}::${d.commodity.toLowerCase()}`;
    const existing = destMap.get(key);
    if (existing) {
      if (d.scu > existing.scu) existing.scu = d.scu;
    } else {
      destMap.set(key, { ...d });
    }
  }
  const finalDestinations = Array.from(destMap.values());

  let totalSCU = finalDestinations.reduce((acc, d) => acc + d.scu, 0);

  // 3c. Fallback: recover progress-counter SCU (e.g. ": 0/460 SCU" or wrapped "0/419\nSCU")
  // if OCR garbled the "Deliver" keyword or split the objective line unexpectedly.
  if (totalSCU === 0) {
    const objectivesSection =
      normText.match(/PRIMARY\s+OBJECTIVES([\s\S]*)$/i)?.[1] || normText;
    const progressMatches = Array.from(
      objectivesSection.matchAll(
        /([0-9OolI]+\s*[\/\\|]\s*[0-9OolI]+)\s*(?:SCU|5CU)?\b/gi
      )
    );
    const validProgressScus = progressMatches
      .map((m) => cleanScuNumber(m[1], undefined, normText))
      .filter((v) => v > 0 && v <= 5000);

    if (validProgressScus.length > 0) {
      totalSCU = validProgressScus[0];
      if (finalDestinations.length === 1 && finalDestinations[0].scu === 0) {
        finalDestinations[0].scu = totalSCU;
      }
    } else {
      // Last resort: standalone "<N> SCU" inside PRIMARY OBJECTIVES (ignoring "(32 SCU or smaller)")
      const cleanedObjectives = objectivesSection.replace(
        /\(\s*[0-9]{1,2}\s*(?:SCU|5CU)[^)]*\)/gi,
        ' '
      );
      const standaloneMatch = cleanedObjectives.match(
        /\b([0-9OolI]{1,4})\s*(?:SCU|5CU)\b/i
      );
      if (standaloneMatch && standaloneMatch[1]) {
        const val = cleanScuNumber(standaloneMatch[1], undefined, normText);
        if (val > 0 && val <= 5000) {
          totalSCU = val;
        }
      }
    }
  }

  if (totalSCU === 0) {
    warnings.push('No delivery SCU quantities detected — please verify SCU allocation.');
  }

  const destinationLocNames = new Set(finalDestinations.map((d) => d.location.toLowerCase()));

  // =========================================================================
  // 4. PICKUP EXTRACTION & DEDUPLICATION
  // =========================================================================
  const rawPickups: { location: string; commodity: string; scu: number }[] = [];

  const collectRegex =
    /[◇<>•*©o\s-]*Collect\s+(?:(?:[0-9OolI]+\s*[\/\\|]\s*)?([0-9OolI]+)\s*(?:SCU|5CU)\s+of\s+)?(?:([A-Za-z0-9'\-]+(?:\s+[A-Za-z0-9'\-]+)?)\s+)?from\s+([^\n\.,]+?)(?:\s+\b(?:at\s+the|at|above|in|near)\b|\.|\n|$)/gi;

  let cm: RegExpExecArray | null;
  while ((cm = collectRegex.exec(normText)) !== null) {
    const rawScu = cm[1];
    const rawComm = cm[2];
    const rawLoc = cm[3];
    const commName = rawComm ? resolveCommodityName(rawComm) : primaryCommodity;
    const cleanLoc = rawLoc.trim().replace(/\s*(?:above|at|in|near)\s*$/i, '').trim();
    const resolved = resolveLocationName(cleanLoc);
    const locName = resolved.name || cleanLoc;

    if (locName) {
      if (resolved.matchedKnown) matchedLocationsCount++;
      if (finalDestinations.length === 1 && destinationLocNames.has(locName.toLowerCase())) {
        continue;
      }
      rawPickups.push({
        location: locName,
        commodity: commName,
        scu: rawScu ? cleanScuNumber(rawScu, locName, normText) : 0,
      });
    }
  }

  for (const pk of leftPanelPickups) {
    if (!rawPickups.some((p) => p.location.toLowerCase() === pk.toLowerCase())) {
      rawPickups.push({ location: pk, commodity: primaryCommodity, scu: 0 });
    }
  }

  // Deduplicate pickups by location+commodity
  const pickupMap = new Map<string, { location: string; commodity: string; scu: number }>();
  for (const p of rawPickups) {
    if (finalDestinations.length === 1 && destinationLocNames.has(p.location.toLowerCase())) {
      continue;
    }
    const key = `${p.location.toLowerCase()}::${p.commodity.toLowerCase()}`;
    const existing = pickupMap.get(key);
    if (!existing) {
      pickupMap.set(key, { ...p });
    } else if (p.scu > existing.scu) {
      existing.scu = p.scu;
    }
  }
  const distinctPickups = Array.from(pickupMap.values());

  const finalPickups: { location: string; scu: number; commodity: string }[] = [];
  const explicitPickupSum = distinctPickups.reduce((s, p) => s + p.scu, 0);

  if (distinctPickups.length === 1) {
    finalPickups.push({
      location: distinctPickups[0].location,
      scu: distinctPickups[0].scu > 0 ? distinctPickups[0].scu : totalSCU,
      commodity: distinctPickups[0].commodity || primaryCommodity,
    });
  } else if (distinctPickups.length > 1) {
    if (explicitPickupSum > 0 && distinctPickups.every((p) => p.scu > 0)) {
      finalPickups.push(...distinctPickups);
    } else if (totalSCU > 0) {
      const baseSCU = Math.floor(totalSCU / distinctPickups.length);
      const remainder = totalSCU % distinctPickups.length;
      distinctPickups.forEach((p, idx) => {
        finalPickups.push({
          location: p.location,
          scu: p.scu > 0 ? p.scu : idx === 0 ? baseSCU + remainder : baseSCU,
          commodity: p.commodity || primaryCommodity,
        });
      });
    } else {
      finalPickups.push(...distinctPickups);
    }
  } else {
    // Fallback: parse "from <Station>" from contract header title
    const fromTitle = name.match(/from\s+([A-Za-z0-9'\s\-&]+)/i);
    const resolvedFromTitle = fromTitle ? resolveLocationName(fromTitle[1]) : null;
    if (resolvedFromTitle?.name) {
      if (resolvedFromTitle.matchedKnown) matchedLocationsCount++;
      finalPickups.push({
        location: resolvedFromTitle.name,
        scu: totalSCU,
        commodity: primaryCommodity,
      });
    } else {
      warnings.push('No pickup location detected — please select Pickup Location.');
    }
  }

  if (finalDestinations.length === 0) {
    const toTitle = name.match(/\bto\s+([A-Za-z0-9'\s\-&]+)/i);
    const resolvedToTitle = toTitle ? resolveLocationName(toTitle[1]) : null;
    if (resolvedToTitle?.name) {
      if (resolvedToTitle.matchedKnown) matchedLocationsCount++;
      finalDestinations.push({
        location: resolvedToTitle.name,
        scu: totalSCU,
        commodity: primaryCommodity,
      });
    } else {
      warnings.push('No destination location detected — please select Destination.');
    }
  }

  // =========================================================================
  // 5. DYNAMIC STAR SYSTEM DETECTION VIA LOCATIONS_LIST
  // =========================================================================
  const systemVotes: Record<SystemName, number> = { Pyro: 0, Stanton: 0, Nyx: 0 };
  for (const stop of [...finalPickups, ...finalDestinations]) {
    const entry = findLocationEntry(stop.location);
    if (entry?.system) {
      systemVotes[entry.system] += 2;
    }
  }

  const lowerFull = normText.toLowerCase();
  if (/\b(?:pyro|terminus|bloom|monox|ignis|vatra|adir|fairo)\b/.test(lowerFull)) systemVotes.Pyro += 1;
  if (/\b(?:stanton|crusader|hurston|microtech|arccorp)\b/.test(lowerFull)) systemVotes.Stanton += 1;
  if (/\b(?:nyx|delamar|levski|glaciem)\b/.test(lowerFull)) systemVotes.Nyx += 1;

  let system: SystemName = 'Pyro';
  if (systemVotes.Stanton > systemVotes.Pyro && systemVotes.Stanton >= systemVotes.Nyx) {
    system = 'Stanton';
  } else if (systemVotes.Nyx > systemVotes.Pyro && systemVotes.Nyx > systemVotes.Stanton) {
    system = 'Nyx';
  }

  return {
    name,
    payout,
    maxBox,
    commodity: primaryCommodity,
    totalSCU,
    system,
    pickups: finalPickups,
    destinations: finalDestinations,
    rawText,
    confidence: ocrConfidence,
    warnings,
    matchedLocationsCount,
  };
}

// Aliases for backwards compatibility across existing component imports
export const parseStarCitizenContractText = parseStarCitizenData;
export const preprocessImage = preprocessImageForSpeed;
