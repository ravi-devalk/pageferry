# Pageferry CLI · 1.2.0

Extract outside your website. Use Node.js 22.12+ in a fresh branch at the root of your HTML or Astro site. Substitute your own HTTPS address.

    node /path/to/pageferry.mjs init --site https://example.com
    node /path/to/pageferry.mjs doctor

Use --dry to preview changes or name specific files after init. The scanner checks up to 100 static pages. Select up to 30 pages with up to 50 fields each. Review the diff, test your build and commit all new files. Connect the repository at https://pageferry.app/admin/?connect=1. Use doctor --fix to add a missing /admin link. Existing admin routes are preserved. Check framing, access and publication separately on your host.
