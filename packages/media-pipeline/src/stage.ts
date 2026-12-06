import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InvalidMedia, sha256 } from "./intake.js";
import type { MediaQueue } from "./queue.js";

function options(eligibility: string) {
  const countries = eligibility === "worldwide" ? [] : eligibility.split(",");
  if (
    countries.length > 249 ||
    countries.some((country) => !/^[A-Z]{2}$/.test(country))
  )
    throw new InvalidMedia(
      "Use worldwide or a comma-separated list of country codes",
    );
  const bucket = process.env.PUZIVO_CURATED_BUCKET;
  const endpoint = process.env.PUZIVO_CURATED_S3_ENDPOINT ?? "";
  if (
    !bucket ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
    !/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(
      endpoint,
    )
  )
    throw new InvalidMedia(
      "Configure the private curated R2 bucket and S3 endpoint",
    );
  return { countries, bucket, endpoint };
}

export function stage(
  queue: MediaQueue,
  assetId: string,
  revision: number,
  eligibility: string,
) {
  const { countries, bucket, endpoint } = options(eligibility);
  const ready = queue.ready(assetId, revision);
  const directory = mkdtempSync(join(tmpdir(), "puzivo-curated-"));
  const masterHash = sha256(ready.master);
  const thumbnailHash = sha256(ready.thumbnail);
  const aws = (action: string, key: string, args: string[]) =>
    spawnSync(
      "aws",
      [
        "s3api",
        action,
        "--region",
        "auto",
        "--endpoint-url",
        endpoint,
        "--bucket",
        bucket,
        "--key",
        key,
        "--no-cli-pager",
        "--no-cli-auto-prompt",
        ...args,
      ],
      {
        stdio: "ignore",
        timeout: 60000,
        env: {
          ...process.env,
          AWS_REQUEST_CHECKSUM_CALCULATION: "when_required",
          AWS_RESPONSE_CHECKSUM_VALIDATION: "when_required",
        },
      },
    );
  try {
    for (const [index, [bytes, hash]] of (
      [
        [ready.master, masterHash],
        [ready.thumbnail, thumbnailHash],
      ] as const
    ).entries()) {
      const source = join(directory, `source-${index}`);
      const received = join(directory, `received-${index}`);
      const key = `catalog/${assetId}/${revision}/${hash}.webp`;
      writeFileSync(source, bytes, { flag: "wx", mode: 0o600 });
      // A previously stored key is safe to reuse only after reading its exact bytes.
      const put = aws("put-object", key, [
        "--body",
        source,
        "--content-type",
        "image/webp",
        "--if-none-match",
        "*",
      ]);
      if (put.error)
        throw new InvalidMedia("The curated S3 client could not run");
      const get = aws("get-object", key, [received]);
      if (
        get.status !== 0 ||
        statSync(received).size !== bytes.length ||
        sha256(readFileSync(received)) !== hash
      )
        throw new InvalidMedia("Curated object upload could not be verified");
    }

    const { rights } = ready.candidate;
    const variables = {
      asset: assetId,
      version: String(revision),
      master: masterHash,
      thumbnail: thumbnailHash,
      source: ready.sourceSha256,
      url: rights.sourceUrl,
      license: rights.license,
      credit: rights.credit,
      reviewer: rights.reviewedBy,
      reviewed: rights.reviewedAt,
      expires: rights.expiresAt ?? "",
      countries: `{${countries.join(",")}}`,
    };
    const result = spawnSync(
      "psql",
      [
        "-Xq",
        "-w",
        "-v",
        "ON_ERROR_STOP=1",
        ...Object.entries(variables).flatMap(([name, value]) => [
          "-v",
          `${name}=${value}`,
        ]),
      ],
      {
        input: `SELECT puzivo.stage_catalog_revision(:'asset'::uuid, :'version'::integer,
        :'master', :'thumbnail', :'source', :'url', :'license', :'credit', :'reviewer',
        :'reviewed'::timestamptz, nullif(:'expires', '')::timestamptz, :'countries'::text[]);
      `,
        stdio: ["pipe", "ignore", "ignore"],
        env: { ...process.env, PGCONNECT_TIMEOUT: "5" },
        timeout: 15000,
      },
    );
    if (result.status !== 0)
      throw new InvalidMedia(
        "Catalog receipt could not be registered. Verified objects can be reused on retry",
      );
    return { assetId, revision, masterSha256: masterHash };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
