# Barça Watch

Web app in italiano per seguire la prima squadra maschile del FC Barcelona. Il sito raccoglie calendario, risultati, classifiche, statistiche e notizie della stagione corrente.

## Avvio in locale

Con Python 3.11 o successivo, eseguire `python -m http.server 8787 --directory site` dalla radice e aprire `http://localhost:8787`. Il repository contiene già i file pubblicati in `site/data`. Per aggiornarli, eseguire `python scripts/refresh.py` con accesso a Internet. Su Windows, se manca il database dei fusi orari IANA, installare `tzdata` con `python -m pip install tzdata`.

## Dati e frequenza

- Il [sito del FC Barcelona](https://www.fcbarcelona.com/en/football/first-team/schedule) fornisce calendario e risultati. Il [sito LALIGA](https://www.laliga.com/laliga-easports/clasificacion) fornisce classifica e fasce UEFA e di retrocessione. La rassegna delle ultime notizie usa il [feed italiano di Google News](https://news.google.com/search?q=FC%20Barcellona%20calcio&hl=it&gl=IT&ceid=IT%3Ait), filtrato per squadra e testata. Ogni titolo apre la fonte originale tramite il suo link Google News.
- I [tabellini ESPN del FC Barcelona](https://www.espn.com/soccer/team/results/_/id/83/barcelona) forniscono classifica della fase campionato Champions, marcatori e statistiche. Quando il minutaggio ufficiale manca, la web app lo stima da formazioni, sostituzioni ed espulsioni, escludendo il recupero.
- I [tabellini UEFA](https://www.uefa.com/uefachampionsleague/clubs/50080--barcelona/matches/) forniscono i minuti ufficiali e i chilometri dei giocatori, oltre alla distanza totale del Barça, nelle gare di Champions coperte. I chilometri sono mostrati solo se la fonte pubblica il dato della singola partita.
- GitHub Actions aggiorna i dati ogni giorno alle 05:17 UTC, salva gli ultimi dati disponibili e pubblica il sito su GitHub Pages. Il flusso si può avviare anche dalla scheda Actions. Le fonti pubbliche non richiedono chiavi API. Se una fonte temporaneamente non risponde, l’aggiornamento conserva i dati precedenti della stessa stagione.
- Gli orari sono visualizzati nel fuso `Europe/Rome`. Il download della singola partita crea un evento per Google Calendar, Apple Calendar o Outlook. L’abbonamento via URL a `site/data/barca.ics` si aggiorna secondo la frequenza di sincronizzazione del servizio calendario. La durata evento è impostata a due ore e l’esportazione include solo partite con orario disponibile.

Il progetto è indipendente dal FC Barcelona. Le icone Home usano lo stemma dal [manifest ufficiale del club](https://www.fcbarcelona.com/resources/v14.1.7-9526/manifest.json).

Prompt originale della copertina generata con ImageGen.

> Wide panoramic photorealistic editorial sports photography for an Italian FC Barcelona fan dashboard. View from the back of a football stand at night, a few silhouetted supporters and large blaugrana striped flags on the far right, a vast floodlit football stadium and technical grain. Strong hot magenta and cobalt lighting, moody ink navy, bright white floodlight from upper right, immersive cinematic atmosphere as kick-off approaches. Keep the leftmost half mostly dark and low contrast for overlaid UI text, keep major stadium and flags on right. No legible text, no signage, no official logos, no watermark. Landscape photograph.

Prompt della modifica, salvata in `site/assets/stadio-notturno.webp`.

> Edit the supplied wide panoramic football stadium photograph with one specific change: remove all the striped supporter flags, loose cloth banners, and flag poles on the right edge completely. Fill their former areas with a natural continuation of the same stadium roof, floodlights, haze, crowded tiers, and foreground spectator silhouettes as appropriate. Preserve the exact viewpoint, the panoramic roughly 2:1 composition, the football pitch and goal placement, dark negative space across the left half, realistic sports photography, and the existing muted navy, cobalt, and magenta stadium lighting. Keep the left half dark for a white and gold headline overlay. No flags anywhere, no new signage, no lettering, no crests, no watermarks.
