import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { GitLabReleases } from "./publish/gitlab.js";
import { EvidenceIndexSchema } from "./evidence-index.js";
import { ReleaseNotesSchema } from "./schema.js";

export interface VerifyOptions {
  dir?: string;
  repo?: string;
  version?: string;
  commit?: string;
  token?: string;
  gitlab?: boolean;
  gitlabServer?: string;
  gitlabToken?: string;
}

type Reader = (name: string) => Promise<Buffer>;

async function github(repo: string, version: string, token?: string) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.split("/").some(part => /^\.+$/.test(part))) throw Error("Expected owner/repo");
  const tag = encodeURIComponent(version);
  async function get(path: string, accept = "application/vnd.github+json") {
    const response = await fetch("https://api.github.com/repos/" + repo + path, {
      headers: { accept, ...(token ? { Authorization: "Bearer " + token } : {}) },
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error("GitHub " + path + " returned " + response.status);
    return response;
  }
  const release = await (await get("/releases/tags/" + tag)).json() as { assets: { name: string; id: number }[] };
  type GitObject = { object: { sha: string; type: string } };
  let { object } = await (await get("/git/ref/tags/" + tag)).json() as GitObject;
  for (let depth = 0; object.type === "tag" && depth < 8; depth++) {
    ({ object } = await (await get("/git/tags/" + object.sha)).json() as GitObject);
  }
  if (object.type !== "commit") throw Error("Cannot resolve release tag");
  const { sha } = object;
  const read: Reader = async name => {
    const asset = release.assets.find(a => a.name === name);
    if (!asset) throw Error("Missing GitHub asset " + name);
    const response = await get("/releases/assets/" + asset.id, "application/octet-stream");
    return Buffer.from(await response.arrayBuffer());
  };
  return { read, sha };
}

/** Check integrity against a supplied manifest. Authenticity requires a trusted manifest. */
export async function verifyBundle(options: VerifyOptions) {
  const files: string[] = [];
  const errors: string[] = [];
  const { dir, repo, version, commit, token } = options;
  try {
    if (dir ? repo : !repo || !version) throw Error("Supply --dir or --repo with --version");
    if (options.gitlab && dir) throw Error("Choose a local directory or GitLab");
    const remote = repo && version ? (options.gitlab
      ? await new GitLabReleases({
          project: repo, server: options.gitlabServer ?? process.env.CI_SERVER_URL,
          token: options.gitlabToken ?? process.env.GITLAB_TOKEN, jobToken: process.env.CI_JOB_TOKEN,
        }).verificationSource(version)
      : await github(repo, version, token)) : undefined;
    const read: Reader = remote?.read ?? (async name => {
      const file = join(dir!, name);
      if (!(await lstat(file)).isFile()) throw Error("Expected a regular file: " + name);
      return readFile(file);
    });
    const index = EvidenceIndexSchema.parse(JSON.parse((await read("evidence.json")).toString()));
    if (version && index.version !== version) errors.push("Release version mismatch");
    if (repo && index.repository?.toLowerCase() !== repo.toLowerCase()) errors.push("Repository mismatch");
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(index.commit) || (remote && remote.sha !== index.commit) || (commit && commit !== index.commit))
      errors.push("Release commit mismatch");
    const names = new Set(index.files.map(f => f.name));
    if (names.size !== index.files.length) throw Error("Duplicate file in evidence.json");
    const releaseName = names.has("taglore.json") ? "taglore.json" : "release.json";
    const required = [releaseName, releaseName === "taglore.json" ? "taglore-notes.md" : "RELEASE_NOTES.md"];
    if (index.security) required.push("security.json", "sbom.cdx.json", "vdr.cdx.json");
    for (const name of required) if (!names.has(name)) errors.push("Missing index entry for " + name);
    for (const f of index.files) {
      if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(f.name) || f.name === "evidence.json") throw Error("Invalid file name in evidence.json");
      try {
        const bytes = await read(f.name);
        if (bytes.length !== f.bytes || createHash("sha256").update(bytes).digest("hex") !== f.sha256) throw Error("Size or SHA-256 mismatch");
        if (f.name === releaseName) {
          const notes = ReleaseNotesSchema.parse(JSON.parse(bytes.toString()));
          if (notes.version !== index.version || notes.previousVersion !== index.previousVersion || notes.releaseType !== index.releaseType)
            throw Error("Release metadata mismatch");
        }
        files.push(f.name);
      } catch (e) {
        errors.push(f.name + ": " + (e as Error).message);
      }
    }
  } catch (e) {
    errors.push((e as Error).message);
  }
  return { ok: !errors.length, files, errors };
}
