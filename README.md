# Pageferry

Edit text and photos on a static website by clicking the rendered page. Pageferry reads the site's files and maps each editable field to its source.

[Try Studio](https://pageferry.app/admin/?demo=1) · [Documentation](https://pageferry.app/guide/) · [Nederlandse installatiehandleiding](installer/START-NL.md) · [Releases](https://github.com/ravi-devalk/pageferry/releases)

## Run the editor locally

Use Node.js 22.12 or newer.

```sh
git clone https://github.com/ravi-devalk/pageferry.git
cd pageferry
npm ci
npm test
npm run demo
```

Open [the local editor](http://127.0.0.1:4177/). Click the orchard headline, write a new one and save the draft. Reload the page to check it. Choose **Try publishing** and confirm. The example saves drafts, publications and history in your browser. You can try it without a GitHub account.

## Connect your own HTML or Astro site

Build with `npm run build` or download the CLI from [Releases](https://github.com/ravi-devalk/pageferry/releases/latest). Keep the CLI outside your website. Start on a clean branch in your site's root and replace the example address with your public HTTPS address.

```sh
node /path/to/pageferry.mjs init --site https://example.org --dry
node /path/to/pageferry.mjs init --site https://example.org
node /path/to/pageferry.mjs doctor
git status --short
git diff
```

Review new files as well as changes to tracked files. Check your build before committing. The CLI runs locally. The generated admin shortcut points to [hosted Studio](https://pageferry.app/admin/?connect=1). Connect the intended GitHub repository there to publish changes through Pageferry. Your host must deploy the branch you edit.

## What's included

| Directory | Purpose |
| --- | --- |
| [installer](installer) | Scan a project, preview changes and check the installation |
| [engine](engine) | Map, read, validate and update fields in HTML and structured content |
| [src](src) | Studio browser client, visual editing, media tools, page builder and Dutch translations |
| [public](public) | Preview bridge between a website and its editor |
| [HTML example](examples/html) | A sample orchard site with editable fields |
| [Astro integration](examples/astro/README-pageferry.md) | Add a page collection to an existing Astro site |

The local demo runs the editor with sample content. Some browser modules target hosted APIs. GitHub authorization, customer accounts, hosted drafts, publishing services and production infrastructure are separate from this repository. Running the demo does not deploy a CMS backend.

## Contributing

Run `npm test` before submitting a change. Use fictional content in tests. Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

Pageferry Core is available under the [Mozilla Public License 2.0](LICENSE). Dependencies retain their own licenses. The Pageferry name and branding are not licensed as trademarks.
