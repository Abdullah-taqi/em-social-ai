# Security and Privacy

| Risk | Protection | Tested |
|---|---|---|
| One customer sees another's data | Server checks, row security, organization-bound links | Database layers: yes, mock sign-in |
| Stolen Instagram tokens | AES-256-GCM, key outside the database, private schema, never sent to browsers, removed from logs | Access block: yes. Encryption: Phase 2 |
| Forged connection callback | One-time state tied to the session, exact redirect address, code exchanged on the server | Logic only |
| Publishing without permission | Database approval rule, pause at four levels, single attempt | Yes |
| Runaway AI cost | Reservation, limits, spending caps, off-switch | Yes |
| Hidden instructions in websites, files or images | Treated as data; AI output validated; AI cannot act directly | Phase 4 |
| Harmful uploads | Check true type, size and dimensions, re-encode, private storage, isolated processing | Phase 3 |
| Website import reaching internal systems | Block private addresses and redirects to them; size and time limits | Phase 3 |
| Misused admin access | Two-step sign-in, separate area, audit log, logged support sessions | Phase 1 |
| Forged webhooks | Signature check, one-time processing | Phase 2 |

## Keys and recovery

Secrets live in the host's settings. Separate development and production projects, Meta apps and keys. Token key has a version number so it can be changed. Daily database backups and a restore test before beta. R2 has no copy of deleted files by default, so decide a recovery period in Phase 3.

## Customer data

Export as a ZIP. Deletion disconnects Instagram, stops jobs, removes media and data, and keeps only what tax law requires. Meta's deletion callback uses the same path and returns a confirmation code. AI providers receive only what a task needs.

## AI labels and Indian law

India's IT Rules changed on 20 February 2026. They cover realistic AI-made or AI-altered images, audio and video. Text and good-faith routine editing are excluded. Tools that let people create such media are told to label it, add provenance data where feasible, and prevent removal of the label ([Freshfields](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/india-targets-deepfakes-and-ai-generated-content-key-changes-under-meitys-2026-102mjwn), [Verifiable](https://verifiable.pro/articles/india-synthetic-media-labeling-rules/)). Meta is also reported to have required labels on photorealistic AI images since 2 December 2026 ([Heymark](https://heymark.ai/en/guides/meta-ai-label-photorealistic-images/)).

Working rule:

| Content | Instagram AI label |
|---|---|
| Real photo, cropped or colour-corrected | No |
| Real photo in a template | No |
| Realistic AI background or scene | Yes, automatic |
| AI voice that sounds human | Yes, automatic |

This is a product rule, not legal advice. **Before launch, an Indian technology lawyer should confirm** whether we count as an intermediary, whether a label on the image itself is needed, and our duties under the data protection law, along with the privacy policy, terms and invoices.
