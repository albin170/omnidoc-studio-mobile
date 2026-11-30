import { compressAndResizeImage, convertImageFormat, convertImageToPdf } from './imageService';

export interface ImageDimensions {
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
}

export interface CustomResizeOptions {
  width?: number;
  height?: number;
  maintainAspectRatio?: boolean;
  quality?: number;
  format?: 'jpeg' | 'png' | 'webp';
}

export { compressAndResizeImage, convertImageFormat, convertImageToPdf };

export function computeAspectDimensions(
  naturalWidth: number,
  naturalHeight: number,
  targetWidth?: number,
  targetHeight?: number,
  maintainAspectRatio = true
): { width: number; height: number } {
  const nw = Math.max(1, Math.round(naturalWidth));
  const nh = Math.max(1, Math.round(naturalHeight));
  const clampDim = (n: number) => Math.max(16, Math.min(4096, Math.round(n)));

  if (!targetWidth && !targetHeight) {
    return { width: nw, height: nh };
  }

  if (!maintainAspectRatio) {
    return {
      width: clampDim(targetWidth ?? nw),
      height: clampDim(targetHeight ?? nh),
    };
  }

  const ratio = nw / nh;
  if (targetWidth && !targetHeight) {
    const w = clampDim(targetWidth);
    return { width: w, height: clampDim(w / ratio) };
  }
  if (targetHeight && !targetWidth) {
    const h = clampDim(targetHeight);
    return { width: clampDim(h * ratio), height: h };
  }

  const scale = Math.min((targetWidth ?? nw) / nw, (targetHeight ?? nh) / nh);
  return {
    width: clampDim(nw * scale),
    height: clampDim(nh * scale),
  };
}

export function computeCompressionRatioPct(originalBytes: number, processedBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  return Math.round(((originalBytes - processedBytes) / originalBytes) * 100);
}

async function loadDecodedImage(file: File | Blob): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image file.'));
      img.src = url;
    });
    return {
      img,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function getImageDimensions(file: File | Blob): Promise<ImageDimensions> {
  const { img, cleanup } = await loadDecodedImage(file);
  try {
    const nw = Math.max(1, img.naturalWidth || img.width);
    const nh = Math.max(1, img.naturalHeight || img.height);
    return { width: nw, height: nh, naturalWidth: nw, naturalHeight: nh };
  } finally {
    cleanup();
  }
}

export async function resizeImageCustom(
  file: File | Blob,
  options: CustomResizeOptions
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  originalSize: number;
  processedSize: number;
  savingsPct: number;
}> {
  const { img, cleanup } = await loadDecodedImage(file);
  try {
    const dims = computeAspectDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      options.width,
      options.height,
      options.maintainAspectRatio ?? true
    );
    const format = options.format ?? 'jpeg';
    const quality = Math.max(0.2, Math.min(0.98, options.quality ?? 0.85));

    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable for resize.');
      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dims.width, dims.height);
      }
      ctx.drawImage(img, 0, 0, dims.width, dims.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode resized image.'))),
          `image/${format}`,
          quality
        );
      });
      return {
        blob,
        width: dims.width,
        height: dims.height,
        originalSize: file.size,
        processedSize: blob.size,
        savingsPct: computeCompressionRatioPct(file.size, blob.size),
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    cleanup();
  }
}

export async function rotateImageBlob(
  file: File | Blob,
  angleDegrees: 90 | 180 | 270 = 90,
  format: 'jpeg' | 'png' | 'webp' = 'png',
  quality = 0.92
): Promise<{ blob: Blob; width: number; height: number }> {
  const { img, cleanup } = await loadDecodedImage(file);
  try {
    const nw = Math.max(1, img.naturalWidth || img.width);
    const nh = Math.max(1, img.naturalHeight || img.height);
    const swap = angleDegrees === 90 || angleDegrees === 270;
    const outW = swap ? nh : nw;
    const outH = swap ? nw : nh;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable for rotation.');
      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
      }
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((angleDegrees * Math.PI) / 180);
      ctx.drawImage(img, -nw / 2, -nh / 2, nw, nh);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode rotated image.'))),
          `image/${format}`,
          quality
        );
      });
      return { blob, width: outW, height: outH };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    cleanup();
  }
}

export async function enhanceDocumentScanImage(
  file: File | Blob,
  options: { contrastBoost?: number; threshold?: boolean; quality?: number } = {}
): Promise<{ blob: Blob; width: number; height: number; originalSize: number; processedSize: number }> {
  const { img, cleanup } = await loadDecodedImage(file);
  try {
    const outW = Math.max(1, img.naturalWidth || img.width);
    const outH = Math.max(1, img.naturalHeight || img.height);
    const contrast = Math.max(1.0, Math.min(2.2, options.contrastBoost ?? 1.35));
    const applyThreshold = Boolean(options.threshold);
    const quality = Math.max(0.4, Math.min(0.95, options.quality ?? 0.88));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable for scan enhancement.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);
      const imageData = ctx.getImageData(0, 0, outW, outH);
      const d = imageData.data;

      for (let i = 0; i < d.length; i += 4) {
        // Luminance grayscale + contrast stretch
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let enhanced = (lum - 128) * contrast + 132;
        if (applyThreshold) {
          enhanced = enhanced >= 145 ? 255 : Math.max(0, enhanced * 0.55);
        }
        const v = Math.max(0, Math.min(255, Math.round(enhanced)));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      ctx.putImageData(imageData, 0, 0);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode enhanced document scan.'))),
          'image/jpeg',
          quality
        );
      });
      return {
        blob,
        width: outW,
        height: outH,
        originalSize: file.size,
        processedSize: blob.size,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    cleanup();
  }
}
