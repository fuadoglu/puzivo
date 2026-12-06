import {
  constants,
  openSync,
  readSync,
  fstatSync,
  closeSync,
  realpathSync,
} from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { createHash } from "node:crypto";

export const maxSourceBytes = 10 * 1024 * 1024;
export const assetIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const canonicalUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class InvalidMedia extends Error {}

export type Crop = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;
export type Rights = Readonly<{
  license: string;
  sourceUrl: string;
  credit: string;
  reviewedBy: string;
  reviewedAt: string;
  expiresAt: string | null;
}>;
export type Candidate = Readonly<{
  assetId: string;
  revision: number;
  title: string;
  rights: Rights;
  crop: Crop | null;
}>;

function object(value: unknown, allowed: readonly string[]) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new InvalidMedia("Unexpected media fields");
  }
  return value as Record<string, unknown>;
}

function label(value: unknown, length: number): string {
  if (
    typeof value !== "string" ||
    !value.length ||
    value.length > length ||
    value.trim() !== value ||
    Array.from(value).some((char) => {
      const code = char.codePointAt(0) ?? 0;
      return (
        code < 32 ||
        (code >= 127 && code <= 159) ||
        (code >= 8234 && code <= 8238) ||
        (code >= 8294 && code <= 8297)
      );
    })
  )
    throw new InvalidMedia("Invalid media label or rights field");
  return value;
}

function time(value: unknown): string {
  if (
    typeof value !== "string" ||
    !canonicalUtc.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    throw new InvalidMedia("Use valid UTC rights timestamps with milliseconds");
  return value;
}

export function verifyRights(rights: Rights, now: number) {
  const reviewedAt = Date.parse(rights.reviewedAt);
  const expiresAt =
    rights.expiresAt === null ? Infinity : Date.parse(rights.expiresAt);
  if (!(reviewedAt <= now && expiresAt > now))
    throw new InvalidMedia("Current license review is required");
}

function rightsOf(value: unknown, now: number): Rights {
  const input = object(value, [
    "license",
    "sourceUrl",
    "credit",
    "reviewedBy",
    "reviewedAt",
    "expiresAt",
  ]);
  const sourceUrl = label(input.sourceUrl, 2048);
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new InvalidMedia("Invalid provenance URL");
  }
  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.hash ||
    /\s/u.test(sourceUrl)
  )
    throw new InvalidMedia("Provenance must use an HTTPS URL");
  const rights = {
    license: label(input.license, 120),
    sourceUrl,
    credit: label(input.credit, 240),
    reviewedBy: label(input.reviewedBy, 120),
    reviewedAt: time(input.reviewedAt),
    expiresAt: input.expiresAt === null ? null : time(input.expiresAt),
  };
  verifyRights(rights, now);
  return rights;
}

function integer(value: unknown, minimum: number, maximum: number) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < minimum ||
    value > maximum
  )
    throw new InvalidMedia("Invalid crop or revision coordinates");
  return value;
}

export function readCrop(value: unknown): Crop | null {
  if (value === null || value === undefined) return null;
  const crop = object(value, ["left", "top", "width", "height"]);
  const left = integer(crop.left, 0, 24000000);
  const top = integer(crop.top, 0, 24000000);
  const width = integer(crop.width, 540, 24000000);
  const height = integer(crop.height, 810, 24000000);
  if (width * 3 !== height * 2)
    throw new InvalidMedia("Crop must be exactly 2:3");
  return { left, top, width, height };
}

export function mediaKey(assetId: unknown, revision: unknown) {
  if (typeof assetId !== "string" || !assetIdPattern.test(assetId))
    throw new InvalidMedia("Invalid asset ID");
  return { assetId, revision: integer(revision, 1, 2147483647) };
}

export function readCandidate(value: unknown, now: number) {
  const input = object(value, [
    "assetId",
    "revision",
    "title",
    "file",
    "rights",
    "crop",
  ]);
  const candidate: Candidate = {
    ...mediaKey(input.assetId, input.revision),
    title: label(input.title, 160),
    rights: rightsOf(input.rights, now),
    crop: readCrop(input.crop),
  };
  return { candidate, file: label(input.file, 512) };
}

export function sha256(data: Uint8Array | string) {
  return createHash("sha256").update(data).digest("hex");
}

export function readBoundedFile(path: string, limit: number) {
  const fd = openSync(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size < 1 || stat.size > limit)
      throw new InvalidMedia("File size or type is outside the intake limit");
    const bytes = Buffer.allocUnsafe(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    if (
      offset !== bytes.length ||
      readSync(fd, Buffer.alloc(1), 0, 1, null) ||
      fstatSync(fd).mtimeMs !== stat.mtimeMs ||
      fstatSync(fd).ctimeMs !== stat.ctimeMs
    )
      throw new InvalidMedia("File changed during read");
    return bytes;
  } finally {
    closeSync(fd);
  }
}

export function sourcePath(manifest: string, file: string) {
  if (
    isAbsolute(file) ||
    file.split(sep).some((part) => part === ".." || part === "")
  )
    throw new InvalidMedia(
      "Use a relative image path inside the batch directory",
    );
  const root = realpathSync(dirname(manifest));
  const path = resolve(root, file);
  const parent = realpathSync(dirname(path));
  const fromRoot = relative(root, parent);
  if (
    isAbsolute(fromRoot) ||
    fromRoot === ".." ||
    fromRoot.startsWith(`..${sep}`)
  )
    throw new InvalidMedia("Image path leaves the batch directory");
  return join(parent, basename(path));
}
