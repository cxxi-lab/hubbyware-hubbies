import { faClock, faLayerGroup, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { defineHubby } from '@cxxi-lab/hubbyware-sdk/frame'
import { UpNext } from './pages/UpNext'
import { Collection } from './pages/Collection'
import { Search } from './pages/Search'
import { AnimeWork, MovieWork, SeriesWork } from './pages/Work'
import './hubby.css'

// Watchlist (server docs/plan-watchlist.md): what you watched and what you will, episode by
// episode. Anime from AniList, films and series from TMDB (with the user's TMDB account), called
// from the device (hubby.json "net" and "connect"). Phone first: its three pages are the bottom bar's tabs.
export default defineHubby({
	pages: [
		{ path: '/', component: UpNext, title: 'Up next', icon: faClock, nav: { section: 'Up next' } },
		{ path: '/collection', component: Collection, title: 'Collection', icon: faLayerGroup, nav: { section: 'Collection' } },
		{ path: '/search', component: Search, title: 'Search', icon: faMagnifyingGlass, nav: { section: 'Search' } },
		{ path: '/anime/:id', component: AnimeWork, title: 'Anime' },
		{ path: '/movie/:id', component: MovieWork, title: 'Film' },
		{ path: '/tv/:id', component: SeriesWork, title: 'Series' }
	],
	navSections: { 'Up next': faClock, Collection: faLayerGroup, Search: faMagnifyingGlass }
})
