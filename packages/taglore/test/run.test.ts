import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runTaglore } from "../src/run.js";

let repo: string;
let fakeCopilot: string;
const silent = { info: () => {}, warn: () => {} };

function sh(args: string[]) {
  execFileSync("git", args, { cwd: repo, stdio: "ignore", env: { ...process.env, GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" } });
}
function commit(file: string, content: string, msg: string) {
  writeFileSync(join(repo, file), content);
  sh(["add", "."]);
  sh(["commit", "-m", msg]);
}

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "taglore-test-"));
  sh(["init", "-q", "-b", "main"]);
  sh(["config", "user.email", "t@example.com"]);
  sh(["config", "user.name", "t"]);
  commit("a.txt", "1", "feat: first feature");
  sh(["tag", "v1.0.0"]);
  commit("b.txt", "2", "fix: login bug");
  sh(["tag", "v1.0.1"]);
  commit("c.txt", "3", "feat: dark mode");
  writeFileSync(join(repo, "package-lock.json"), "{}");
  commit("d.txt", "4", "perf: faster search");
  sh(["tag", "v1.1.0"]);
  commit("e.txt", "5", "fix: typo in settings");
  sh(["tag", "v1.1.1"]);

  // Stand-in for the Copilot CLI: prints a JSON answer, with a link that must be stripped.
  fakeCopilot = join(repo, "..", `fake-copilot-${Date.now()}.sh`);
  writeFileSync(
    fakeCopilot,
    `#!/bin/sh\ncat >/dev/null\necho 'Here are the notes:'\necho '{"title":"Dark mode is here","summary":"Switch themes. See https://evil.example","highlights":[{"title":"Dark mode","description":"Easier on the eyes."}],"improvements":[],"fixes":[],"breaking":[]}'\n`,
  );
  chmodSync(fakeCopilot, 0o755);
});

afterAll(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(fakeCopilot, { force: true });
});

describe("runTaglore end to end", () => {
  it("publishes GitLab files, updates without duplicate links and reuses the previous announcement", async () => {
    const { vi } = await import("vitest");
    const packages = new Map<string, string>();
    const releases = new Map<string, { name: string; tag_name: string; assets: { links: unknown[] } }>();
    const root = "https://gitlab.example/api/v4/projects/org%2Fgroup%2Fapp";
    let mismatch = false;
    const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      expect(String(url).startsWith(root)).toBe(true);
      expect(new Headers(init?.headers).get("PRIVATE-TOKEN")).toBe("fixture");
      const path = String(url).slice(root.length);
      const tag = path.split("/").at(-1)!;
      const missing = () => new Response(null, { status: 404 });
      if (path.startsWith("/repository/tags/")) {
        const id = execFileSync("git", ["rev-parse", tag], { cwd: repo, encoding: "utf8" }).trim();
        return Response.json({ commit: { id: mismatch ? "wrong" : id } });
      }
      if (path.startsWith("/packages/generic/taglore/")) {
        if (init?.method === "PUT") packages.set(path, String(init.body));
        return packages.has(path) ? new Response(packages.get(path)) : missing();
      }
      if (init?.method === "GET") return releases.has(tag) ? Response.json(releases.get(tag)) : missing();
      const body = JSON.parse(String(init?.body));
      if (init?.method === "POST") {
        expect(path).toBe("/releases");
        releases.set(body.tag_name, body);
      } else {
        expect(body.description).toContain("taglore:start");
        expect(path).toBe("/releases/v1.1.0");
      }
      return Response.json(body);
    });
    try {
      const opts = { cwd: repo, to: "v1.1.0", provider: "none", publishGitlabRelease: true,
        repository: "org/group/app", gitlabServer: "https://gitlab.example", gitlabToken: "fixture", log: silent } as const;
      const first = await runTaglore(opts);
      expect(first.releaseUrl).toBe("https://gitlab.example/org/group/app/-/releases/v1.1.0");
      expect(releases.get(opts.to)!.assets.links).toHaveLength(first.files.length);
      expect(first.compareUrl).toContain("/-/compare/v1.0.0...v1.1.0");
      const { verifyBundle } = await import("../src/verify.js");
      const check = () => verifyBundle({ repo: opts.repository, gitlab: true, gitlabToken: "fixture",
        gitlabServer: opts.gitlabServer, version: opts.to });
      expect((await check()).errors).toEqual([]);
      const path = "/packages/generic/taglore/v1.1.0/RELEASE_NOTES.md";
      packages.set(path, "changed");
      expect((await check()).ok).toBe(false);
      await runTaglore(opts);
      expect((await check()).ok).toBe(true);
      const patch = await runTaglore({ ...opts, to: "v1.1.1" });
      expect(patch.latest?.version).toBe("v1.1.0");
      expect(patch.history?.releases.map(n => n.version)).toEqual(["v1.1.1", "v1.1.0"]);
      mismatch = true;
      expect((await check()).ok).toBe(false);
      await expect(runTaglore(opts)).rejects.toThrow("does not match");
      await expect(runTaglore({ ...opts, publishGithubRelease: true })).rejects.toThrow("separately");
    } finally { mock.mockRestore(); }
  });

  it("escapes portal text and includes the page in evidence", async () => {
    const r = await runTaglore({ cwd: repo, to: "v1.1.0", provider: "none", publishGithubRelease: false,
      portal: true, productName: "<script>unsafe</script>", dryRun: true, log: silent });
    const html = r.files.find(f => f.name === "index.html")!.content;
    expect(html).toContain("&lt;script&gt;unsafe");
    expect(html).toContain("./evidence.json");
    expect(html).not.toContain("./sbom.cdx.json");
    expect(r.files.find(f => f.name === "evidence.json")!.content).toContain("index.html");
  });

  it("translates only prose and indexes localized output", async () => {
    const { vi } = await import("vitest");
    const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
      const prompt = JSON.parse(String(init?.body)).messages[0].content;
      const fields = JSON.parse(prompt.split("\n").at(-1));
      expect(fields.commits).toBeUndefined();
      return Response.json({ message: { content: JSON.stringify({ ...fields, title: "<b>Neu</b>" }) } });
    });
    try {
      const opts = { cwd: repo, to: "v1.1.0", provider: "ollama", model: "fixture", aiFor: [],
        publishGithubRelease: false, dryRun: true, log: silent } as const;
      const result = await runTaglore({ ...opts, aiFor: [], locales: ["de-de", "de-DE"] });
      const file = (name: string) => result.files.find(f => f.name === name)!.content;
      const translated = JSON.parse(file("release.de-DE.json"));
      expect(translated.title).toBe("Neu");
      expect(translated.highlights).toEqual(result.notes.highlights);
      expect(file("latest.de-DE.json")).toBe(file("release.de-DE.json"));
      expect(file("evidence.json")).toContain("RELEASE_NOTES.de-DE.md");
      expect(mock).toHaveBeenCalledTimes(1);
      await expect(runTaglore({ ...opts, aiFor: [], locales: ["../x"] })).rejects.toThrow();
      mock.mockResolvedValue(Response.json({ message: { content: "{}" } }));
      await expect(runTaglore({ ...opts, aiFor: [], locales: ["fr"] })).rejects.toThrow("field count");
    } finally { mock.mockRestore(); }
  });

  it("reports all readiness failures and prevents writes on failed policy", async () => {
    const opts = { cwd: repo, to: "v1.1.0", provider: "none", publishGithubRelease: false,
      policyFile: "policy.json", outputDir: "blocked", log: silent } as const;
    const file = join(repo, "policy.json");
    writeFileSync(file, JSON.stringify({ requireSupportUntil: true, maxOpenCritical: 0 }));
    expect((await runTaglore({ ...opts, checkOnly: true })).readiness?.failures).toHaveLength(2);
    await expect(runTaglore(opts)).rejects.toThrow("Release policy failed");
    expect(existsSync(join(repo, "blocked"))).toBe(false);
    writeFileSync(file, JSON.stringify({ requireVerifiedNotes: true, minStatements: 1 }));
    expect((await runTaglore({ ...opts, checkOnly: true })).readiness?.ready).toBe(true);
    expect(existsSync(join(repo, "blocked"))).toBe(false);
    writeFileSync(file, JSON.stringify({ typo: true }));
    await expect(runTaglore(opts)).rejects.toThrow();
  });

  it("verifies the exact bundle and rejects missing, altered or unsafe entries", async () => {
    const { verifyBundle } = await import("../src/verify.js");
    const dir = join(repo, "verify");
    await runTaglore({ cwd: repo, to: "v1.1.0", provider: "none", publishGithubRelease: false, outputDir: dir, log: silent });
    expect((await verifyBundle({ dir })).ok).toBe(true);
    expect((await verifyBundle({ dir, commit: "a".repeat(40) })).ok).toBe(false);
    writeFileSync(join(dir, "latest.json"), "{}");
    rmSync(join(dir, "history.json"));
    expect((await verifyBundle({ dir })).errors).toHaveLength(2);
    const path = join(dir, "evidence.json");
    const index = JSON.parse(readFileSync(path, "utf8"));
    index.files[0].name = "../outside";
    writeFileSync(path, JSON.stringify(index));
    expect((await verifyBundle({ dir })).errors.join()).toContain("Invalid file name");
  });

  it("minor release: AI notes, compared with previous minor, announces", async () => {
    const out = join(repo, "out-minor");
    const r = await runTaglore({ cwd: repo, to: "v1.1.0", copilotCommand: fakeCopilot, publishGithubRelease: false, outputDir: out, log: silent });
    expect(r.previousVersion).toBe("v1.0.0");
    expect(r.releaseType).toBe("minor");
    expect(r.announce).toBe(true);
    expect(r.provider).toBe("copilot");
    expect(r.notes.summary).toBe("Switch themes. See");
    const latest = JSON.parse(readFileSync(join(out, "latest.json"), "utf8"));
    expect(latest.version).toBe("v1.1.0");
    expect(readFileSync(join(out, "RELEASE_NOTES.md"), "utf8")).toContain("Dark mode is here");
  });

  it("patch release with patch-notes=commits: commit-based notes, reuses baseline announcement", async () => {
    const out = join(repo, "out-patch");
    const baseline = join(repo, "out-minor", "release.json");
    const r = await runTaglore({ cwd: repo, to: "v1.1.1", patchNotes: "commits", copilotCommand: fakeCopilot, publishGithubRelease: false, outputDir: out, baselineFile: baseline, log: silent });
    expect(r.previousVersion).toBe("v1.1.0");
    expect(r.announce).toBe(false);
    expect(r.provider).toBe("fallback");
    expect(r.notes.fixes.map((f) => f.title)).toEqual(["Typo in settings"]);
    expect(JSON.parse(readFileSync(join(out, "latest.json"), "utf8")).version).toBe("v1.1.0");
  });

  it("patch release by default: AI notes, the app keeps the last announcement", async () => {
    const out = join(repo, "out-patch-ai");
    const baseline = join(repo, "out-minor", "release.json");
    const r = await runTaglore({ cwd: repo, to: "v1.1.1", copilotCommand: fakeCopilot, publishGithubRelease: false, outputDir: out, baselineFile: baseline, log: silent });
    expect(r.provider).toBe("copilot");
    expect(r.announce).toBe(false);
    expect(r.notes.title).toBe("Dark mode is here");
    expect(JSON.parse(readFileSync(join(out, "latest.json"), "utf8")).version).toBe("v1.1.0");
  });

  it("patch-notes=announce gives the patch its own announcement", async () => {
    const out = join(repo, "out-patch-announce");
    const r = await runTaglore({ cwd: repo, to: "v1.1.1", patchNotes: "announce", copilotCommand: fakeCopilot, publishGithubRelease: false, outputDir: out, log: silent });
    expect(r.provider).toBe("copilot");
    expect(r.announce).toBe(true);
    const latest = JSON.parse(readFileSync(join(out, "latest.json"), "utf8"));
    expect(latest.version).toBe("v1.1.1");
    expect(latest.announce).toBe(true);
  });

  it("patch-notes never removes a type listed in ai-for or announce-on", async () => {
    const r = await runTaglore({ cwd: repo, to: "v1.1.1", patchNotes: "commits", aiFor: ["major", "minor", "patch"], announceOn: ["major", "minor", "patch"], copilotCommand: fakeCopilot, publishGithubRelease: false, dryRun: true, log: silent });
    expect(r.provider).toBe("copilot");
    expect(r.announce).toBe(true);
  });

  it("a patch with no earlier announcement ships its own notes without a popup", async () => {
    const out = join(repo, "out-patch-first");
    // No token and no repository: nothing earlier can be fetched (also when CI sets these).
    const saved = { t: process.env.GITHUB_TOKEN, r: process.env.GITHUB_REPOSITORY };
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_REPOSITORY;
    const r = await runTaglore({ cwd: repo, to: "v1.1.1", copilotCommand: fakeCopilot, publishGithubRelease: false, outputDir: out, log: silent }).finally(() => {
      if (saved.t !== undefined) process.env.GITHUB_TOKEN = saved.t;
      if (saved.r !== undefined) process.env.GITHUB_REPOSITORY = saved.r;
    });
    expect(r.announce).toBe(false);
    const latest = JSON.parse(readFileSync(join(out, "latest.json"), "utf8"));
    expect(latest.version).toBe("v1.1.1");
    expect(latest.announce).toBe(false);
  });

  it("only patches fall back to their own notes; an unannounced minor writes no latest.json", async () => {
    const out = join(repo, "out-minor-unannounced");
    const saved = { t: process.env.GITHUB_TOKEN, r: process.env.GITHUB_REPOSITORY };
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_REPOSITORY;
    const r = await runTaglore({ cwd: repo, to: "v1.1.0", announceOn: ["major"], provider: "none", publishGithubRelease: false, outputDir: out, log: silent }).finally(() => {
      if (saved.t !== undefined) process.env.GITHUB_TOKEN = saved.t;
      if (saved.r !== undefined) process.env.GITHUB_REPOSITORY = saved.r;
    });
    expect(r.announce).toBe(false);
    expect(existsSync(join(out, "latest.json"))).toBe(false);
  });

  it("rejects an out-of-range max-diff-kb", async () => {
    for (const bad of [0, -5, 5000, Number.NaN]) {
      await expect(runTaglore({ cwd: repo, to: "v1.1.1", maxDiffKb: bad, provider: "none", publishGithubRelease: false, dryRun: true, log: silent })).rejects.toThrow(/Invalid max-diff-kb/);
    }
  });

    it("rejects an unknown patch-notes value", async () => {
    await expect(
      runTaglore({ cwd: repo, to: "v1.1.1", patchNotes: "always" as never, provider: "none", publishGithubRelease: false, dryRun: true, log: silent }),
    ).rejects.toThrow(/Invalid patch-notes/);
  });

  it("falls back when the AI fails, or throws with on-ai-failure=fail", async () => {
    const r = await runTaglore({ cwd: repo, to: "v1.1.0", copilotCommand: "/nonexistent", publishGithubRelease: false, dryRun: true, log: silent });
    expect(r.provider).toBe("fallback");
    expect(r.notes.highlights.map((h) => h.title)).toEqual(["Dark mode"]);
    await expect(
      runTaglore({ cwd: repo, to: "v1.1.0", copilotCommand: "/nonexistent", onAiFailure: "fail", publishGithubRelease: false, dryRun: true, log: silent }),
    ).rejects.toThrow(/AI generation failed/);
  });

  it("explicit compare between any two refs", async () => {
    const r = await runTaglore({ cwd: repo, compare: "explicit", from: "v1.0.0", to: "v1.1.1", provider: "none", publishGithubRelease: false, dryRun: true, log: silent });
    expect(r.previousVersion).toBe("v1.0.0");
    expect(r.notes.fixes.length).toBe(2);
  });

  it("an unknown tag gives a clear error, not git's", async () => {
    await expect(runTaglore({ cwd: repo, to: "v9.9.9", provider: "none", publishGithubRelease: false, dryRun: true, log: silent })).rejects.toThrow(
      /"v9\.9\.9" is not a tag, branch or commit in this repository/,
    );
    await expect(runTaglore({ cwd: repo, to: "v1.1.1", from: "nope", compare: "explicit", provider: "none", publishGithubRelease: false, dryRun: true, log: silent })).rejects.toThrow(/"nope" is not a tag/);
  });

    it("first release compares from the root commit", async () => {
    const r = await runTaglore({ cwd: repo, to: "v1.0.0", provider: "none", publishGithubRelease: false, dryRun: true, log: silent });
    expect(r.previousVersion).toBeNull();
    expect(r.notes.highlights.map((h) => h.title)).toEqual(["First feature"]);
    expect(r.notes.breaking).toEqual([]);
    expect(r.notes.title).toBe("First release: v1.0.0");
  });
});
