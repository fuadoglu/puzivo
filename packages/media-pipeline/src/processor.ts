import sharp from "sharp";
import { InvalidMedia, type Crop, maxSourceBytes, sha256 } from "./intake.js";
import {
  masterHeight,
  masterWidth,
  profiles,
  profileVersion,
} from "./profiles.js";

const maxPixels = 24_000_000;
const thumbnailWidth = 270;
const thumbnailHeight = 405;
const targetBytes = 350 * 1024;
const maxMasterBytes = 768 * 1024;
const qualities = [84, 74, 64, 54] as const;
const pngMagic = Buffer.from("89504e470d0a1a0a", "hex");

function imageFormat(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "jpeg";
  if (bytes.subarray(0, 8).equals(pngMagic)) {
    for (let offset = 8; offset + 12 <= bytes.length; ) {
      const size = bytes.readUInt32BE(offset);
      const kind = bytes.toString("ascii", offset + 4, offset + 8);
      if (kind === "acTL")
        throw new InvalidMedia("Animated PNG is unavailable");
      if (kind === "IDAT" || offset + 12 + size > bytes.length) break;
      offset += 12 + size;
    }
    return "png";
  }
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  throw new InvalidMedia("Use a still JPEG, PNG or WebP image");
}

export async function normalize(input: Buffer, crop: Crop | null) {
  if (!input.length || input.length > maxSourceBytes)
    throw new InvalidMedia("Input size is outside the limit");
  const expected = imageFormat(input);
  sharp.cache(false);
  sharp.concurrency(1);
  const source = sharp(input, {
    failOn: "warning",
    limitInputPixels: maxPixels,
    limitInputChannels: 4,
  });
  let oriented: Awaited<ReturnType<typeof decode>>;
  async function decode() {
    const metadata = await source.metadata();
    if (
      metadata.format !== expected ||
      (metadata.pages ?? 1) !== 1 ||
      metadata.delay ||
      metadata.gainMap
    )
      throw new InvalidMedia("Use a still image without auxiliary frames");
    return source
      .autoOrient()
      .flatten({ background: "#101113" })
      .toColourspace("srgb")
      .raw()
      .timeout({ seconds: 12 })
      .toBuffer({ resolveWithObject: true });
  }
  try {
    oriented = await decode();
  } catch (error) {
    if (error instanceof InvalidMedia) throw error;
    if (error instanceof Error && /timeout/i.test(error.message)) throw error;
    throw new InvalidMedia(
      "The decoder rejected a malformed or oversized image",
    );
  }

  const { width, height, channels } = oriented.info;
  const sides = Math.floor(Math.min(width / 2, height / 3));
  const rect = crop ?? {
    left: Math.floor((width - 2 * sides) / 2),
    top: Math.floor((height - 3 * sides) / 2),
    width: 2 * sides,
    height: 3 * sides,
  };
  if (
    rect.width < 540 ||
    rect.height < 810 ||
    rect.left + rect.width > width ||
    rect.top + rect.height > height
  )
    throw new InvalidMedia("The oriented crop has insufficient source area");

  const portrait = await sharp(oriented.data, {
    raw: { width, height, channels },
  })
    .extract(rect)
    .resize(masterWidth, masterHeight)
    .raw()
    .timeout({ seconds: 12 })
    .toBuffer({ resolveWithObject: true });
  const raw = {
    width: masterWidth,
    height: masterHeight,
    channels: portrait.info.channels,
  };
  let master: Buffer | undefined;
  for (const quality of qualities) {
    master = await sharp(portrait.data, { raw })
      .webp({ quality, effort: 4 })
      .toBuffer();
    if (master.length <= targetBytes) break;
  }
  if (!master || master.length > maxMasterBytes)
    throw new InvalidMedia("The normalized image exceeds the output budget");
  const thumbnail = await sharp(master)
    .resize(thumbnailWidth, thumbnailHeight)
    .webp({ quality: 76, effort: 4 })
    .toBuffer();
  const gray = await sharp(master).greyscale().raw().toBuffer();
  const hash = sha256(master);
  const details = {
    revision: profileVersion,
    crop: rect,
    master: {
      sha256: hash,
      width: masterWidth,
      height: masterHeight,
      bytes: master.length,
      mime: "image/webp",
    },
    thumbnail: {
      sha256: sha256(thumbnail),
      width: thumbnailWidth,
      height: thumbnailHeight,
      bytes: thumbnail.length,
      mime: "image/webp",
    },
    profiles: profiles(hash, gray),
  };
  return { master, thumbnail, details };
}
