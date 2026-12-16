import type { OutFile } from "./files.js";
import { composeBody, type ReleaseBodyMode } from "./github-release.js";

interface Link { id: number; name: string; url: string }
interface Release { name: string; description: string; assets: { links: Link[] } }

export interface GitLabOptions {
  project: string;
  server?: string;
  token?: string;
  jobToken?: string;
}

/** All authenticated requests stay on the configured GitLab instance. */
export class GitLabReleases {
  readonly projectUrl: string;
  private api: string;
  private headers: Record<string, string>;

  constructor(o: GitLabOptions) {
    const server = new URL(o.server ?? "https://gitlab.com");
    if (server.protocol !== "https:" || server.username || server.password || server.search || server.hash)
      throw Error("Use an HTTPS GitLab server URL without credentials");
    const parts = o.project.split("/");
    if (parts.length < 2 || parts.some(p => !/^[\w.-]+$/.test(p) || /^\.+$/.test(p))) throw Error("Expected GitLab group/project");
    const root = server.href.replace(/\/$/, "");
    this.projectUrl = root + "/" + o.project + "/-";
    this.api = root + "/api/v4/projects/" + encodeURIComponent(o.project);
    this.headers = o.token ? { "PRIVATE-TOKEN": o.token } : o.jobToken ? { "JOB-TOKEN": o.jobToken } : {};
  }

  private async request(path: string, method = "GET", data?: object | string, optional = false) {
    const res = await fetch(this.api + path, {
      method, redirect: "error", signal: AbortSignal.timeout(60000),
      headers: { ...this.headers, "Content-Type": typeof data === "string" ? "application/octet-stream" : "application/json" },
      body: typeof data === "string" ? data : JSON.stringify(data),
    });
    if (optional && res.status === 404) return null;
    if (!res.ok) throw Error("GitLab " + method + " " + path + " returned " + res.status);
    return res;
  }

  private packagePath(tag: string) {
    if (!/^[\w-][\w.+-]*$/.test(tag)) throw Error("GitLab package tags must be simple version tags");
    return "/packages/generic/taglore/" + encodeURIComponent(tag) + "/";
  }

  async tagCommit(tag: string) {
    const response = await this.request("/repository/tags/" + encodeURIComponent(tag));
    const { commit } = await response!.json() as { commit: { id: string } };
    return commit.id;
  }

  async verificationSource(tag: string) {
    const base = this.packagePath(tag);
    const sha = await this.tagCommit(tag);
    const res = await this.request("/releases/" + encodeURIComponent(tag));
    const { assets } = await res!.json() as Release;
    const read = async (name: string) => {
      const key = base + encodeURIComponent(name);
      if (!assets.links.some(link => link.name === name && link.url === this.api + key))
        throw Error("Missing GitLab release link for " + name);
      const file = await this.request(key);
      return Buffer.from(await file!.arrayBuffer());
    };
    return { sha, read };
  }

  async readAsset(tag: string, name = "taglore.json") {
    const key = name === "taglore.json" ? "release.json" : name === "taglore-history.json" ? "history.json" : name;
    const res = await this.request(this.packagePath(tag) + encodeURIComponent(key), "GET", undefined, true);
    return res ? res.text() : null;
  }

  async publish(tag: string, commit: string, title: string, notes: string, files: OutFile[], mode: ReleaseBodyMode) {
    if (!Object.keys(this.headers).length) throw Error("Set CI_JOB_TOKEN or GITLAB_TOKEN to publish");
    const base = this.packagePath(tag);
    if (await this.tagCommit(tag) !== commit) throw Error("GitLab tag does not match the local release commit");
    const path = "/releases/" + encodeURIComponent(tag);
    const previous = await this.request(path, "GET", undefined, true);
    const release = previous ? await previous.json() as Release : null;
    const links = files.map(f => ({
      name: f.name, url: this.api + base + encodeURIComponent(f.name),
      direct_asset_path: "/" + f.name, link_type: "package",
    }));
    for (const link of links) {
      const existing = release?.assets.links.find(a => a.name === link.name);
      if (existing && existing.url !== link.url) throw Error("Conflicting GitLab asset: " + link.name);
    }
    for (const f of files) {
      const key = base + encodeURIComponent(f.name);
      const old = await this.request(key, "GET", undefined, true);
      if (old && await old.text() === f.content) continue;
      await this.request(key, "PUT", f.content);
    }
    const body = {
      name: mode === "replace" || !release ? title : release.name,
      description: composeBody(release?.description, notes, mode),
    };
    if (!release) {
      await this.request("/releases", "POST", { ...body, tag_name: tag, assets: { links } });
    } else {
      for (const link of links) {
        if (!release.assets.links.some(a => a.name === link.name)) await this.request(path + "/assets/links", "POST", link);
      }
      await this.request(path, "PUT", body);
    }
    return this.projectUrl + path;
  }
}
