# taglore

Core and CLI of [Taglore](https://github.com/d2k-klin/taglore): AI-written release notes from git tags.

```bash
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --to v1.9.0 --dry-run
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore generate --from v1.7.0 --to v1.9.0 --out ./release-notes
npx --package=https://github.com/d2k-klin/taglore/releases/latest/download/taglore.tgz taglore --help
```

Run `taglore verify --dir release-notes --json` to check a bundle or `taglore verify --repo d2k-klin/taglore --version v1.8.1` for a GitHub Release.

Use **taglore check --policy policy.json --to v1.9.0 --json** for a readiness report. Apply the same file with **generate --policy policy.json** to block publication on failure.

For OpenAI, Anthropic or local Ollama use **--provider openai**, **--provider anthropic** or **--provider ollama** with **--model**. Set OPENAI_API_KEY or ANTHROPIC_API_KEY in the environment for hosted models. Set **--on-ai-failure fail** to disable fallback.

In GitLab CI, run **taglore generate --gitlab --provider none --portal --out release-notes** and **taglore verify --gitlab**. See the [v2 setup guide](https://github.com/d2k-klin/taglore/blob/main/docs/v2.md).

Programmatic use:

```ts
import { runTaglore } from "taglore";

const result = await runTaglore({ to: "v1.9.0", publishGithubRelease: false, outputDir: "release-notes" });
console.log(result.markdown);
```

Full documentation: https://github.com/d2k-klin/taglore
