import { InvalidMedia, maxSourceBytes, readCrop } from "./intake.js";
import { normalize } from "./processor.js";

try {
  const crop = readCrop(JSON.parse(process.argv[2] ?? "null"));
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > maxSourceBytes)
      throw new InvalidMedia("Source exceeds the worker limit");
    chunks.push(bytes);
  }
  const { master, thumbnail, details } = await normalize(
    Buffer.concat(chunks),
    crop,
  );
  process.stdout.write(
    JSON.stringify({
      master: master.toString("base64"),
      thumbnail: thumbnail.toString("base64"),
      details,
    }),
  );
} catch (error) {
  process.exitCode = error instanceof InvalidMedia ? 2 : 1;
}
