# Hubbyware hubby: Watchlist

What you watched and what you will: anime, films and series, followed episode by episode. An
official [Hubbyware](https://github.com/cxxi-lab/hubbyware-client) hubby (isolated, in its frame).

- `hubby.json`: its id, version, SDK range, the external APIs it calls (`net`: AniList's GraphQL
  API, TMDB's API, their image hosts, called from the device: server docs/plan-net.md) and its
  TMDB provider (`connect`: the user's TMDB account, approved once on TMDB's page)
- `models/`: `title` (a work and a snapshot of its seasons) and `progress` (one per episode seen)
- `index.tsx`: its pages (Up next, Collection, Search, a work's page)

Anime come from [AniList](https://anilist.co) (seasons grouped into one work through their
prequel/sequel relations); films and series from [TMDB](https://www.themoviedb.org), in French
first (server docs/plan-watchlist.md). This product uses the TMDB API but is not endorsed or
certified by TMDB.

TMDB's calls carry the user's own TMDB token (`{connection:tmdb}`), put in by the app; connecting
asks TMDB for a request token with the application's read token, a publisher secret set on the
server (`php bin/console app:hubby:secret watchlist tmdb`).

## Develop

```sh
npm install
npm run typecheck
npx hubby dev      # builds it into the development desktop's hubbies, again on each change
```
