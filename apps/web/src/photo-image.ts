import {
  canDecodePhoto,
  maxPhotoBytes,
  type PhotoDimensions,
} from "@puzivo/first-play/local-photo";

const jpegFrameMarkers = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function jpegDimensions(bytes: DataView): PhotoDimensions | null {
  let offset = 2;
  while (offset + 3 < bytes.byteLength && bytes.getUint8(offset++) === 0xff) {
    while (offset < bytes.byteLength && bytes.getUint8(offset) === 0xff)
      offset++;
    if (offset + 2 >= bytes.byteLength) return null;
    const marker = bytes.getUint8(offset++);
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = bytes.getUint16(offset);
    if (length < 2 || offset + length > bytes.byteLength) return null;
    if (jpegFrameMarkers.has(marker)) {
      if (length < 8) return null;
      return {
        width: bytes.getUint16(offset + 5),
        height: bytes.getUint16(offset + 3),
      };
    }
    offset += length;
  }
  return null;
}

function imageHeader(bytes: DataView) {
  if (
    bytes.byteLength >= 33 &&
    bytes.getUint32(0) === 0x89504e47 &&
    bytes.getUint32(4) === 0x0d0a1a0a &&
    bytes.getUint32(8) === 13 &&
    bytes.getUint32(12) === 0x49484452
  ) {
    return {
      type: "image/png",
      dimensions: { width: bytes.getUint32(16), height: bytes.getUint32(20) },
    };
  }
  if (bytes.byteLength >= 2 && bytes.getUint16(0) === 0xffd8)
    return { type: "image/jpeg", dimensions: jpegDimensions(bytes) };
  return null;
}

export async function openPhoto(file: File) {
  if (!file.size || file.size > maxPhotoBytes)
    throw new Error("Choose a JPEG or PNG photo no larger than 10 MB.");
  const data = await file.arrayBuffer();
  const header = imageHeader(new DataView(data));
  if (!header?.dimensions || !canDecodePhoto(header.dimensions))
    throw new Error("Choose a valid JPEG or PNG photo up to 24 megapixels.");
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(new Blob([data], { type: header.type }), {
      imageOrientation: "from-image",
    });
  } catch {
    throw new Error("This photo could not be opened.");
  }
  if (!canDecodePhoto(image)) {
    image.close();
    throw new Error("The photo is too large to open.");
  }
  return image;
}

export function drawPhotoCrop(
  canvas: HTMLCanvasElement,
  image: ImageBitmap,
  crop: Readonly<{ x: number; y: number; width: number; height: number }>,
  maxHeight: number,
) {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const divisor = gcd(crop.width, crop.height);
  const heightRatio = crop.height / divisor;
  const scale = Math.min(
    divisor,
    Math.max(1, Math.floor(maxHeight / heightRatio)),
  );
  canvas.width = (crop.width / divisor) * scale;
  canvas.height = heightRatio * scale;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Image processing is unavailable.");
  context.fillStyle = "#101113";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}
