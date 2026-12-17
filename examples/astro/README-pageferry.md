# Pageferry for an existing Astro site

1. Merge the files into the project root. Keep existing content. Reserve /pages/ for this route and use a root-based site with trailing slashes. Set site in astro.config.mjs to your HTTPS origin.
2. Keep the existing documents in pageferry.json. Add the following top-level property alongside "documents".

       "builder": { "sections": ["hero", "text", "photo", "split", "quote", "action", "question", "divider"] }

3. In src/pages/pages/[slug].astro replace the sample shell with the site's usual layout, language, metadata, header and footer. Keep the main element, script and stylesheet for both preview and published routes. Include navigation(collection.pages) in your shared navigation on other routes too. Set global styles after pageferry-pages.css. For example, use the site's existing button class in renderPage, or target [data-pf-canvas] a.pf-action in global CSS. Use .pf-hero, .pf-text, .pf-split, .pf-photo, .pf-quote, section.pf-action, .pf-question and .pf-divider to adapt individual sections. Apply renderer changes to both src/lib/pageferry-pages.mjs and public/pageferry-pages.mjs. Keep HTML escaping and URL checks in custom renderers. Only offer supported section types.
4. Commit and deploy from the connected branch. Allow https://pageferry.app in CSP frame-ancestors for /pages/preview/, including any redirects. Remove conflicting X-Frame-Options there. Allow data: in img-src for staged photos. Exclude the preview route from your sitemap.
5. Approve the site in Studio under Preview setup. Open Page builder and create a draft. Verify typography, images, navigation and mobile layout before inviting clients. Each publication updates content/pageferry-pages.json and any uploaded photos under public/pageferry-media. Your host must rebuild on GitHub pushes.
