# Pageferry installeren

## Nieuwe HTML-website
Zie je index.html en pageferry.json in dit pakket? Pak alles uit en zet de inhoud in een nieuwe GitHub-repository. Zet index.html in de hoofdmap. Koppel de repository aan je hosting. Kies voor Cloudflare Pages de hoofdmap zonder bouwcommando. Open https://pageferry.app/nl/admin/?connect=1 en kies je repository. Stel in Studio de voorvertoning in met het HTTPS-adres van de site en pad /. Test een kop, bewaar het concept en controleer de publicatie op je site. Via /admin open je Studio.

## Bestaande HTML- of Astro-site
Open de terminal in de hoofdmap van je HTML- of Astro-site. Gebruik Node.js 22.12 of nieuwer. Begin op een Git-branch zonder lokale wijzigingen.

    npx pageferry init

Wil je de vragen in het Nederlands? Gebruik `npx pageferry init --lang nl`.

1. Geef npm toestemming om Pageferry te installeren als daarom wordt gevraagd. Vul het openbare HTTPS-adres van je site in.
2. Bekijk de lijst met bestanden en bevestig de wijzigingen. Controleer de installatie met `npx pageferry doctor --lang nl`.
3. Test je build. Controleer de nieuwe en gewijzigde bestanden. Commit ze en push ze naar GitHub.
4. Open de Studio-link uit de terminal en koppel je repository. Ga na publicatie naar `/admin` op je site.

Met `npx pageferry init --dry` bekijk je de wijzigingen vooraf. Met `npx pageferry init index.html` kies je één bestand. De scan leest maximaal 100 statische pagina’s. Kies maximaal 30 pagina’s met elk maximaal 50 velden.

Gebruik `npx pageferry doctor --fix` om een ontbrekende link naar `/admin` toe te voegen. Bestaande beheerroutes blijven staan. Controleer de live voorvertoning en je GitHub-rechten apart.

Gebruik je het zipbestand? Pak de CLI buiten je website uit. Voer in de projectmap `node /pad/naar/pageferry.mjs init --lang nl` uit met het juiste bestandspad.

## Optionele paginabouwer voor Astro
Heb je README-pageferry.md? Installeer eerst Pageferry. Voeg daarna de bestanden uit het Astro-pakket samen met je project. Behoud je eigen bestanden. Houd /pages/ vrij, gebruik een afsluitende slash en stel site in astro.config.mjs in. Voeg aan pageferry.json naast documents de volgende eigenschap toe.

    "builder": { "sections": ["hero", "text", "photo", "split", "quote", "action", "question", "divider"] }

Test de build en pas de opmaak aan. Meer hulp via https://pageferry.app/nl/guide/

## Lokaal voorbeeldscript

Je site levert nu zelf het bestand `pageferry-preview.js`. De browser controleert of de inhoud klopt. Zet het bestand in de hoofdmap van je site. Bij Astro staat het in `public/`.

Gebruik je een oudere versie? Bekijk de wijzigingen met `npx pageferry@latest doctor --fix --dry`. Voer de opdracht daarna uit zonder `--dry`. Dit werkt voor de oorspronkelijke HTML- en Astro-code. Controleer aangepaste sjablonen apart. Publiceer het script samen met de pagina’s. Sta Studio op de voorbeeldpagina toe in `frame-ancestors`. Haal Pageferry uit `script-src` zodra je geen scripts meer van dat domein laadt.

Werk een standaardinstallatie bij met `npx pageferry@latest doctor --fix`. Bekijk de wijzigingen, bouw de site en publiceer het script samen met de pagina’s. Meldt de controle een aangepast script? Laat je webbouwer de koppeling nakijken.
