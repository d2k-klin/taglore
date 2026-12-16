# Taglore

[![CI](https://github.com/d2k-klin/taglore/actions/workflows/ci.yml/badge.svg)](https://github.com/d2k-klin/taglore/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/d2k-klin/taglore?sort=semver)](https://github.com/d2k-klin/taglore/releases/latest)
[![Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Taglore-2ea44f?logo=github)](https://github.com/marketplace/actions/taglore)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Release notes, changelog and security evidence, straight from your git tags.**

Publish to GitHub or GitLab, show changes in your app and verify the evidence attached to each release.

**[Live changelog](https://d2k-klin.github.io/taglore/) · [Upgrade to v2](docs/v2.md) · [GitLab CI](examples/gitlab-ci.yml) · [Verify a release](#verify-a-release)**

Push `v1.9.0`. Taglore compares it with the right earlier version, has GitHub Copilot describe the change for users, checks every statement against the real commits, and publishes the notes where they are needed: the GitHub Release, your Docker image, an artifact or S3. Your app shows them in a What's New dialog and a changelog page. No database, no SaaS, no AI calls at runtime.

See [Taglore on ScanComb](https://scancomb.com/open-source/taglore) for how release notes, SBOMs and vulnerability changes fit together as release evidence.

```yaml
# .github/workflows/release-notes.yml
on:
  push:
    tags: ["v*"]

permissions:
  contents: write

jobs:
  notes:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0 # Taglore needs tags and history
      - uses: d2k-klin/taglore@v2
        with:
          copilot-token: ${{ secrets.COPILOT_TOKEN }} # see "GitHub Copilot setup"
```

New here? **[Try Taglore in 10 minutes](docs/getting-started.md)**: local preview, GitHub Releases, then the dialog in your app.

<p align="center">
  <img src="docs/images/whats-new.png" alt="A What's New dialog in a sample app: title, summary, highlights, improvements and fixes written from the release's commits" width="720">
</p>

## Why Taglore

- **It compares the right versions.** A minor release is compared with the previous minor, so every patch in between is covered. Patches keep the last announcement, so nobody gets a popup for a bug fix.
- **Notes ship with the image they describe.** `latest.json` goes into your Docker build. A rollback rolls back the announcement too, and nothing has to be kept in sync.
- **The AI output is untrusted input.** A narrow schema, sanitizing, plain-text rendering, and evidence: every statement must point at real commits in the release, or it is reported or removed.
- **Works with any stack.** Plain JSON and Markdown files that Node, Python, Go, Java, .NET, PHP or nginx can serve, plus a dependency-free web component and a React component.
- **Fits the pipeline you have.** Release Please, monorepos, immutable releases, locked-down organizations (a single-file CLI with checksums and build provenance).
- **Security evidence per release** (optional): vulnerabilities fixed and introduced since the last release, from Syft and Grype, a CycloneDX SBOM and VDR, an evidence index with a hash per file, and the support information the EU Cyber Resilience Act asks you to give users.

## What you get

- **GitHub Release** with Markdown notes (by default)
- **A folder** in your Docker build context: `latest.json`, `release.json`, `history.json`, `RELEASE_NOTES.md`
- **Your app's What's New dialog**, in any stack: a [web component](examples/apps/any-frontend), a [React component](packages/whats-new), or a few lines in your backend
- **A changelog page** from `history.json`, with ready-made components
- **A Security section, SBOM, VDR and evidence index** per release (`security-scan: true`), plus end-of-support and security contact for users
- **A workflow artifact** for a later job, and **S3** for apps or CDNs that fetch notes at runtime

## Contents

- [GitLab and v2 migration](docs/v2.md) · [Release policy](#release-readiness) · [Verification](#verify-a-release) · [Static portal](#static-changelog-and-evidence-downloads)
- [Provider setup](#other-ai-providers) · [Translations](#multilingual-release-notes)
- [How versions are compared](#how-versions-are-compared)
- [GitHub Copilot setup](#github-copilot-setup)
- [Recipes](#recipes): [Docker](#docker-any-language) · [What's New dialog](#whats-new-dialog-in-the-frontend) · [Review before publishing](#review-before-publishing-evidence-and-preview) · [Facts](#facts-the-ai-cant-see-in-the-code) · [Style rules](#style-rules-checked-in-code) · [Big releases](#big-releases) · [Unreleased](#unreleased-changes) · [Immutable releases](#immutable-releases-or-no-github-releases-at-all) · [Changelog page](#changelog-page) · [CRA user information](#cra-user-information-and-release-evidence) · [Security](#security-notes-and-sbom-per-release) · [Release Please](#with-release-please) · [Monorepos](#monorepos)
- [Inputs](#inputs) · [CLI](#cli) · [Files and format](#files-and-format)
- [Security](#security) · [What's tested](#whats-tested) · [Use it with an AI coding agent](#use-it-with-an-ai-coding-agent) · [Contributing](#contributing)

## How versions are compared

Taglore follows SemVer and treats user-facing releases differently from maintenance releases.

| Tag | Compared with (`compare: auto`) | Notes written by | GitHub Release | In-app announcement |
|---|---|---|---|---|
| `v2.0.0` major | last minor, `v1.9.0` | AI | yes | **new** |
| `v1.9.0` minor | previous minor, `v1.8.0` (covers all 1.8.x patches) | AI | yes | **new** |
| `v1.9.1` patch | previous tag, `v1.9.0` | AI (`patch-notes`) | yes | keeps `v1.9.0`'s (`patch-notes: announce` for its own) |
| `v2.0.0-rc.1` | previous tag | commit messages | prerelease | none |
| first release | root commit | AI | yes | new |

Other modes: `previous-tag`, `previous-minor`, `previous-major`, or `explicit` with your own `from`/`to` (any tags, SHAs or branches). `ai-for` and `announce-on` change which release types get AI notes and announcements.

**Patch releases** get AI notes by default, so the GitHub Release and the changelog page read as well as for a minor. `patch-notes` chooses:

| `patch-notes` | Notes | `latest.json` in the image |
|---|---|---|
| `ai` (default) | AI | the last major/minor announcement, so nobody gets a popup for a bug fix |
| `announce` | AI | this patch, with `announce: true`, like a minor |
| `commits` | commit messages | the last major/minor announcement |

Every release gets a `taglore.json` asset. On a patch that doesn't announce, Taglore downloads the announcement from the last minor's release and writes it as `latest.json`, so the image you build for `v1.9.1` still contains the `v1.9.0` What's New. If there is none (Taglore was adopted on a patch, or no token to fetch it), a patch's `latest.json` holds its own notes with `announce: false`: a "What's new" menu item has content, and nobody gets a popup. `patch-notes` adds to `ai-for` and `announce-on`; a type you list there is never removed.

### Onboarding: notes for your earlier releases

A project that adopts Taglore at `v3.4.0` has a changelog page with one entry, and its next patch has no earlier announcement to reuse. `backfill` fixes both on the first run:

```yaml
- uses: d2k-klin/taglore@v2
  with:
    backfill: 20        # also write notes for up to 20 earlier tags
```

- Earlier tags are processed oldest first, with the usual compare rules, so `v3.3.2` is compared with `v3.3.1` and finds `v3.3.0`'s announcement.
- Each one gets its GitHub Release (created if missing) with a `taglore.json`. None of them takes the "Latest" badge, and none of them pops up in your app: `latest.json` is only written for the release that triggered the run.
- A release that already has text keeps it. Taglore's notes go on top (`release-body: prepend`, the backfill default), so hand-written or GitHub-generated notes stay. Set `release-body` to change that.
- Tags that already have Taglore notes are skipped, so leaving `backfill` on costs one API call per tag. Re-run the job to continue after a failure.
- `history.json` includes them right away; raise `history-limit` above 20 to keep more. With `publish-github-release: false` they only go into `history.json`.
- Each written tag is one AI request. Security scans, files and S3 uploads run for the triggering release only.

To backfill before your next release, run the workflow once by hand on your latest tag (`workflow_dispatch`, "Use workflow from: Tags").

## GitHub Copilot setup

Taglore installs the Copilot CLI if it isn't on the runner and calls it **with no tools allowed**, in an empty temp folder. Taglore collects the commits and diff itself; Copilot only reads the prompt and returns JSON.

| Repository | What to do |
|---|---|
| **Personal account** | Create a fine-grained PAT with the **Copilot Requests** permission, save it as a secret (e.g. `COPILOT_TOKEN`) and pass `copilot-token: ${{ secrets.COPILOT_TOKEN }}`. |
| **Organization** | Add `copilot-requests: write` to `permissions:` and skip `copilot-token`. Works when the org policy "Allow use of Copilot CLI billed to the organization" is on. |

Prefer another model source? `ai-provider: github-models` uses the GitHub Models API with the workflow token (`permissions: models: read`). `ai-provider: none` writes notes from Conventional Commits only.

If the AI call fails, Taglore falls back to commit-based notes and keeps your release going (`on-ai-failure: fail` to stop instead).

### Other AI providers

Choose a model available to your account or local runner. The same schema, citation checks and retry rules apply to all providers. Set **on-ai-failure** to **fail** if commit-based fallback is unsuitable.

| ai-provider | Action secret input | CLI environment | API |
|---|---|---|---|
| openai | openai-api-key | OPENAI_API_KEY | [Responses](https://developers.openai.com/api/docs/quickstart) |
| anthropic | anthropic-api-key | ANTHROPIC_API_KEY | [Messages](https://platform.claude.com/docs/en/api/messages/create) |
| ollama | None | None | [Chat](https://docs.ollama.com/api/chat) on 127.0.0.1 port 11434 |

~~~yaml
- uses: d2k-klin/taglore@v2
  with:
    ai-provider: openai
    model: ${{ vars.RELEASE_MODEL }}
    openai-api-key: ${{ secrets.OPENAI_API_KEY }}
~~~

Hosted providers receive the selected commits, diffs and facts. For a local model, install it on the runner first, then use **taglore generate --provider ollama --model YOUR_MODEL --to v1.10.0 --dry-run**. Set **max-diff-kb** to fit your model.

### Multilingual release notes

Set **language** for the main notes. Add **locales** to translate the title, summary and items for up to ten additional locales. For example, set **locales** to **de,fr-CA** or repeat the CLI option.

~~~bash
taglore generate --to v1.11.0 --locale de --locale fr-CA --out public/notes
~~~

Serve **latest.de.json** in the German dialog. **release.de.json** and **RELEASE_NOTES.de.md** describe the exact version. All variants are indexed. Primary history, Markdown headings, scanner output and commit subjects retain their original language. Review translations before release.

Each locale adds one model request, plus one if a patch reuses a previous announcement. Only the text fields go to the translator. Commit references, versions and support dates are copied. Translation failures stop publication to avoid serving the wrong language. The option requires an AI provider and applies only to the triggering release during backfill.

## Recipes

### Docker, any language

```yaml
      - uses: actions/checkout@v6
        with: { fetch-depth: 0 }
      - id: notes
        uses: d2k-klin/taglore@v2
        with:
          copilot-token: ${{ secrets.COPILOT_TOKEN }}
          output-dir: release-notes          # inside the build context
      - run: docker build -t ghcr.io/${{ github.repository }}:${{ github.ref_name }} .
```

```dockerfile
# In your Dockerfile: put the files where your app serves static files or reads config
COPY release-notes/ /app/release-notes/
```

The container then serves `GET /release-notes/latest.json` (or your code reads it from disk). Ready-made setups for **nginx, Node.js, Python, Go, Java/Spring, .NET and Next.js** are in [examples/apps](examples/apps).

### What's New dialog in the frontend

Add `web-components: true` and Taglore writes `taglore-whats-new.js` next to the JSON: both web components in one file with no dependencies, served by your own app. No CDN, no npm.

```yaml
      - uses: d2k-klin/taglore@v2
        with:
          output-dir: release-notes
          web-components: true
```

Any frontend (plain HTML, server templates, Vue, Angular, Svelte):

```html
<script type="module" src="/release-notes/taglore-whats-new.js"></script>
<taglore-whats-new src="/release-notes/latest.json" storage-key="myapp:whats-new"></taglore-whats-new>
```

Prefer a CDN? The same file is on jsDelivr, straight from this repository: `https://cdn.jsdelivr.net/gh/d2k-klin/taglore@1/dist/whats-new.js`.

React / Next.js (install from the release, no npm registry needed: `npm install https://github.com/d2k-klin/taglore/releases/latest/download/taglore-whats-new.tgz`):

```tsx
"use client";
import { WhatsNew } from "@taglore/whats-new";
import "@taglore/whats-new/styles.css";

export default function AppWhatsNew() {
  return <WhatsNew url="/release-notes/latest.json" storageKey="myapp:whats-new" />;
}
```

Both show each announcement once per browser; new visitors start up to date (`show-on-first-visit` / `showOnFirstVisit` to change that). The popup is always optional: with `no-auto-open` / `autoOpen={false}` the dialog never opens by itself, and the app shows a badge from `unseen` and calls `show()` from a menu item. For mobile, desktop or other clients: show the announcement when `announce` is `true` and `version` is newer than the one the user last saw.

### Review before publishing: evidence and preview

Every statement in the notes carries the commits it is based on. Taglore checks those against the real commit range: a hash the model invented, or one from outside this release, doesn't count. Statements left without any real commit are reported (`evidence: warn`, the default) or removed (`evidence: strict`). Commit-based notes are always fully backed.

The workflow run summary shows the review table, and `preview-file` writes a self-contained page with what users will see next to the commits behind each statement:

```yaml
jobs:
  preview:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with: { fetch-depth: 0 }
      - uses: d2k-klin/taglore@v2
        with:
          copilot-token: ${{ secrets.COPILOT_TOKEN }}
          evidence: strict
          publish-github-release: false
          output-dir: release-notes
          preview-file: review/preview.html
      - uses: actions/upload-artifact@v4
        with:
          name: release-review
          path: |
            release-notes
            review

  publish:
    needs: preview
    environment: release            # add required reviewers to this Environment
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with: { fetch-depth: 0 }
      - uses: actions/download-artifact@v5
        with: { name: release-review }
      - uses: d2k-klin/taglore@v2
        with:
          notes-from: release-notes/release.json   # publish exactly what was reviewed
```

The reviewer approves or rejects in GitHub; re-running the `preview` job regenerates. To change the wording by hand, edit `release.json` and pass it with `notes-from`. Full workflow: [examples/workflows/review.yml](examples/workflows/review.yml).

Evidence shows that a statement points at real changes in this release. It does not prove the wording is accurate, which is what the human review is for. The preview lists commit subjects, so keep it out of `output-dir`.

### Facts the AI can't see in the code

Commits don't say which features are switched on in production, or that a change only reached some customers. Give the AI those facts per release, and they only apply to that release:

```yaml
- uses: d2k-klin/taglore@v2
  with:
    facts-file: docs/release-facts/{version}.md      # missing file = no facts for that release
    # or a command that prints them; it gets TAGLORE_VERSION, TAGLORE_FROM, TAGLORE_TO, TAGLORE_RELEASE_TYPE
    facts-command: ./scripts/flags-for-release.sh
    instructions: "Mention the {version} migration guide when a statement is breaking."
```

`{version}`, `{from}`, `{to}` and `{releaseType}` work in `facts-file` and `instructions`. A failing `facts-command` stops the run (missing facts would mean wrong notes). Backfill fills them in per tag, so 40 earlier releases each get their own facts. Every statement still needs supporting commits.

### Style rules, checked in code

Prompt wording alone doesn't guarantee style. Taglore checks the answer itself:

- **Length and shape.** An answer that breaks the format (a 101-character title, a missing field) gets one retry that tells the model exactly what was wrong. If length is the only problem, Taglore shortens the text at a word boundary instead and saves the request.
- **Commit hashes** in user-facing text are always flagged; they belong in the evidence, not the copy.
- **`forbidden-terms`**: words (whole word, case-insensitive) or `/regex/` that must never appear, such as environment names or codenames. A hit triggers the same corrective retry.

- **`writing-standard: asd-ste100`** writes the notes in [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/) (Issue 9): short sentences, active voice, one topic per sentence, approved words. For products in aerospace, defence and other regulated industries, or for readers who don't speak English as a first language. The countable rules are checked in code: at most 25 words in a sentence (20 for breaking-change instructions), six sentences in a paragraph, no semicolons. Word choice follows the STE dictionary as far as the model knows it; Taglore can't check it, because the dictionary can't be redistributed. English only.

```yaml
    writing-standard: asd-ste100
    forbidden-terms: staging, dev, /prod-(eu|us)-\d/
    style-check: strict    # still broken after the retry: fail and publish nothing (default: warn)
```

### Big releases

When a release is larger than `max-diff-kb`, Taglore fills the budget file by file, user-facing code first. Tests, CI, docs, tooling and config go last, so a cut lands on them. `focus-paths` puts your own globs first (`focus-paths: src/app/**, src/api/**`). The log, the preview page and the `context-truncated` output say exactly what the AI saw: how many commits and file diffs in full, which were cut short and which were left out.

### Unreleased changes

For an "Upcoming" entry on a dev or staging environment, write notes for everything since the last release tag, without a tag:

```yaml
- uses: d2k-klin/taglore@v2
  with:
    unreleased: true              # to: HEAD, from: the newest release tag in this branch
    unreleased-label: Upcoming    # default: Unreleased
    output-dir: public/release-notes
    history-file: ...             # optional; history.json gets the entry on top
```

The notes carry `"version": "Upcoming"` and `"releaseType": "unreleased"`. No GitHub Release is created, nothing is announced, and the entry never goes into the stored history.

### Immutable releases, or no GitHub Releases at all

Taglore creates a release as a draft, attaches its files, and only then publishes it, the order [immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) require. A release that's already published and immutable (for example one Release Please published) still gets its notes, because titles and notes stay editable, but files can't be added to it any more. A draft someone else created stays a draft.

To keep the history somewhere that never depends on release files, store it in a branch:

```yaml
permissions:
  contents: write
steps:
  - uses: d2k-klin/taglore@v2
    with:
      history-branch: taglore-data      # created on first use, no shared history with your code
```

Each run reads `history.json` from that branch and writes it back with `latest.json`, in one commit. Backfill skips the tags it already holds, and patches find their announcement in it, all without reading a single release asset. It also works with `publish-github-release: false`, and apps can read the files straight from the branch. In a monorepo each tag prefix gets its own folder (`history-branch-dir`). The CLI does the same with `--history-file`: keep the file wherever you like.

### Changelog page

<img src="docs/images/changelog.png" alt="The changelog page: every release with version, date, title and sections, plus a search box" width="640">

Every run also writes `history.json`: this release followed by the earlier ones, newest first (`history-limit`, default 20). Earlier releases are read from your GitHub Releases, or from `history-branch` / `history-file`, so there is still no database. Serve it next to `latest.json` and show it with one tag:

```html
<script type="module" src="/release-notes/taglore-whats-new.js"></script>
<taglore-changelog src="/release-notes/history.json"></taglore-changelog>
```

or in React: `import { Changelog } from "@taglore/whats-new"` and `<Changelog />`. Both have a search box, show patch releases unless `announced-only` / `announcedOnly` is set, and render plain text only.

### CRA user information and release evidence

The EU Cyber Resilience Act asks manufacturers to tell users how long a version gets security updates, where to report vulnerabilities and, if they publish one, where the SBOM is (Annex II). It also asks them to disclose the vulnerabilities a security update fixes (Annex I, Part II). Release notes are where users already look, so Taglore can carry all of it:

```yaml
- uses: d2k-klin/taglore@v2
  with:
    security-scan: true
    support-until: "2027-12-31"
    security-contact: https://github.com/acme/app/security/policy   # or an e-mail address
    # sbom-url: defaults to the sbom.cdx.json on the GitHub Release
```

- **The notes** get a "Security support" block, and the Security section lists what the release fixes under "Fixed in Acme Web v1.9.0".
- **`release.json`** gets a `support` object, and **both components** show it: one line in the dialog footer and above the changelog ("Security updates until 31 Dec 2027 · Report a vulnerability · SBOM"). Only `https:` and `mailto:` links are rendered.
- **`vdr.cdx.json`**: a CycloneDX Vulnerability Disclosure Report built from the same scan, so it always agrees with the notes.
- **`evidence.json`**: every file of the release with its SHA-256, the commit, the support information and how the notes were checked (provider, evidence mode, unverified statements). It is attached to the release and written to `output-dir`, ready for an auditor or a compliance tool to verify.

Taglore produces evidence; it doesn't certify compliance. Your support period, your vulnerability handling process and the rest of the technical documentation are still yours to define.

### Security notes and SBOM per release

Add `security-scan: true` and Taglore scans **both versions** with [Syft](https://github.com/anchore/syft) (SBOM) and [Grype](https://github.com/anchore/grype) (vulnerabilities). Both are checked against the same vulnerability database, downloaded once and then frozen, so "fixed" and "introduced" reflect your code changes, not database updates.

```yaml
      - uses: d2k-klin/taglore@v2
        with:
          copilot-token: ${{ secrets.COPILOT_TOKEN }}
          security-scan: true
          security-fail-on: high      # block the release if it introduces high or critical findings
          output-dir: release-notes
```

You get:

- a **🔒 Security** section in the release notes: how many known vulnerabilities this release fixes and introduces, a table of them (with CVE ids, severity, package and fix version), what is still open, dependency and new-license changes;
- `security.json`: the full report (introduced, fixed, open, component changes);
- `sbom.cdx.json`: the CycloneDX SBOM of the released version, attached to the GitHub Release and written to `output-dir`/S3/artifact like the other files.

The security facts come from the scanners only. The AI never writes or edits them. Each version is checked out into its own git worktree, so the scan reflects the committed manifests and lockfiles at that tag. A `.grype.yaml` in the repository root (ignore rules, VEX) applies to both scans. Pin `syft-version` and `grype-version` for reproducible SBOMs.

#### Scan the built image too

Lockfiles don't show OS packages or anything installed during `docker build`. Add `security-image` to scan the image as well, and compare it with the previous release's image. Because the notes are baked into the image, this takes two Taglore steps: notes before the build, the image scan after it. The second step reuses the first step's notes (`notes-from`), so there is no second AI call and the text stays identical.

```yaml
      - uses: d2k-klin/taglore@v2            # 1. notes, baked into the image
        with:
          copilot-token: ${{ secrets.COPILOT_TOKEN }}
          publish-github-release: false
          output-dir: release-notes

      - run: docker build -t ghcr.io/acme/app:${{ github.ref_name }} . && docker push ghcr.io/acme/app:${{ github.ref_name }}

      - uses: d2k-klin/taglore@v2            # 2. security: repository + image, then publish
        with:
          notes-from: release-notes/release.json
          security-image: ghcr.io/acme/app:{version}   # {semver} for tags without the "v"
          security-fail-on: critical
```

The image can be local (`docker build` in the same job) or in a registry; Syft uses your `docker login`. The previous release's image comes from the same template. If it no longer exists, Taglore says so in the notes and lists the image findings as open rather than calling them all "introduced". The image's own SBOM is attached as `sbom-image.cdx.json`.

The gate in step 2 runs after the image is built, so when it trips, nothing is published to the GitHub Release, but the image already exists. Push it to a staging tag first, or keep the deploy behind this step, if a blocked release must never leave an image behind.

This is useful evidence for the EU Cyber Resilience Act's vulnerability-handling and SBOM duties, not a compliance programme on its own. Reachability is not analysed: a finding means a vulnerable version is present, not that it is exploitable in your app.

### S3

```yaml
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/release-notes
          aws-region: eu-central-1
      - uses: d2k-klin/taglore@v2
        with:
          s3-uri: s3://my-bucket/myapp/release-notes/
```

Needs `id-token: write` for OIDC. The role only needs `s3:PutObject` on that prefix. `latest.json` is uploaded with a 60-second cache and the other files with 5 minutes, since every release overwrites the same keys.

### Artifact for another job

```yaml
      - uses: d2k-klin/taglore@v2
        with:
          upload-artifact: release-notes
# later job:
      - uses: actions/download-artifact@v5
        with: { name: release-notes, path: release-notes }
```

### Compare any two versions

```yaml
on:
  workflow_dispatch:
    inputs:
      from: { required: true }
      to: { required: true }
# ...
      - uses: d2k-klin/taglore@v2
        with:
          from: ${{ inputs.from }}
          to: ${{ inputs.to }}
          publish-github-release: false
          upload-artifact: true
```

### With Release Please

[Release Please](https://github.com/googleapis/release-please) decides the version and opens the release PR; Taglore writes what users read. They split the work cleanly:

| | Release Please | Taglore |
|---|---|---|
| Version bump, release PR, tag | ✅ | |
| Developer changelog (Conventional Commits) | ✅ | |
| User-facing notes, evidence, security, SBOM | | ✅ |
| `latest.json` / `history.json`, What's New, changelog page | | ✅ |

Run Taglore **in the same job**, after Release Please. A tag that Release Please creates with the default `GITHUB_TOKEN` does not start other workflows, so a separate `on: push: tags` workflow would never run. With `release-body: prepend`, Taglore's notes go above Release Please's changelog and its release title is kept; a re-run replaces only Taglore's part.

```yaml
on:
  push:
    branches: [main]

permissions:
  contents: write
  pull-requests: write

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - id: release
        uses: googleapis/release-please-action@v4
        with:
          release-type: node

      - uses: actions/checkout@v6
        if: ${{ steps.release.outputs.release_created }}
        with:
          fetch-depth: 0

      - uses: d2k-klin/taglore@v2
        if: ${{ steps.release.outputs.release_created }}
        with:
          to: ${{ steps.release.outputs.tag_name }}
          release-body: prepend           # keep Release Please's changelog below
          copilot-token: ${{ secrets.COPILOT_TOKEN }}
          output-dir: release-notes
```

Full workflow with the Docker build: [examples/workflows/release-please.yml](examples/workflows/release-please.yml).

### Monorepos

`paths` limits a release to part of the repository: only commits that touch those folders or files count, and the diff, the evidence and the security scan see nothing else. Pair it with `tag-prefix` for per-app tags such as `web-v1.2.0`, which is also the format of Release Please components.

```yaml
      - uses: d2k-klin/taglore@v2
        with:
          tag-prefix: web-v
          paths: apps/web, packages/ui      # the app and what it ships with
          product-name: Acme Web
```

A shared lockfile at the repository root is not scanned unless you list it (`paths: apps/web, package-lock.json`). With Release Please manifests, use its per-path outputs: `steps.release.outputs['apps/web--release_created']` and `steps.release.outputs['apps/web--tag_name']`. See [examples/workflows/monorepo.yml](examples/workflows/monorepo.yml).

### Review majors before they go out

Use `release-draft: true` for major tags, or run the publishing job in a GitHub Environment with required reviewers. See [examples/workflows/major-review.yml](examples/workflows/major-review.yml).

More in [examples/workflows](examples/workflows).

## Inputs

| Input | Default | Description |
|---|---|---|
| `command` | generate | generate, check or verify |
| `policy-file` | | JSON rules for generate or check |
| `verify-dir` | | Verify the specified local directory |
| `verify-repo`, `verify-commit` | | GitHub owner/repo and expected commit SHA |
| `publish-gitlab-release` | false | Enable GitLab publishing and disable publish-github-release separately |
| `gitlab-project`, `gitlab-server`, `gitlab-token` | | Project path, HTTPS instance and token for [GitLab](docs/v2.md) |
| `portal` | false | Include a standalone changelog with evidence downloads |
| `locales` | | Additional translation locales |
| `openai-api-key`, `anthropic-api-key` | | Provider credentials from secrets |
| `to` | triggering tag | Release tag |
| `from` | | Base ref; switches `compare` to `explicit` |
| `compare` | `auto` | `auto`, `previous-tag`, `previous-minor`, `previous-major`, `explicit` |
| `tag-prefix` | `v` | Tag prefix, e.g. `web-v` for per-app tags like `web-v1.2.0` |
| `paths` | | Monorepos: limit commits, diff, evidence and security scan to these folders/files |
| `ai-provider` | `copilot` | `copilot`, `github-models`, `openai`, `anthropic`, `ollama`, `none` |
| `model` | provider default | Required for OpenAI, Anthropic and Ollama |
| `copilot-token` | | Fine-grained PAT with Copilot Requests (personal repos) |
| `copilot-version` | `latest` | `@github/copilot` version to install |
| `backfill` | `0` | Onboarding: also write notes for up to this many earlier tags (max 50); tags that already have notes are skipped |
| `patch-notes` | `ai` | `commits`, `ai` or `announce`: how patch releases are written |
| `ai-for` | `major,minor` | Release types that get AI notes |
| `on-ai-failure` | `fallback` | `fallback` or `fail` |
| `language` | `English` | Language of the notes |
| `tone` | `friendly and concise` | Writing tone |
| `audience` | `end users of the application` | Who reads the notes |
| `product-name` | repo name | Name used in the prompt |
| `instructions` | | Extra guidance for the AI; `{version}`, `{from}`, `{to}`, `{releaseType}` are filled in |
| `facts-file` | | Per-release facts for the AI, e.g. `docs/release-facts/{version}.md`; missing file = none |
| `facts-command` | | Command that prints per-release facts; gets `TAGLORE_VERSION`, `TAGLORE_FROM`, `TAGLORE_TO`, `TAGLORE_RELEASE_TYPE` |
| `forbidden-terms` | | Words or `/regex/` that must not appear in the notes; a hit gets one corrective retry |
| `support-until` | | Last day of security updates for this release (`YYYY-MM-DD`), shown in the notes and the components |
| `security-contact` | | Where users report vulnerabilities: an `https://` link or an e-mail address |
| `sbom-url` | the release's `sbom.cdx.json` | Link to the SBOM shown to users; `{version}` is filled in |
| `writing-standard` | `none` | `asd-ste100`: ASD-STE100 Simplified Technical English, countable rules checked in code (English only) |
| `style-check` | `warn` | `strict` fails (nothing published) when a style rule is still broken after the retry |
| `focus-paths` | | Globs whose diffs go first when a release is larger than `max-diff-kb` |
| `exclude` | | Extra globs kept out of the AI context |
| `max-diff-kb` | `300` (`20` for github-models) | Size of the whole change context sent to the AI: commit list, file list and diff together |
| `evidence` | `warn` | `warn` reports statements no commit supports, `strict` removes them |
| `preview-file` | | Write a review page (what users see + the commits behind it) to this path |
| `history-limit` | `20` | Releases kept in `history.json`; `0` turns it off |
| `history-file` | | Local `history.json` to continue from instead of GitHub Releases; backfill skips the tags in it |
| `history-branch` | | Keep `history.json` and `latest.json` in this branch (immutable releases, or no releases at all); needs `contents: write` |
| `history-branch-dir` | none, or the tag prefix | Folder inside `history-branch` |
| `unreleased` | `false` | Notes for the untagged changes since the last release (`to` defaults to `HEAD`) |
| `unreleased-label` | `Unreleased` | Version label for unreleased notes |
| `publish-github-release` | `true` | Create/update the GitHub Release and attach `taglore.json` |
| `release-body` | `replace` (`prepend` for backfilled releases) | For a release that already has a body (e.g. Release Please): `prepend` or `append` Taglore's notes and keep its title |
| `release-draft` | `false` | Keep new releases as drafts (they are always created as a draft first, then published) |
| `include-commits` | `true` | Collapsible commit list in the Markdown |
| `output-dir` | | Write `latest.json`, `release.json`, `RELEASE_NOTES.md` here |
| `web-components` | `false` | Also write `taglore-whats-new.js` (both web components, one file) to `output-dir` |
| `upload-artifact` | `false` | `true` or an artifact name |
| `s3-uri` | | `s3://bucket/prefix/` |
| `s3-region` | AWS env | Region for S3 |
| `announce-on` | `major,minor` | Release types that create a new announcement |
| `baseline-file` | | Local `taglore.json` to reuse instead of downloading it |
| `security-scan` | `false` | Syft + Grype scan of both versions: Security section, `security.json`, `sbom.cdx.json` |
| `security-fail-on` | `none` | `critical`, `high`, `medium`, `low`: fail before publishing when the release introduces findings at or above it |
| `security-max-items` | `15` | Max rows in the Security table |
| `security-exclude` | | Extra Syft exclude patterns |
| `security-image` | | Also scan the built image, e.g. `ghcr.io/acme/app:{version}`; previous image from the same template |
| `notes-from` | | Reuse an earlier step's `release.json` instead of generating notes again |
| `syft-version` / `grype-version` | `latest` | Scanner versions to install (pin for reproducibility) |
| `dry-run` | `false` | Generate and print only |
| `github-token` | `github.token` | Token for Releases / GitHub Models |
| `working-directory` | workspace | Repository folder |

**Outputs:** `ready`, `verified`, `version`, `backfilled`, `context-truncated`, `style-issues`, `previous-version`, `release-type`, `announce`, `provider`, `release-url`, `markdown`, `json`, `latest-json-path`, `release-json-path`, `markdown-path`, `history-json-path`, `unverified-statements`, `artifact-name`, and with `security-scan`: `security-open`, `security-introduced`, `security-fixed`, `security-open-critical`, `security-open-high`, `security-json-path`, `sbom-path`, `image-sbom-path`.

## Static changelog and evidence downloads

[Explore Taglore releases](https://d2k-klin.github.io/taglore/). Search versions, open the latest announcement or download the evidence files.

~~~bash
taglore generate --to v1.12.0 --provider none --portal --out public/notes
~~~

Set **portal: true** in the Action. Serve the whole output directory on a static host. The generated index.html includes history, a search field, an announcement preview when available and links to the current evidence. GitHub attaches the page as **taglore-changelog.html**. The [release workflow](.github/workflows/release.yml) shows how to deploy with GitHub Pages.

Choose a dedicated output folder. Generation replaces index.html there. Only host files intended for public download, which can include dependency versions and security reports. Keep private review previews outside that directory.

## Release readiness

Save a [policy](schema/policy.schema.json) as policy.json. Every rule is optional. Unknown keys and empty policies are rejected.

~~~json
{
  "requireSecurityScan": true,
  "requireSecurityContact": true,
  "requireVerifiedNotes": true,
  "maxOpenCritical": 0,
  "maxStyleIssues": 0,
  "minStatements": 1
}
~~~

~~~bash
node taglore.mjs check --policy policy.json --to v1.9.0 --provider none --security --security-contact security@example.org --json
~~~

**check** runs generation without publishing and returns ready and failures. Exit code 1 blocks CI. Use **generate --policy policy.json** to enforce the same checks before writing or publishing. The Action accepts **policy-file** with **command: check** or **command: generate** and sets **ready** on a completed check. See [our release workflow](.github/workflows/release.yml).

Add **requireSupportUntil** to require a deadline. The critical limit counts all open findings and requires a scan. Verified notes require fresh checks and zero unverified statements, including removed statements. Run backfill separately.

## Verify a release

Use the self-contained CLI to check a local bundle or a published GitHub release.

~~~bash
node taglore.mjs verify --dir release-notes --commit "$(git rev-parse HEAD)"
node taglore.mjs verify --repo d2k-klin/taglore --version v1.8.1 --json
~~~

Verification checks the schema, required files, byte counts, SHA-256 digests and release metadata. GitHub mode also compares the repository and tagged commit. Local mode accepts an expected full SHA and version. Exit code 1 means verification failed. JSON contains **ok**, **files** and **errors**. Use GITHUB_TOKEN for private repositories. Start with a trusted evidence.json. Checksums alone cannot authenticate its author.

~~~yaml
- uses: d2k-klin/taglore@v2
  with:
    command: verify
    verify-dir: release-notes
    verify-commit: ${{ github.sha }}
~~~

For a published release omit **verify-dir**, set **to** to its tag, and optionally set **verify-repo** to another owner/repo. This read-only command sets **verified** and needs no model or scanner. Download bundles from v1.8.1 or later for complete manifests.

## CLI

Same engine, for local previews or other CI systems. The CLI is attached to every release as a tarball, so `npx` runs it straight from GitHub (pin a version with `releases/download/v1.2.1/taglore-1.2.1.tgz`; dependencies still come from the npm registry):

```bash
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --to v1.9.0 --dry-run                 # print the notes
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --to v1.9.0 --dry-run --preview review.html   # review page with evidence
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --from v1.7.0 --to v1.9.0 --out ./release-notes
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --github --repo owner/app              # publish (needs GITHUB_TOKEN)
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore --help
```

### Without installing anything: the self-contained CLI

Locked-down environments that can't use the action, or can't install packages on every run, can use `taglore.mjs`: one file with every dependency inside, attached to each release with `SHA256SUMS` and a signed build provenance attestation.

```bash
gh release download v2.0.0 -R d2k-klin/taglore -p taglore.mjs -p SHA256SUMS
sha256sum --check --ignore-missing SHA256SUMS
gh attestation verify taglore.mjs -R d2k-klin/taglore     # built by this repository's release workflow
node taglore.mjs generate --to v1.9.0 --dry-run           # Node 20+, nothing else
```

Commit the file next to your pipeline, or mirror it, and pin the version you verified. For the action itself, pin a commit SHA (`d2k-klin/taglore@<sha>`); `dist/index.js` is a single committed file too.

## Files and format

| File | Content |
|---|---|
| `index.html` | With portal enabled, search release history and download evidence |
| `latest.json` | The announcement apps should show: this release if it announces, otherwise the last one that did |
| `history.json` | Every release, newest first, for a changelog page |
| `taglore-whats-new.js` | With `web-components`: the What's New and changelog web components |
| `release.json` | Structured notes for this exact release (also attached to the GitHub Release as `taglore.json`) |
| `RELEASE_NOTES.md` | Markdown, same as the GitHub Release body |
| `security.json` | With `security-scan`: introduced, fixed and open vulnerabilities, dependency and license changes |
| `sbom.cdx.json` | With `security-scan`: CycloneDX SBOM of the repository at the released tag |
| `sbom-image.cdx.json` | With `security-image`: CycloneDX SBOM of the released container image |
| `vdr.cdx.json` | With `security-scan`: CycloneDX Vulnerability Disclosure Report: every known vulnerability in this version, linked to the affected component, with severity, advisory and fix |
| `evidence.json` | Every file above with its SHA-256, the commit it was built from, and how the notes were checked ([schema](schema/evidence.schema.json)) |

JSON follows [`schema/release.schema.json`](schema/release.schema.json): `version`, `previousVersion`, `releaseType`, `announce`, `date`, `title`, `summary`, `highlights[]`, `improvements[]`, `fixes[]`, `breaking[]`, `generator`, plus `security` (counts) and `support` (end of support, contact, SBOM link) when configured. Generate types for your language from the schema with any JSON Schema tool.

### Evidence downloads

From v1.8.1 each index uses the exact names at its destination. On GitHub, download `taglore.json`, `taglore-history.json`, `taglore-latest.json` and `taglore-notes.md` when listed. In folders, artifacts and S3 these are `release.json`, `history.json`, `latest.json` and `RELEASE_NOTES.md`. The optional web component is indexed and shipped with the notes. Support deadlines use the same calendar day in every time zone.

## Security

- Every statement must cite commits that exist in the compared range; with `evidence: strict`, statements that don't are removed before publishing.
- AI output is untrusted: Taglore validates it against the schema, enforces length limits and strips HTML, links, URLs and control characters before anything is published. Both What's New components render plain text only; do the same in your own UI (no `innerHTML`).
- The prompt tells the model to treat commits and code as data; Copilot runs without tools in an empty folder, so injected instructions can't run commands or read files.
- Lockfiles, build output, binaries, images, `.env*`, `*.pem` and `*.key` never reach the AI. Add more with `exclude`.
- Don't run Taglore on `pull_request_target` or fork-triggered workflows with secrets.
- S3 uses the job's AWS credentials (OIDC). Taglore never takes AWS keys as inputs.

## What's tested

Every push runs the real action (`uses: ./`) against a fixture repository, once per release scenario, and checks the compared version, the release type, the announcement and that every statement points at a commit in the range:

| Scenario | Expected | Where |
|---|---|---|
| First release (`v1.0.0`) | compared from the root commit, announced | CI `release-scenarios` |
| Patch (`v1.0.1`) | vs `v1.0.0`, keeps the last announcement | CI `release-scenarios` |
| Minor (`v1.1.0`) | vs the previous minor, so its patches are covered | CI `release-scenarios` |
| Major (`v2.0.0`) | vs the last minor, announced | CI `release-scenarios` |
| Prerelease (`v2.0.0-rc.1`) | vs the previous tag, never announced | CI `release-scenarios` |
| Unreleased | last tag to `HEAD`, labelled, no release | CI `release-scenarios` |
| AI call refused | falls back to commit-based notes, release continues | CI `release-scenarios` |
| Unknown tag | stops with a clear message | CI `release-scenarios`, `run.test.ts` |
| Scanner missing, released image missing, previous image gone | clear error, or "not compared" instead of false "introduced" | `security-run.test.ts` |
| Real Syft/Grype, repository and image | fixed, introduced and open counts | CI `security-smoke-test` |
| Monorepo paths | other apps never leak into notes or scans | CI `monorepo-smoke-test` |
| Interrupted publishing (draft left behind), immutable releases, concurrent history writes | finished, not duplicated; merged, not lost | `backfill.test.ts` (GitHub API mock) |
| Invalid or too-long AI answers, forbidden terms, ASD-STE100 rules | one corrective retry, or trimmed | `feedback.test.ts` |

The unit tests (`npm test`) run against real git repositories in temp folders and need no network or token. The release files themselves are checksummed and carry a build provenance attestation.

## Use it with an AI coding agent

[`skills/taglore/SKILL.md`](skills/taglore/SKILL.md) teaches Claude Code, GitHub Copilot and other agents how to add Taglore to a project. Copy the folder into `.claude/skills/taglore/` or `.github/skills/taglore/` of your app repo, then ask: *"Set up Taglore release notes for this app."*

## Repository layout

```text
action.yml               GitHub Action (runs dist/index.js)
dist/                    Bundled action, committed
packages/taglore/         Core + CLI (npm: taglore)
packages/whats-new/      What's New: web component + React (npm: @taglore/whats-new)
schema/                  JSON schema
examples/                Workflows and app integrations (nginx, Node, Python, Go, Java, .NET, Next.js)
skills/taglore/           Agent skill
```

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development setup, and the [code of conduct](CODE_OF_CONDUCT.md).

- **Questions and bugs:** [open an issue](https://github.com/d2k-klin/taglore/issues/new/choose).
- **Security reports:** privately, see [SECURITY.md](SECURITY.md).
- **Changelog:** every [release](https://github.com/d2k-klin/taglore/releases) has notes, written by Taglore itself.

## License

[MIT](LICENSE)
