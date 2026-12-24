import { PALETTE } from "@/lib/palette";

const MAX_BANNER_WIDTH = 720;
const MAX_BANNER_HEIGHT = 450;
const MAX_DATA_URL_LENGTH = 300_000;
const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the selected image file."));
    img.src = src;
  });
}

function renderScaledCanvas(
  img: HTMLImageElement,
  scale: number,
  fillBackdrop: boolean
): HTMLCanvasElement {
  const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Image processing is unavailable in this browser.");
  }
  if (fillBackdrop) {
    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Resizes and compresses a host-selected event banner image client-side so it
 * stays fast across Neon Postgres, mobile uploads, and Vercel limits.
 */
export async function compressEventBannerFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, WebP, or GIF).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error("Please upload a raster banner image (PNG, JPG, or WebP).");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Banner image is too large (max 20 MB before compression).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error("Invalid image dimensions.");
    }

    const baseScale = Math.min(
      1,
      MAX_BANNER_WIDTH / naturalW,
      MAX_BANNER_HEIGHT / naturalH
    );

    for (const dimFactor of [1, 0.72, 0.5]) {
      const scale = baseScale * dimFactor;

      const webpCanvas = renderScaledCanvas(img, scale, false);
      for (const quality of [0.86, 0.72, 0.58]) {
        const webpUrl = webpCanvas.toDataURL("image/webp", quality);
        if (
          webpUrl.startsWith("data:image/webp;base64,") &&
          webpUrl.length <= MAX_DATA_URL_LENGTH
        ) {
          return webpUrl;
        }
      }

      const jpegCanvas = renderScaledCanvas(img, scale, true);
      for (const quality of [0.86, 0.72, 0.56]) {
        const jpegUrl = jpegCanvas.toDataURL("image/jpeg", quality);
        if (
          jpegUrl.startsWith("data:image/jpeg;base64,") &&
          jpegUrl.length <= MAX_DATA_URL_LENGTH
        ) {
          return jpegUrl;
        }
      }
    }

    throw new Error("Could not compress banner below upload limit. Try a simpler image.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

