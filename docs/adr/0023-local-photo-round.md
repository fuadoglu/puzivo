# ADR 0023 Keep selected photo rounds on the device

Accepted for implementation 2026-12-06.

The starter keeps its own durable state. Selecting a local photo opens a separate, session-only round with the existing deterministic swap engine. There is no network client, account or ranked state in this path. Choosing a photo is voluntary and starts after the player taps the entry from Relax. Cropping and difficulty use the shared portrait geometry. Leaving returns to the saved starter.

The browser checks JPEG or PNG dimensions in the file header before decoding, applies orientation, renders the crop, and exposes only an in-memory blob URL to the puzzle. Native opens the system image picker, requests one image with no metadata, requests no cloud download on iOS, and only accepts a picker copy in the app cache. The crop is a separate normalized JPEG. The app attempts to remove its temporary image copies on replacement or exit. An abrupt stop can leave these files in OS-managed cache. The app never deletes the user's photo library original. The native system picker may expose the user's cloud library. A locally available image is required for offline selection.

Keep this local path separate from P11 upload, moderation, invitations and storage. The owner-controlled UGC and advertising gates stay in force.
