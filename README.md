# Boxdletter

Guess the movie from a real Letterboxd review.

## Run it

Needs Node 18 or newer. There are no packages to install.

```sh
npm start      # http://localhost:3000
npm test
```

## How to play

| Outcome | Points |
| --- | --- |
| Guessed from the review alone | 10 |
| Guessed after the year hint | 8 |
| Guessed after the blurred poster | 5 |
| Gave up | 0 |

You get three guesses per film. A third wrong one gives up for you.

**Daily** gives five films, the same all day. **Unlimited** keeps going.

## Genres

Unlimited can be limited to one genre. The films for each are listed in
`genres.json`, and their reviews are read from each film's Letterboxd page when
first needed. They never appear in Daily. The TV genre only holds series that
Letterboxd lists, mostly miniseries.

## Rooms

A host creates a room and shares its 5-character code or invite link. Any number
of players can join and add as many movies as they like. Write a clue, or leave it
empty and a review is taken from the pool or the film's Letterboxd page. You
sit out the round for your own movie. Rooms are kept in memory, so restarting the
server ends them, and the app must run as a single instance.

## Where reviews come from

The server reads the public RSS feeds of the members listed in `reviewers.json`
and saves what it sees in `data/`, so the pool grows over time. Each feed only
holds recent activity. Spoiler-flagged reviews are skipped and titles are blanked.
Reviews belong to their authors. This project is not affiliated with Letterboxd.

## Adding reviewers

Add a member's username to `reviewers.json` and restart the server.

## Deploy on Render

In Render choose **New > Blueprint** and pick this repository. `render.yaml`
holds the settings. The daily set changes at midnight in the `TZ` time zone.
Free services sleep when idle, so the first visit afterwards is slow.

## Which reviews get picked

Short, jokey reviews are preferred (see `lib/wit.js`). Longer ones only appear
when there are not enough of those.

Film titles for autocomplete (`public/films.json`) come from Wikidata (CC0).
