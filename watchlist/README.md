# Hubbyware hubby: Watchlist

What you watched and what you will: anime, films and series, followed episode by episode. An
official [Hubbyware](https://github.com/cxxi-lab/hubbyware-client) hubby (isolated, in its frame).

- `hubby.json`: its id, version, SDK range, and the external APIs it calls (`net`): AniList's
  GraphQL API and its image host, called from the device (server docs/plan-net.md)
- `models/`: `title` (a work and a snapshot of its seasons) and `progress` (one per episode seen)
- `index.tsx`: its pages (Up next, Collection, Search, a work's page)

Anime come from [AniList](https://anilist.co) (seasons grouped into one work through their
prequel/sequel relations); films and series come with TMDB (server docs/plan-watchlist.md).

## Develop

```sh
npm install
npm run typecheck
npx hubby dev      # builds it into the development desktop's hubbies, again on each change
```
