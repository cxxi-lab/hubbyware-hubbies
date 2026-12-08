import { net } from '@cxxi-lab/hubbyware-sdk'

/**
 * AniList (GraphQL, no key: hubby.json "net" anilist), called from the device: its searches and
 * its anime, cached there (6 h). A work is a chain of seasons: AniList has one entry per season
 * (or cour), linked by PREQUEL / SEQUEL; Watchlist groups the series' ones into one work (server
 * docs/plan-watchlist.md D3). A film, an OVA or a special stays a work of its own.
 */

export interface AniDate { year: number | null, month: number | null, day: number | null }

export interface AniMedia {
	id: number
	title: { romaji: string | null, english: string | null, native: string | null }
	format: string | null
	status: string | null
	episodes: number | null
	seasonYear: number | null
	startDate: AniDate
	coverImage: { medium?: string | null, large: string | null, extraLarge?: string | null, color: string | null }
	bannerImage?: string | null
	description?: string | null
	genres?: string[]
	nextAiringEpisode: { episode: number, airingAt: number } | null
	relations?: { edges: Array<{ relationType: string, node: { id: number, type: string, format: string | null, episodes?: number | null } }> }
}

/** Formats that are seasons of a series (grouped); the others are works of their own. */
export const SERIES_FORMATS = ['TV', 'TV_SHORT', 'ONA']
const MAX_SEASONS = 40

async function query<T>(text: string, variables: Record<string, unknown>): Promise<T> {
	const res = await net.fetch('anilist', '/', { method: 'POST', headers: { accept: 'application/json' }, body: { query: text, variables } })
	const out = res.json<{ data?: T, errors?: Array<{ message: string }> }>()
	if (!res.ok || !out.data) throw new Error(out.errors?.[0]?.message ?? `AniList answered ${res.status}`)
	return out.data
}

const SEARCH = `query ($q: String) {
	Page(page: 1, perPage: 25) {
		media(search: $q, type: ANIME, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
			id title { romaji english native } format status episodes seasonYear
			startDate { year month day } coverImage { medium large color } nextAiringEpisode { episode airingAt }
		}
	}
}`

export async function searchAnime(text: string): Promise<AniMedia[]> {
	const data = await query<{ Page: { media: AniMedia[] } }>(SEARCH, { q: text })
	return data.Page.media
}

const MEDIA = `query ($id: Int) {
	Media(id: $id, type: ANIME) {
		id title { romaji english native } format status episodes seasonYear
		startDate { year month day } coverImage { large extraLarge color } bannerImage
		description(asHtml: false) genres nextAiringEpisode { episode airingAt }
		relations { edges { relationType(version: 2) node { id type format episodes } } }
	}
}`

export async function anime(id: number): Promise<AniMedia> {
	return (await query<{ Media: AniMedia }>(MEDIA, { id })).Media
}

const isSeries = (format: string | null | undefined) => SERIES_FORMATS.includes(format ?? '')

function related(m: AniMedia, relation: 'PREQUEL' | 'SEQUEL', skip: Set<number>): number | null {
	// a one-shot (one episode, like One Piece's MONSTERS, its "prequel") is not a season
	const edge = m.relations?.edges.find(e => e.relationType === relation && e.node.type === 'ANIME' && isSeries(e.node.format) && e.node.episodes !== 1 && !skip.has(e.node.id))
	return edge?.node.id ?? null
}

/**
 * A work's seasons, first to last, from any of them: back along its prequels, then forward along
 * its sequels (series formats only). A film or an OVA: itself.
 */
export async function franchise(id: number): Promise<AniMedia[]> {
	let first = await anime(id)
	if (!isSeries(first.format)) return [first]
	const seen = new Set([first.id])
	for (let i = 0; i < MAX_SEASONS; i++) {
		const before = related(first, 'PREQUEL', seen)
		if (before === null) break
		first = await anime(before)
		seen.add(first.id)
	}
	const seasons = [first]
	const chained = new Set([first.id])
	for (let i = 0; i < MAX_SEASONS; i++) {
		const after = related(seasons[seasons.length - 1], 'SEQUEL', chained)
		if (after === null) break
		const next = await anime(after)
		chained.add(next.id)
		seasons.push(next)
	}
	return seasons
}

/** The episodes out (aired) of a season, as far as AniList knows. */
export function airedOf(m: Pick<AniMedia, 'status' | 'episodes' | 'nextAiringEpisode'>): number {
	if (m.status === 'NOT_YET_RELEASED') return 0
	if (m.nextAiringEpisode) return Math.max(0, m.nextAiringEpisode.episode - 1)
	return m.episodes ?? 0
}

export const titleOf = (m: AniMedia): string => m.title.english || m.title.romaji || m.title.native || `#${m.id}`

export function dateOf(d: AniDate | null | undefined): string | null {
	if (!d?.year) return null
	return [d.year, d.month, d.day].filter((v): v is number => v !== null).map((v, i) => i ? String(v).padStart(2, '0') : String(v)).join('-')
}

/** Its text as plain text (AniList's descriptions carry a few HTML tags). */
export function plainText(html: string | null | undefined): string {
	if (!html) return ''
	return html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#039;/g, '\'').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
}

const FORMATS: Record<string, string> = { TV: 'TV', TV_SHORT: 'TV short', ONA: 'ONA', OVA: 'OVA', MOVIE: 'Film', SERIES: 'Series', SPECIAL: 'Special', MUSIC: 'Music' }
export const formatLabel = (format: string | null | undefined): string => FORMATS[format ?? ''] ?? (format ?? '')

const STATUSES: Record<string, string> = { RELEASING: 'Airing', FINISHED: 'Finished', NOT_YET_RELEASED: 'Not yet released', CANCELLED: 'Cancelled', HIATUS: 'On hiatus' }
export const airingLabel = (status: string | null | undefined): string => STATUSES[status ?? ''] ?? ''
