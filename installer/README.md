# Install Pageferry

[English guide](https://pageferry.app/guide/#npm) · [Nederlandse handleiding](START-NL.md) · [npm](https://www.npmjs.com/package/pageferry)

Open a terminal in the root of your HTML or Astro site. Use Node.js 22.12 or later and start on a clean Git branch.

```sh
npx pageferry init
```

If npm asks to install Pageferry, confirm the prompt. Enter the public HTTPS address of your site. Review the files before you confirm the changes.

Run `npx pageferry doctor` to check your setup. Test your build and review both new and changed files. Commit and push them to GitHub. Open the Studio link from the terminal and connect the repository. After deployment, visit `/admin` on your site.

- Preview changes with `npx pageferry init --dry`.
- Select a file with `npx pageferry init index.html`. Pageferry scans up to 100 static pages. Select up to 30 pages with up to 50 fields each.
- Add a missing admin shortcut with `npx pageferry doctor --fix`. Existing admin routes stay in place.
- Check GitHub access and the live preview separately.

## Using the ZIP

Extract the CLI outside your website. From the project root, run `node /path/to/pageferry.mjs init` with the actual path to the extracted file.

## Local preview script

Pageferry includes a local copy of `pageferry-preview.js` and checks its SHA-384 digest in the browser. Serve the file from your site root. In Astro it lives in `public/`.

For an older installation, run `npx pageferry@latest doctor --fix --dry`. Review the changes, then run it without `--dry`. The repair recognizes the original HTML and Astro snippets. Check custom templates separately. Include the file in your build and deploy it alongside the updated pages. Allow Studio in `frame-ancestors` on preview pages. Remove Pageferry from `script-src` once no scripts load from that domain.

Update a standard installation with `npx pageferry@latest doctor --fix`. Review the changes, build your site and deploy both the script and the pages together. If the check reports a custom script, keep it and ask your developer to review the integration.
