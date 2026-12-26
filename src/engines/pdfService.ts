import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFAnnotation, PdfTextEdit, PdfTextItem } from '../types';
import { scrubPageStreamsAndXObjects } from './pdfRedactionService';

// Configure PDF.js legacy worker using local Vite-bundled module so PDF rendering works 100% offline inside Android WebView (< Chrome 140).
// In Node.js/Vitest environments, leave PDF.js's built-in relative Node worker fallback ("./pdf.worker.mjs") intact.
try {
  const isNodeRuntime = typeof process !== 'undefined' && Boolean(process.versions?.node);
  if (!isNodeRuntime) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }
} catch (e) {
  console.warn('PDF.js local worker initialization warning:', e);
}

export interface CancelableRenderTask {
  promise: Promise<void>;
  cancel: () => void;
}

export function toSafeUint8Array(input: ArrayBuffer | Uint8Array): Uint8Array {
  if (!input) return new Uint8Array(0);
  if (input instanceof Uint8Array) {
    if (input.buffer.byteLength === 0) {
      throw new Error('PDF data buffer has been detached or cleared.');
    }
    return new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
  }
  if (input.byteLength === 0) {
    throw new Error('PDF ArrayBuffer has been detached or is empty.');
  }
  return new Uint8Array(input.slice(0));
}

export async function loadPdfForViewing(data: ArrayBuffer | Uint8Array) {
  const dataCopy = toSafeUint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  return await loadingTask.promise;
}

/**
 * Extract selectable text spans from a PDF page with both PDF-space coordinates
 * and viewport coordinates for interactive in-place text editing.
 */
export async function extractPageTextItems(
  pdfJsDoc: any,
  pageNumber: number,
  scale = 1.0
): Promise<PdfTextItem[]> {
  const page = await pdfJsDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const textContent = await page.getTextContent();
  const items: PdfTextItem[] = [];

  for (let i = 0; i < textContent.items.length; i++) {
    const it = textContent.items[i] as any;
    if (!it.str || !it.str.trim()) continue;

    const tx = it.transform[4];
    const ty = it.transform[5];
    const fontSize = Math.max(8, Math.round(Math.sqrt(it.transform[0] ** 2 + it.transform[1] ** 2)));
    const [vx, vy] = viewport.convertToViewportPoint(tx, ty);

    const itemWidth = Math.max(12, (it.width || fontSize * 0.6 * it.str.length) * scale);
    const itemHeight = Math.max(fontSize * scale, (it.height || fontSize) * scale);
    const viewportY = Math.max(0, vy - itemHeight);

    items.push({
      id: `txt-${pageNumber}-${i}`,
      str: it.str,
      pdfX: tx,
      pdfY: ty,
      viewportX: vx,
      viewportY,
      width: itemWidth,
      height: itemHeight,
      fontSize,
      fontName: it.fontName,
    });
  }

  return items;
}

/**
 * Render a PDF page onto an HTMLCanvasElement with cooperative cancellation support
 * so rapid page or zoom changes never throw or leak canvas state.
 */
export function renderPdfPageToCanvas(
  pdfJsDoc: any,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.0
): CancelableRenderTask {
  let cancelled = false;
  let activeRenderTask: any = null;

  const cancel = () => {
    cancelled = true;
    try {
      activeRenderTask?.cancel?.();
    } catch {
      // ignore cancellation errors from PDF.js RenderTask
    }
  };

  const promise = (async () => {
    const page = await pdfJsDoc.getPage(pageNumber);
    if (cancelled) return;

    const viewport = page.getViewport({ scale });
    if (cancelled) return;

    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get 2D canvas context');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    activeRenderTask = page.render({ canvasContext: ctx, viewport, canvas });
    try {
      await activeRenderTask.promise;
    } catch (err: any) {
      if (cancelled || err?.name === 'RenderingCancelledException') {
        return;
      }
      throw err;
    }
  })();

  return { promise, cancel };
}

export async function extractTextFromPdf(pdfBytes: ArrayBuffer | Uint8Array): Promise<string> {
  const pdfJsDoc = await loadPdfForViewing(pdfBytes);
  try {
    const numPages = pdfJsDoc.numPages;
    let fullText = '';

    for (let i = 1; i <= numPages; i++) {
      const page = await pdfJsDoc.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str || '').join(' ');
      fullText += `--- Page ${i} ---\n${pageText}\n\n`;
    }

    return fullText.trim();
  } finally {
    try {
      await pdfJsDoc?.cleanup?.();
      await (pdfJsDoc as any)?.destroy?.();
    } catch {
      // ignore cleanup failure
    }
  }
}

export async function renderPdfPagesToImages(
  pdfBytes: ArrayBuffer | Uint8Array,
  format: 'png' | 'jpeg' = 'png'
): Promise<Blob[]> {
  const pdfJsDoc = await loadPdfForViewing(pdfBytes);
  try {
    const numPages = pdfJsDoc.numPages;
    const imageBlobs: Blob[] = [];

    for (let i = 1; i <= numPages; i++) {
      const page = await pdfJsDoc.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      try {
        const ctx = canvas.getContext('2d')!;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b || new Blob([])), `image/${format}`, 0.92);
        });
        imageBlobs.push(blob);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    return imageBlobs;
  } finally {
    try {
      await pdfJsDoc?.cleanup?.();
      await (pdfJsDoc as any)?.destroy?.();
    } catch {
      // ignore cleanup failure
    }
  }
}

export async function mergePdfFiles(pdfBuffers: ArrayBuffer[]): Promise<Uint8Array> {
  const mergedPdf = await PDFDocument.create();
  for (const buffer of pdfBuffers) {
    const donorPdf = await PDFDocument.load(toSafeUint8Array(buffer), { ignoreEncryption: true });
    const copiedPages = await mergedPdf.copyPages(donorPdf, donorPdf.getPageIndices());
    copiedPages.forEach((page) => mergedPdf.addPage(page));
  }
  return await mergedPdf.save();
}

export async function splitPdfByRange(
  pdfBuffer: ArrayBuffer | Uint8Array,
  startPage: number,
  endPage: number
): Promise<Uint8Array> {
  const srcPdf = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  const totalPages = srcPdf.getPageCount();
  const validStart = Math.max(1, startPage);
  const validEnd = Math.min(totalPages, endPage);
  if (validStart > validEnd) {
    throw new Error(`Invalid page range ${startPage}-${endPage} for ${totalPages}-page PDF.`);
  }
  const subPdf = await PDFDocument.create();
  const pageIndices: number[] = [];
  for (let i = validStart - 1; i <= validEnd - 1; i++) {
    pageIndices.push(i);
  }
  const copiedPages = await subPdf.copyPages(srcPdf, pageIndices);
  copiedPages.forEach((page) => subPdf.addPage(page));
  return await subPdf.save();
}

export async function deletePdfPage(
  pdfBuffer: ArrayBuffer | Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  if (pdfDoc.getPageCount() <= 1) {
    throw new Error('Cannot delete the only page of a PDF document.');
  }
  if (pageIndex >= 0 && pageIndex < pdfDoc.getPageCount()) {
    pdfDoc.removePage(pageIndex);
  }
  return await pdfDoc.save();
}

export async function duplicatePdfPage(
  pdfBuffer: ArrayBuffer | Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  if (pageIndex >= 0 && pageIndex < pdfDoc.getPageCount()) {
    const [copied] = await pdfDoc.copyPages(pdfDoc, [pageIndex]);
    pdfDoc.insertPage(pageIndex + 1, copied);
  }
  return await pdfDoc.save();
}

export async function insertBlankPage(
  pdfBuffer: ArrayBuffer | Uint8Array,
  atIndex?: number,
  width = 612,
  height = 792
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  const idx =
    atIndex !== undefined && atIndex >= 0
      ? Math.min(atIndex, pdfDoc.getPageCount())
      : pdfDoc.getPageCount();
  pdfDoc.insertPage(idx, [width, height]);
  return await pdfDoc.save();
}

export async function rotatePdfPage(
  pdfBuffer: ArrayBuffer | Uint8Array,
  pageIndex: number,
  deltaDegrees = 90
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  if (pageIndex >= 0 && pageIndex < pdfDoc.getPageCount()) {
    const page = pdfDoc.getPage(pageIndex);
    const currentAngle = page.getRotation().angle;
    page.setRotation(degrees((currentAngle + deltaDegrees) % 360));
  }
  return await pdfDoc.save();
}

export async function reorderPdfPages(
  pdfBuffer: ArrayBuffer | Uint8Array,
  newOrder: number[]
): Promise<Uint8Array> {
  const srcPdf = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  const newPdf = await PDFDocument.create();
  const total = srcPdf.getPageCount();
  const validOrder = newOrder.filter((idx) => idx >= 0 && idx < total);
  const copied = await newPdf.copyPages(srcPdf, validOrder);
  copied.forEach((p) => newPdf.addPage(p));
  return await newPdf.save();
}

export async function compressPdf(pdfBuffer: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  return await pdfDoc.save({ useObjectStreams: true });
}

export async function countTextOccurrencesInPdf(
  pdfData: ArrayBuffer | Uint8Array,
  query: string
): Promise<{ totalMatches: number; pages: Array<{ pageNumber: number; matches: number }> }> {
  if (!query || !query.trim()) return { totalMatches: 0, pages: [] };
  const doc = await loadPdfForViewing(pdfData);
  try {
    const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const pages: Array<{ pageNumber: number; matches: number }> = [];
    let totalMatches = 0;

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items.map((it: any) => it.str || '').join(' ');
      const found = pageText.match(regex);
      const count = found ? found.length : 0;
      if (count > 0) {
        pages.push({ pageNumber: p, matches: count });
        totalMatches += count;
      }
    }
    return { totalMatches, pages };
  } finally {
    try {
      await doc?.cleanup?.();
      await (doc as any)?.destroy?.();
    } catch {
      // ignore cleanup failure
    }
  }
}

async function resolveImageBytesFromDataUrl(dataUrl: string): Promise<Uint8Array> {
  const base64Match = dataUrl.match(/^data:[^;]+;base64,(.+)$/i);
  if (base64Match) {
    const binary = atob(base64Match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const response = await fetch(dataUrl);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Apply interactive in-place PDF text edits (with underlying content-stream
 * scrubbing), visual annotations (notes, highlights, rectangles, underlines,
 * strikethroughs, signatures, images), watermarks, and page numbers.
 */
export async function applyPdfModifications(
  pdfBuffer: ArrayBuffer | Uint8Array,
  annotations: PDFAnnotation[],
  options?: {
    watermarkText?: string;
    addPageNumbers?: boolean;
    textEdits?: PdfTextEdit[];
  }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBuffer), { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italicFont = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const timesFont = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const timesItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const courierFont = await pdfDoc.embedFont(StandardFonts.Courier);
  const courierBold = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const courierOblique = await pdfDoc.embedFont(StandardFonts.CourierOblique);

  const selectFont = (family?: string, weight?: string, style?: string) => {
    if (family === 'TimesRoman') {
      if (weight === 'bold') return timesBold;
      if (style === 'italic') return timesItalic;
      return timesFont;
    }
    if (family === 'Courier') {
      if (weight === 'bold') return courierBold;
      if (style === 'italic') return courierOblique;
      return courierFont;
    }
    if (weight === 'bold') return boldFont;
    if (style === 'italic') return italicFont;
    return helveticaFont;
  };

  if (options?.textEdits && options.textEdits.length > 0) {
    for (const edit of options.textEdits) {
      if (edit.pageIndex < 0 || edit.pageIndex >= pages.length) continue;
      const page = pages[edit.pageIndex];
      const isRedact = Boolean(edit.isRedaction);
      const isDelete = Boolean(edit.isDeleted);

      // Scrub original text from underlying page content streams & Form XObjects first
      if (edit.originalText && edit.originalText.trim().length > 0) {
        scrubPageStreamsAndXObjects(page, [edit.originalText.trim()], pdfDoc);
      }

      page.drawRectangle({
        x: Math.max(0, edit.pdfX - 2),
        y: Math.max(0, edit.pdfY - 2),
        width: Math.max(10, edit.width + 4),
        height: Math.max(10, edit.height + 4),
        color: isRedact ? rgb(0, 0, 0) : rgb(1, 1, 1),
        opacity: 1.0,
      });

      if (!isDelete && !isRedact && edit.newText && edit.newText.trim().length > 0) {
        const chosenFont = selectFont(edit.fontFamily, edit.fontWeight, edit.fontStyle);
        const fontSize = edit.fontSize || 12;
        let drawX = edit.pdfX;

        if (edit.textAlign === 'center' || edit.textAlign === 'right') {
          const textWidth = chosenFont.widthOfTextAtSize(edit.newText, fontSize);
          if (edit.textAlign === 'center') {
            drawX = edit.pdfX + Math.max(0, (edit.width - textWidth) / 2);
          } else if (edit.textAlign === 'right') {
            drawX = edit.pdfX + Math.max(0, edit.width - textWidth);
          }
        }

        page.drawText(edit.newText.replace(/[^\x20-\x7E]/g, '?'), {
          x: drawX,
          y: edit.pdfY,
          size: fontSize,
          font: chosenFont,
          color: hexToRgb(edit.fontColor || '#000000'),
          opacity: 1.0,
        });
      }
    }
  }

  if (options?.watermarkText) {
    const safeWatermark = options.watermarkText.replace(/[^\x20-\x7E]/g, '?');
    for (const page of pages) {
      const { width, height } = page.getSize();
      page.drawText(safeWatermark, {
        x: width / 5,
        y: height / 2,
        size: 46,
        font: boldFont,
        color: rgb(0.65, 0.68, 0.75),
        opacity: 0.35,
        rotate: degrees(42),
      });
    }
  }

  if (options?.addPageNumbers) {
    const total = pages.length;
    pages.forEach((page, i) => {
      const { width } = page.getSize();
      page.drawText(`Page ${i + 1} of ${total}`, {
        x: Math.max(24, width / 2 - 30),
        y: 22,
        size: 10,
        font: helveticaFont,
        color: rgb(0.3, 0.3, 0.35),
      });
    });
  }

  for (const ann of annotations) {
    if (ann.pageIndex < 0 || ann.pageIndex >= pages.length) continue;
    const page = pages[ann.pageIndex];
    const { height } = page.getSize();
    const pdfY = Math.max(24, height - ann.y);

    if (ann.type === 'text' && ann.text) {
      page.drawText(ann.text.replace(/[^\x20-\x7E]/g, '?'), {
        x: ann.x,
        y: pdfY,
        size: ann.fontSize || 14,
        font: helveticaFont,
        color: hexToRgb(ann.color || '#111827'),
        opacity: ann.opacity ?? 1,
      });
    } else if (ann.type === 'highlight') {
      const boxHeight = ann.height || 20;
      page.drawRectangle({
        x: ann.x,
        y: Math.max(0, height - ann.y - boxHeight),
        width: ann.width || 140,
        height: boxHeight,
        color: hexToRgb(ann.color || '#fef08a'),
        opacity: ann.opacity ?? 0.45,
      });
    } else if (ann.type === 'rectangle') {
      const boxHeight = ann.height || 40;
      page.drawRectangle({
        x: ann.x,
        y: Math.max(0, height - ann.y - boxHeight),
        width: ann.width || 120,
        height: boxHeight,
        borderColor: hexToRgb(ann.color || '#3b82f6'),
        borderWidth: 2,
        opacity: ann.opacity ?? 1,
      });
    } else if (ann.type === 'underline') {
      const lineY = Math.max(4, height - ann.y - (ann.height || 14));
      page.drawLine({
        start: { x: ann.x, y: lineY },
        end: { x: ann.x + (ann.width || 80), y: lineY },
        thickness: 1.5,
        color: hexToRgb(ann.color || '#2563eb'),
      });
    } else if (ann.type === 'strikethrough') {
      const lineY = Math.max(4, height - ann.y - (ann.height || 14) / 2);
      page.drawLine({
        start: { x: ann.x, y: lineY },
        end: { x: ann.x + (ann.width || 80), y: lineY },
        thickness: 1.5,
        color: hexToRgb(ann.color || '#ef4444'),
      });
    } else if (ann.type === 'signature' && ann.dataUrl) {
      const sigHeight = ann.height || 60;
      const sigWidth = ann.width || 150;
      const imageBytes = await resolveImageBytesFromDataUrl(ann.dataUrl);
      const isJpeg =
        ann.dataUrl.startsWith('data:image/jpeg') || ann.dataUrl.startsWith('data:image/jpg');
      const embedded = isJpeg ? await pdfDoc.embedJpg(imageBytes) : await pdfDoc.embedPng(imageBytes);
      page.drawImage(embedded, {
        x: ann.x,
        y: Math.max(0, height - ann.y - sigHeight),
        width: sigWidth,
        height: sigHeight,
        opacity: ann.opacity ?? 1,
      });
    } else if (ann.type === 'image' && ann.dataUrl) {
      const imgHeight = ann.height || 80;
      const imgWidth = ann.width || 120;
      const imageBytes = await resolveImageBytesFromDataUrl(ann.dataUrl);
      const isJpeg =
        ann.dataUrl.startsWith('data:image/jpeg') || ann.dataUrl.startsWith('data:image/jpg');
      const embedded = isJpeg ? await pdfDoc.embedJpg(imageBytes) : await pdfDoc.embedPng(imageBytes);
      page.drawImage(embedded, {
        x: ann.x,
        y: Math.max(0, height - ann.y - imgHeight),
        width: imgWidth,
        height: imgHeight,
        opacity: ann.opacity ?? 1,
      });
    }
  }

  return await pdfDoc.save();
}

export async function applyPdfAnnotations(
  pdfBuffer: ArrayBuffer | Uint8Array,
  annotations: PDFAnnotation[],
  options?: { watermarkText?: string; addPageNumbers?: boolean; textEdits?: PdfTextEdit[] }
): Promise<Uint8Array> {
  return applyPdfModifications(pdfBuffer, annotations, options);
}

/**
 * Convert multiple camera-scanned images (JPEG/PNG) into a single A4 multi-page PDF.
 */
export async function imagesToPdf(
  images: Array<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' }>
): Promise<Uint8Array> {
  if (!images || images.length === 0) {
    throw new Error('At least one scanned image is required to create a PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  for (const img of images) {
    const embedded =
      img.mimeType === 'image/png' ? await pdfDoc.embedPng(img.bytes) : await pdfDoc.embedJpg(img.bytes);
    const isLandscape = embedded.width > embedded.height;
    const pageWidth = isLandscape ? 841.89 : 595.28;
    const pageHeight = isLandscape ? 595.28 : 841.89;
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const margin = 24;
    const scale = Math.min((pageWidth - margin * 2) / embedded.width, (pageHeight - margin * 2) / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    page.drawImage(embedded, {
      x: (pageWidth - drawW) / 2,
      y: (pageHeight - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  return await pdfDoc.save();
}

export function parsePageSpec(spec: string, totalPages: number): number[] {
  const cleaned = spec.trim();
  if (!cleaned) {
    throw new Error('Enter at least one page number or range (e.g. 1,3,5-7).');
  }
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const part of cleaned.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > end || end > totalPages) {
        throw new Error(`Invalid range "${token}". Document has ${totalPages} page(s).`);
      }
      for (let p = start; p <= end; p += 1) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number.parseInt(token, 10);
      if (p < 1 || p > totalPages) {
        throw new Error(`Page ${p} is out of range (1–${totalPages}).`);
      }
      if (!seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    } else {
      throw new Error(`Invalid page token "${token}". Use format like 1,3,5-7.`);
    }
  }
  if (indices.length === 0) {
    throw new Error('No valid pages specified.');
  }
  return indices;
}

export async function extractPdfPages(
  pdfBytes: ArrayBuffer | Uint8Array,
  pageSpec: string
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(toSafeUint8Array(pdfBytes), { ignoreEncryption: true });
  const indices = parsePageSpec(pageSpec, srcDoc.getPageCount());
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, indices);
  copied.forEach((p) => outDoc.addPage(p));
  return await outDoc.save();
}

export async function addWatermarkToPdf(
  pdfBytes: ArrayBuffer | Uint8Array,
  text: string,
  options?: { opacity?: number; fontSize?: number; angleDeg?: number; colorHex?: string }
): Promise<Uint8Array> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error('Watermark text cannot be empty.');
  }
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBytes), { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const opacity = Math.min(1, Math.max(0.05, options?.opacity ?? 0.22));
  const angleDeg = options?.angleDeg ?? 35;
  const color = hexToRgb(options?.colorHex ?? '#64748B');

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();
    const fontSize = options?.fontSize ?? Math.max(20, Math.min(54, Math.round(width / 11)));
    const textWidth = font.widthOfTextAtSize(cleanText, fontSize);
    page.drawText(cleanText, {
      x: Math.max(16, (width - textWidth * Math.cos((angleDeg * Math.PI) / 180)) / 2),
      y: height / 2 - fontSize / 2,
      size: fontSize,
      font,
      color,
      opacity,
      rotate: degrees(angleDeg),
    });
  }
  return await pdfDoc.save();
}

export async function addPageNumbersToPdf(
  pdfBytes: ArrayBuffer | Uint8Array,
  options?: {
    position?: 'bottom-center' | 'bottom-right' | 'top-right';
    format?: 'Page X of Y' | 'X / Y' | 'X';
    fontSize?: number;
    colorHex?: string;
  }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(toSafeUint8Array(pdfBytes), { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const total = pages.length;
  const position = options?.position ?? 'bottom-center';
  const format = options?.format ?? 'Page X of Y';
  const fontSize = options?.fontSize ?? 10;
  const color = hexToRgb(options?.colorHex ?? '#334155');

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = idx + 1;
    const label =
      format === 'X' ? `${num}` : format === 'X / Y' ? `${num} / ${total}` : `Page ${num} of ${total}`;
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    let x = (width - textWidth) / 2;
    let y = 18;
    if (position === 'bottom-right') {
      x = width - textWidth - 24;
      y = 18;
    } else if (position === 'top-right') {
      x = width - textWidth - 24;
      y = height - 24;
    }
    page.drawText(label, { x, y, size: fontSize, font, color });
  });
  return await pdfDoc.save();
}

export async function verifyPdfIntegrity(
  pdfBytes: ArrayBuffer | Uint8Array
): Promise<{ valid: boolean; pageCount: number; sizeBytes: number; error?: string }> {
  try {
    const data = toSafeUint8Array(pdfBytes);
    const doc = await PDFDocument.load(data, { ignoreEncryption: true });
    const pageCount = doc.getPageCount();
    return { valid: pageCount > 0, pageCount, sizeBytes: data.byteLength };
  } catch (err: any) {
    return { valid: false, pageCount: 0, sizeBytes: 0, error: err?.message || 'Invalid PDF' };
  }
}

function hexToRgb(hex: string) {
  const sanitized = hex.replace('#', '');
  if (sanitized.length !== 6) return rgb(0, 0, 0);
  const r = parseInt(sanitized.substring(0, 2), 16) / 255;
  const g = parseInt(sanitized.substring(2, 4), 16) / 255;
  const b = parseInt(sanitized.substring(4, 6), 16) / 255;
  return rgb(r, g, b);
}
