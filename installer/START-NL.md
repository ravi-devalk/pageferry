# Pageferry installeren

## Nieuwe HTML-website
Zie je index.html en pageferry.json in dit pakket? Pak alles uit en zet de inhoud in een nieuwe GitHub-repository. Zet index.html in de hoofdmap. Koppel de repository aan je hosting. Kies voor Cloudflare Pages de hoofdmap zonder bouwcommando. Open https://pageferry.app/nl/admin/?connect=1 en kies je repository. Stel in Studio de voorvertoning in met het HTTPS-adres van de site en pad /. Test een kop, bewaar het concept en controleer de publicatie op je site. Via /admin open je Studio.

## Bestaande HTML- of Astro-site
Maak eerst een Git-branch. Open de terminal in je projectmap. Gebruik Node.js 22.12 of nieuwer. Voer de volgende opdrachten uit met het pad naar de uitgepakte CLI buiten je website. Vervang het voorbeeldadres door je eigen adres.

    node /pad/naar/pageferry.mjs init --site https://voorbeeld.nl --lang nl
    node /pad/naar/pageferry.mjs doctor --lang nl

Je ziet de bestanden vóór je bevestigt. Voeg --dry toe om alleen te kijken. Geef na init eventueel alleen de gewenste bestanden op, bijvoorbeeld index.html. De scan leest maximaal 100 statische pagina’s. Kies maximaal 30 pagina’s met elk maximaal 50 velden. Controleer de wijzigingen met git diff. Test je build en commit ook de nieuwe bestanden. Koppel GitHub in Studio. Gebruik doctor --fix om een ontbrekende /admin-link toe te voegen. Bestaande beheerroutes blijven staan. Controleer op je host of de pagina in Studio mag laden. De lokale controle test geen hosting of GitHub-rechten.

## Optionele paginabouwer voor Astro
Heb je README-pageferry.md? Installeer eerst Pageferry. Voeg daarna de bestanden uit het Astro-pakket samen met je project. Behoud je eigen bestanden. Houd /pages/ vrij, gebruik een afsluitende slash en stel site in astro.config.mjs in. Voeg aan pageferry.json naast documents de volgende eigenschap toe.

    "builder": { "sections": ["hero", "text", "photo", "split", "quote", "action", "question", "divider"] }

Test de build en pas de opmaak aan. Meer hulp via https://pageferry.app/nl/guide/
