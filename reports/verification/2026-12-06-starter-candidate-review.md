# Starter pack candidate review

Twenty-two portraits from Acadia, Mount Rainier, Yellowstone and Zion are ready for owner review. The proposed pack includes these and the existing Tipsoo Lake starter. Each caption in the preview matches the candidate ID in the manifest. [Candidate manifest](../../assets/starter/candidates.json) · [Existing starter provenance](../../assets/starter/PROVENANCE.md).

![Contact sheet of 22 selected portrait crops, labelled by candidate ID](2026-12-06-starter-candidates.jpg)

On 2026-12-06, each selected image had an individual NPGallery record granting full public-domain rights. The manifest records its credited creator, exact official JPEG URL and SHA-256. The selection excludes sources with partial, unknown or restricted rights. The National Park Service asks users of its material to acknowledge the source. [NPS ownership and credit guidance](https://www.nps.gov/aboutus/disclaimer.htm).

The pinned Sharp 0.35.6 curated worker processed 24 source JPEGs twice using independent Node 24.22.2 processes on macOS 27.2.1. Both outputs matched byte for byte and each produced six ordered profiles. The visual review set aside a dark pond and a second winter waterfall to focus the selection. A third pass with the 22 explicit crop records reproduced every selected master hash. The final WebP masters are 1080 × 1620 and carry no EXIF, IPTC or XMP. They total 5,961,084 bytes. With the current Tipsoo JPEG, the image bytes total 6,288,545, before the app bundle and cache overhead. All seven media-pipeline tests and 15 foundation reference tests passed. The history audit passed 33 evidence revisions.

To reproduce an entry, build with `pnpm --filter @puzivo/media-pipeline build`, download its recorded JPEG and compare its SHA-256. Run `node packages/media-pipeline/dist/decode.js '<crop JSON from the manifest>' < source.jpg`. The JSON output includes a base64 WebP and the measured master hash. Compare that hash and byte count with the manifest before using the image.

The initial shortlist skipped four sources without individual photo credits, two without a variant of supported dimensions, and three above the decoder's input byte limit. The current worker's limits stayed in effect. The owner decision, app integration, native storage pressure and full AT-OFF-002 acceptance remain open.
