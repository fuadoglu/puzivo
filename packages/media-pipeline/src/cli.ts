import { writeFileSync } from "node:fs";
import { InvalidMedia, mediaKey } from "./intake.js";
import { MediaQueue } from "./queue.js";
import { processNext } from "./worker.js";

const usage =
  "Usage: media <enqueue|list|process-next|preview|prepare> <private-directory> [arguments]";
const [command, directory, ...args] = process.argv.slice(2);
function write(path: string, contents: Buffer | string) {
  writeFileSync(path, contents, { flag: "wx", mode: 0o600, flush: true });
}

try {
  if (
    !directory ||
    !command ||
    (
      {
        enqueue: 1,
        list: 0,
        "process-next": 0,
        preview: 3,
        prepare: 3,
      } as Record<string, number>
    )[command] !== args.length
  )
    throw new InvalidMedia(usage);

  const queue = new MediaQueue(directory);
  try {
    switch (command) {
      case "enqueue": {
        const batch = queue.enqueueBatch(args[0] ?? "", Date.now(), (entry) =>
          console.error(JSON.stringify(entry)),
        );
        console.log(JSON.stringify(batch));
        if (batch.some(({ state }) => state === "rejected"))
          process.exitCode = 2;
        break;
      }
      case "list":
        console.log(JSON.stringify(queue.list()));
        break;
      case "process-next": {
        const job = processNext(queue);
        console.log(JSON.stringify(job));
        if (job && job.state !== "ready") process.exitCode = 2;
        break;
      }
      case "preview":
      case "prepare": {
        const { assetId, revision } = mediaKey(args[0], Number(args[1]));
        const output = queue.ready(assetId, revision);
        const contents =
          command === "preview"
            ? output.thumbnail
            : JSON.stringify({
                ...output,
                master: output.master.toString("base64"),
                thumbnail: output.thumbnail.toString("base64"),
              });
        write(args[2] ?? "", contents);
        break;
      }
    }
  } finally {
    queue.close();
  }
} catch (error) {
  console.error(
    error instanceof InvalidMedia ? error.message : "Media operation failed",
  );
  process.exitCode = 1;
}
