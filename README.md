# Barça Watch

Web app in italiano per seguire la prima squadra maschile del FC Barcelona. Il sito raccoglie calendario, risultati, classifiche, statistiche e notizie della stagione corrente.

## Avvio in locale

Con Python 3.11 o successivo, eseguire `python -m http.server 8787 --directory site` dalla radice e aprire `http://localhost:8787`. Il repository contiene già i file pubblicati in `site/data`. Per aggiornarli, eseguire `python scripts/refresh.py` con accesso a Internet. Su Windows, se manca il database dei fusi orari IANA, installare `tzdata` con `python -m pip install tzdata`.

## Dati e frequenza

- Il [sito del FC Barcelona](https://www.fcbarcelona.com/en/football/first-team/schedule) fornisce calendario e risultati. Il [sito LALIGA](https://www.laliga.com/laliga-easports/clasificacion) fornisce classifica e fasce UEFA e di retrocessione. La rassegna delle ultime notizie usa il [feed italiano di Google News](https://news.google.com/search?q=FC%20Barcellona%20calcio&hl=it&gl=IT&ceid=IT%3Ait), filtrato per squadra e testata. Ogni titolo apre la fonte originale tramite il suo link Google News.
- I [tabellini ESPN del FC Barcelona](https://www.espn.com/soccer/team/results/_/id/83/barcelona) forniscono classifica della fase campionato Champions, marcatori e statistiche di squadra e individuali. I conteggi dei gol indicano la copertura delle partite.
- I [tabellini UEFA](https://www.uefa.com/uefachampionsleague/clubs/50080--barcelona/matches/) forniscono la distanza totale della squadra per le partite di Champions in cui UEFA la pubblica. Per la Liga, [Beyond Stats](https://www.laliga.com/beyondstats) pubblica approfondimenti sul tracking. La web app mostra i chilometri quando dispone del dato verificabile della singola partita.
- GitHub Actions aggiorna i dati ogni giorno alle 05:17 UTC, salva gli ultimi dati disponibili e pubblica il sito su GitHub Pages. Il flusso si può avviare anche dalla scheda Actions. Le fonti pubbliche non richiedono chiavi API. Se una fonte temporaneamente non risponde, l’aggiornamento conserva i dati precedenti della stessa stagione.
- Gli orari sono visualizzati nel fuso `Europe/Rome`. Il download della singola partita crea un evento per Google Calendar, Apple Calendar o Outlook. L’abbonamento via URL a `site/data/barca.ics` si aggiorna secondo la frequenza di sincronizzazione del servizio calendario. La durata evento è impostata a due ore e l’esportazione include solo partite con orario disponibile.

Il progetto è indipendente dal FC Barcelona. La copertina dello stadio è stata generata con ImageGen.

Prompt della copertina, salvata in `site/assets/stadio.webp`.

> Wide panoramic photorealistic editorial sports photography for an Italian FC Barcelona fan dashboard. View from the back of a football stand at night, a few silhouetted supporters and large blaugrana striped flags on the far right, a vast floodlit football stadium and technical grain. Strong hot magenta and cobalt lighting, moody ink navy, bright white floodlight from upper right, immersive cinematic atmosphere as kick-off approaches. Keep the leftmost half mostly dark and low contrast for overlaid UI text, keep major stadium and flags on right. No legible text, no signage, no official logos, no watermark. Landscape photograph.

Prompt della bandiera animata nel titolo, generata con ImageGen e salvata in `site/assets/bandiera.webp`.

> Photorealistic macro textile background for the interior of huge bold letters on a dark FC Barcelona football fan website. Wide horizontal image filled edge to edge with a single beautiful, gently billowing blaugrana supporter flag, alternating exactly four broad vertical panels in electric royal cobalt blue and vivid deep garnet crimson, blue-red-blue-red. Looking straight at the fabric, entire frame is fabric, with gently diagonal shallow ripples, realistic micro-woven silk fibers and distinct silky highlights as it waves under a spotlight. Slight bright coral reflections on the red and luminous clear cobalt highlights on the blue so the material remains legible at a distance. Keep most of the flag in bright midtones, no black parts. The stripe pattern must remain strong at small scale. No lettering, no words, no symbols, no crests, no logos, no poles, no scenery or borders. Landscape 3:1 composition.
