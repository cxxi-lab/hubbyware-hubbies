import { net, NetError } from '@cxxi-lab/hubbyware-sdk'
import type { Season, Title } from './store'

/**
 * TMDB (hubby.json "net" tmdb): films and series, in French first (server docs/plan-watchlist.md
 * D8), called from the device as the user, with their TMDB account (its connection: hubby.json
 * "connect" tmdb, approved once on TMDB's page). Anime stay AniList's (D2): TMDB's anime are left
 * out of its results.
 */

const LANGUAGE = 'fr-FR'
const IMAGES = 'https://image.tmdb.org/t/p'

export interface TmdbResult {
	id: number
	media_type: 'movie' | 'tv' | 'person'
	title?: string
	name?: string
	original_title?: string
	original_name?: string
	original_language?: string
	genre_ids?: number[]
	poster_path?: string | null
	release_date?: string
	first_air_date?: string
	popularity?: number
}

interface Genre { id: number, name: string }

export interface TmdbMovie {
	id: number
	title: string
	original_title: string
	overview: string
	poster_path: string | null
	backdrop_path: string | null
	release_date: string
	status: string
	genres: Genre[]
}

interface TmdbEpisodeRef { season_number: number, episode_number: number, air_date: string | null }

export interface TmdbSeries {
	id: number
	name: string
	original_name: string
	overview: string
	poster_path: string | null
	backdrop_path: string | null
	first_air_date: string
	status: string
	genres: Genre[]
	seasons: Array<{ id: number, season_number: number, name: string, episode_count: number, air_date: string | null }>
	last_episode_to_air: TmdbEpisodeRef | null
	next_episode_to_air: TmdbEpisodeRef | null
}

/** The user has no TMDB account connected yet (offer `connectTmdb`). */
export const notConnected = (err: unknown): boolean => err instanceof NetError && err.code === 'not_connected'

async function get<T>(path: string, query: Record<string, string | number | boolean> = {}): Promise<T> {
	const res = await net.fetch('tmdb', path, { query: { language: LANGUAGE, ...query }, headers: { accept: 'application/json' } })
	if (!res.ok) {
		const out = (() => { try { return res.json<{ status_message?: string }>() } catch { return {} as { status_message?: string } } })()
		throw new Error(out.status_message ?? `TMDB answered ${res.status}`)
	}
	return res.json<T>()
}

export const image = (path: string | null | undefined, size: 'w154' | 'w342' | 'w780'): string | null => path ? `${IMAGES}/${size}${path}` : null

const ANIMATION = 16
/** An anime as TMDB has it (AniList has it better, grouped by seasons). */
const isAnime = (r: Pick<TmdbResult, 'original_language' | 'genre_ids'>) => r.original_language === 'ja' && !!r.genre_ids?.includes(ANIMATION)

/** Films and series matching a text (no people, no anime). */
export async function searchTmdb(text: string): Promise<TmdbResult[]> {
	const out = await get<{ results: TmdbResult[] }>('/search/multi', { query: text, include_adult: false, page: 1 })
	return out.results.filter(r => (r.media_type === 'movie' || r.media_type === 'tv') && !isAnime(r))
}

const today = () => new Date().toISOString().slice(0, 10)
/** A day as a moment (its midnight, UTC): shown as a day, without a time. */
const dayAt = (date: string | null | undefined): string | null => date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : null
const yearOf = (date: string | null | undefined) => date ? Number(date.slice(0, 4)) || null : null

/** Its overview in French, else in English. */
async function overview(path: string, french: string): Promise<string> {
	if (french.trim()) return french
	try { return (await get<{ overview: string }>(path, { language: 'en-US' })).overview ?? '' }
	catch { return '' }
}

/** A film as Watchlist keeps it: one "season" of one episode (seen: the film). */
export async function tmdbMovie(id: number): Promise<Omit<Title, 'status'>> {
	const m = await get<TmdbMovie>(`/movie/${id}`)
	const out = !!m.release_date && m.release_date <= today()
	const season: Season = {
		id: 'movie',
		title: m.title,
		format: 'MOVIE',
		status: out ? 'FINISHED' : 'NOT_YET_RELEASED',
		episodes: 1,
		aired: out ? 1 : 0,
		startDate: m.release_date || null,
		nextEpisode: null,
		nextAiringAt: null
	}
	return {
		source: 'tmdb',
		sourceId: String(m.id),
		kind: 'movie',
		title: m.title,
		altTitle: m.original_title && m.original_title !== m.title ? m.original_title : null,
		poster: image(m.poster_path, 'w342'),
		banner: image(m.backdrop_path, 'w780'),
		color: null,
		format: 'MOVIE',
		year: yearOf(m.release_date),
		genres: m.genres.map(g => g.name).slice(0, 30),
		description: (await overview(`/movie/${id}`, m.overview)).slice(0, 20000),
		seasons: [season],
		nextAiringAt: out ? null : dayAt(m.release_date),
		refreshedAt: new Date().toISOString()
	}
}

/** A series as Watchlist keeps it: its seasons (no specials), what is out of each. */
export async function tmdbSeries(id: number): Promise<Omit<Title, 'status'>> {
	const tv = await get<TmdbSeries>(`/tv/${id}`)
	const last = tv.last_episode_to_air
	const next = tv.next_episode_to_air
	const ended = tv.status === 'Ended' || tv.status === 'Canceled'
	const list = tv.seasons.filter(s => s.season_number > 0).sort((a, b) => a.season_number - b.season_number).slice(0, 60)
	const seasons: Season[] = list.map(s => {
		const n = s.season_number
		const aired = !last ? 0 : n < last.season_number ? s.episode_count : n === last.season_number ? last.episode_number : 0
		const airing = !!next && next.season_number === n
		const status = aired === 0 ? 'NOT_YET_RELEASED'
			: airing || (!ended && aired < s.episode_count) ? 'RELEASING'
			: 'FINISHED'
		return {
			id: `s${n}`,
			title: list.length > 1 ? s.name || `Season ${n}` : tv.name,
			format: 'SERIES',
			status,
			episodes: s.episode_count || null,
			aired,
			startDate: s.air_date || null,
			nextEpisode: airing ? next!.episode_number : null,
			nextAiringAt: airing ? dayAt(next!.air_date) : null
		}
	})
	const upcoming = seasons.map(s => s.nextAiringAt ?? (s.status === 'NOT_YET_RELEASED' ? dayAt(s.startDate) : null))
		.filter((d): d is string => d !== null).sort()[0] ?? null
	return {
		source: 'tmdb',
		sourceId: String(tv.id),
		kind: 'series',
		title: tv.name,
		altTitle: tv.original_name && tv.original_name !== tv.name ? tv.original_name : null,
		poster: image(tv.poster_path, 'w342'),
		banner: image(tv.backdrop_path, 'w780'),
		color: null,
		format: 'SERIES',
		year: yearOf(tv.first_air_date),
		genres: tv.genres.map(g => g.name).slice(0, 30),
		description: (await overview(`/tv/${id}`, tv.overview)).slice(0, 20000),
		seasons,
		nextAiringAt: upcoming,
		refreshedAt: new Date().toISOString()
	}
}

/** TMDB's attribution, asked by its terms. */
export const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.'
