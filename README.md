# Pageferry

Edit text and photos on a static website by clicking the rendered page. Pageferry reads the site's files and maps each editable field to its source.

[Try Studio](https://pageferry.app/admin/?demo=1) · [Documentation](https://pageferry.app/guide/) · [Nederlandse installatiehandleiding](installer/START-NL.md) · [Releases](https://github.com/ravi-devalk/pageferry/releases)

## Install Pageferry on your site

Open a terminal in the root of your HTML or Astro site. Use Node.js 22.12 or later and start on a clean Git branch.

```sh
npx pageferry init
```

Enter your public HTTPS address. Review the files and confirm the changes. Run `npx pageferry doctor` and test your build. Commit the new and changed files and push them to GitHub. Open the Studio link from the terminal to connect your repository.

Use `npx pageferry init --dry` to preview changes. See the [installation guide](installer/README.md) or [npm package](https://www.npmjs.com/package/pageferry).

### Pageferry installeren

Open de terminal in de hoofdmap van je HTML- of Astro-site. Gebruik Node.js 22.12 of nieuwer. Met deze opdracht krijg je de vragen in het Nederlands.

```sh
npx pageferry init --lang nl
```

Vul je HTTPS-adres in. Bekijk de bestanden en bevestig de wijzigingen. Volg de [Nederlandse handleiding](installer/START-NL.md) om je site te testen en GitHub te koppelen.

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

### Verify the npm release

Use the Git tag matching the npm version. Run `npm ci --ignore-scripts`, then `npm run verify:npm`. This builds the CLI from source and compares the registry package against the complete file list, executable bytes, documentation, notices and parsed manifest. It does not execute the downloaded package. To build a local archive, run `npm run pack:cli`.

Older sites can migrate the original installer snippet with `npx pageferry@latest doctor --fix --dry`. Review the changes before removing `--dry`. See [local preview setup](installer/README.md#local-preview-script).
