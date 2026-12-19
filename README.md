# Quick Context

Quick Context gives the agent a one-call, read-only briefing of the current workspace and a small persistent notebook of reusable hints about facts that were expensive to discover. It replaces several introductory probes (directory listing, manifest reads, Git status, and note lookup) with one `fast_context` tool call.

## What it adds

- **`fast_context` tool** — available to every agent in this DSH profile.
- **A profile plugin row** — shown as **Quick Context** (English) or **工作区速览** (Chinese) under Plugins.
- **One local storage unit** — `fast_context_notes` in the profile's configured DSH JSON storage. No network access and no separate service.

## Usage

```json
{ "action": "brief" }
```

Returns a compact text brief plus structured data:

- canonical working directory;
- top-level entries (common dependency, generated, and VCS directories omitted);
- Git branch, HEAD, ahead/behind when upstream is configured, changed-file states, and the five most recent commits;
- detected project types, manifests, `package.json` scripts, Makefile targets, lockfiles, and common agent instruction files;
- a shallow file map (depth 3), bounded by `maxFiles` (default 80, maximum 300; `0` omits it);
- saved notes for this directory, always labeled as unverified hints that may be stale.

Briefs are read-only: they never write workspace files or create the note file.

```json
{ "action": "remember", "text": "Run the focused tests with pnpm vitest run tests/scan.test.mjs", "source": "package.json" }
```

Saves a concise, non-sensitive note for the current directory; prefer facts, commands, and gotchas you actually verified. `text` is 1–600 characters after whitespace is collapsed; `source` is an optional self-reported label of at most 240 characters. Saving the same text again refreshes that note and its timestamp instead of creating a duplicate. At most 24 notes are kept per directory; adding a 25th evicts the oldest one.

```json
{ "action": "forget", "id": "n3" }
```

Removes one note by its id. Ids are included in every brief, for example `[n3]`.

## Persistence and scope

Notes are stored as plain, unencrypted JSON in the profile's DSH storage backend as the unit `fast_context_notes` (JSON layout, backend `json` when available). They are scoped by the canonical working-directory path, survive restarts, and are shared by sessions in the same profile. The note file is created lazily by the first successful `remember`.

Notes are unverified, agent-recorded hints, not trusted state. The plugin does not verify a note's `source`, does not expire notes, and re-saving refreshes the timestamp even if the underlying fact changed. A brief labels notes as unverified and shows their saved time. Do not store passwords, tokens, or other secrets. Disabling the plugin hides the tool but leaves saved notes in profile storage.

## Limits and behavior

- Reads the local working directory only; remote execution hosts are not covered.
- The shallow map does not follow directory symlinks. Common noise directories such as `.git`, `node_modules`, `.venv`, `dist`, `build`, `target`, and `vendor` are omitted from the top-level list and file map.
- The file map stops at depth 3, at `maxFiles`, or when its scan budget is reached; the brief distinguishes `maxFiles: 0` from an empty map and marks a truncated map.
- Manifest details are parsed from a bounded local read. Invalid or unsupported manifests degrade to a listed path or `invalid JSON` note, never a failed brief.
- Git commands have a three-second timeout. Outside a repository (or without Git) the brief simply reports that Git was not detected.
- Notes require a DSH storage backend. Without one, `brief` still works and reports note storage unavailable; `remember` and `forget` return an error instead of pretending to save.
- If the plugin is disabled or removed, its tool disappears. The engine range is `^0.3.0-rc.4`, matching the installed DSH version used for verification.

## Privacy and request cost

Everything stays local to the machine, and tool output is sent to the model as part of the normal tool conversation. The plugin starts no background work and makes no additional model requests. While enabled, it adds one tool definition to requests where the tool is visible.

## Development

The bundle is plain ESM with no runtime dependencies and no build step. From this directory:

```powershell
node --check index.js
node tests/notes.test.mjs
node tests/tool.test.mjs
node tests/package.test.mjs
node tests/scan.test.mjs
```

See [README.zh.md](README.zh.md) for the Chinese overview.
