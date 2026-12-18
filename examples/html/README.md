# Alder & Pear

A fictional orchard demonstrating a plain HTML website connected to Pageferry.

1. Copy the contents of this folder to the root of a new GitHub repository. The repository should have `index.html` and `pageferry.json` at its top level.
2. Connect the repository to a static website host. For Cloudflare Pages Git integration, choose no framework or build command and use the repository root as the output directory. Take note of the site's HTTPS address.
3. In Pageferry Studio, connect that repository and open its homepage. Choose **Preview setup**, paste the HTTPS address in **Website address**, and save. Use `/` as the page path.
4. Edit a field in Studio and publish the draft. Check the commit in GitHub and let your website host deploy it.

The preview script and field markers are included. The `_headers` file sets framing rules on hosts that support that format. For other hosts, allow `https://pageferry.app` in the preview page’s CSP `frame-ancestors` only. Keep `script-src` set to `'self'` and remove any conflicting `X-Frame-Options` on that page.

The illustration and example copy are fictional demonstration content. The host must rewrite /pages/* to /pages/index.html for new pages. See _redirects.
