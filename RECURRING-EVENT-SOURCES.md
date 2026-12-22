# Recurring Event Sources

Use these links to research the curated events in `src/data/veedel-events.ts` each year. Source listings change regularly, so dates must be rechecked annually.

## Christmas Markets

- [All Cologne Christmas Markets](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/)
- [Christmas Markets in Cologne's Districts](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmaerkte-koelner-stadtteile/)
- Individual markets, where dedicated detail pages are available:
  - [Christmas Market at Cologne Cathedral](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-am-koelner-dom/)
  - [Old Town Christmas Market / Heinzels Winter Fair](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-altstadt/)
  - [Neumarkt](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-neumarkt/)
  - [Rudolfplatz](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-rudolfplatz/)
  - [Harbor Christmas Market](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/hafen-weihnachtsmarkt/)
  - [Heavenue Cologne](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/heavenue-cologne/)
  - [Santa's Christmas Market in MediaPark](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/santas-weihnachtsmarkt-im-mediapark/)
  - [Chlodwigplatz](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-chlodwigplatz/)
  - [Stadtgarten](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-stadtgarten/)
  - [Köln-West](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-koeln-west/)
  - [Wachsfabrik (Wax Factory)](https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmarkt-in-der-wachsfabrik/)

## Carnival

- [Carnival in Cologne](https://www.koeln.de/karneval/)
- [Women's Carnival Day (Weiberfastnacht)](https://www.koeln.de/karneval/weiberfastnacht-koeln/)
- [Rose Monday Parade](https://www.koeln.de/karneval/rosenmontagszug-koeln/)
- [Violet Tuesday (Veilchendienstag)](https://www.koeln.de/karneval/veilchendienstag-koeln/)
- [School and Veedel Parades](https://www.koeln.de/karneval/umzuege/schull-und-veedelszoech-koeln/)
- [Veedel parades on Sunday](https://www.koeln.de/karneval/umzuege/ll/karnevalszuege-veedelszuege/karnevalszuege-stadtteile-sonntag/)
- [Veedel parades on Tuesday](https://www.koeln.de/karneval/umzuege/ll/karnevalszuege-veedelszuege/karnevalszuege-stadtteile-dienstag/)
- [Carnival season dates from the City of Cologne](https://www.stadt-koeln.de/leben-in-koeln/freizeit-natur-sport/karneval/termine-der-karnevalssession)
- [Friends of the Zollstock Tuesday Parade](https://freundedeszollstockerdienstagszugs.de/)

## Street and City Festivals

- [Street and City Festivals in Cologne](https://www.koeln.de/veranstaltungen/strassenfeste-stadtfeste-koeln/)
- Use the annual overview for dates and neighborhoods, and the linked detail pages to confirm individual venues.

## Courtyard Flea Markets

- [Cologne Courtyard Flea Market Dates](https://www.koeln.de/flohmaerkte/das-sind-die-termine-der-hofflohmaerkte-in-koeln/)

## Other Local Events

- [Geisterzug organizer](https://www.geisterzug.de/geisterzug/) (check the current year's date and neighborhoods; the page may still show the previous parade). List Geisterzug under Veranstaltungen, not Karneval.

## KölnTag

- [KölnTag program at the municipal museums](https://www.museen.koeln/besuchen/programm/koelntag)

## Annual Update Workflow

1. Start with the overview pages above and find current dates for the new event year. Previous entries do not confirm dates for a new year.
2. Confirm dates and venues using the event detail page or organizer's website whenever possible. Do not enter unconfirmed dates as final.
3. Check neighborhood names against `src/data/veedel-boundaries.json`. For events on a neighborhood boundary, include the neighborhoods that actually border the venue; the existing 250 m boundary matching also remains in effect. The events card only shows events from other neighborhoods when their venue coordinates are known and within 1.5 km of the selected location.
4. Link the source in `src/data/veedel-events.ts` and set `verifiedAt` to the date it was checked. Set `endDate` for multi-day events so they remain visible while in progress. For separate weekends, create one entry for each continuous date range.
5. Do not add parade routes to the visible event description; link to the source for route information.
6. Run the Veedel matching and date-range tests, then run the build and `git diff --check`.
