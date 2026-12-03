import { useEffect, useState } from 'react'
import { collection } from '@cxxi-lab/hubbyware-sdk'
import { airedOf, dateOf, franchise, plainText, titleOf, type AniMedia } from './anilist'
import { tmdbMovie, tmdbSeries } from './tmdb'

/**
 * The user's watchlist: its works (`title`) and the episodes seen (`progress`, one per episode:
 * server docs/plan-watchlist.md D5), kept on the device and synced. A work keeps a snapshot of its
 * seasons, refreshed from its source; its status moves by itself as episodes are seen (D6).
 */

export type WatchStatus = 'planned' | 'watching' | 'completed' | 'paused' | 'dropped'

export const STATUSES: Array<{ id: WatchStatus, label: string }> = [
	{ id: 'watching', label: 'Watching' },
	{ id: 'planned', label: 'Planned' },
	{ id: 'completed', label: 'Completed' },
	{ id: 'paused', label: 'Paused' },
	{ id: 'dropped', label: 'Dropped' }
]

export interface Season {
	id: string
	title: string
	format: string | null
	status: string | null
	/** its episodes, when known */
	episodes: number | null
	/** out already */
	aired: number
	startDate: string | null
	nextEpisode: number | null
	nextAiringAt: string | null
}

export interface Title {
	source: 'anilist' | 'tmdb'
	sourceId: string
	kind: 'anime' | 'movie' | 'series'
	status: WatchStatus
	title: string
	altTitle?: string | null
	poster?: string | null
	banner?: string | null
	color?: string | null
	format?: string | null
	year?: number | null
	genres?: string[]
	description?: string | null
	seasons: Season[]
	nextAiringAt?: string | null
	refreshedAt?: string | null
}

export interface Progress {
	titleId: string
	season: string
	episode: number
	watchedAt: string
}

export const titles = collection<Title>('title')
export const progress = collection<Progress>('progress')

export type TitleDoc = Awaited<ReturnType<typeof titles.get>>
export type ProgressDoc = Awaited<ReturnType<typeof progress.get>>

// --- from AniList ---

function season(m: AniMedia, index: number, count: number): Season {
	const next = m.nextAiringEpisode
	return {
		id: String(m.id),
		title: count > 1 ? `${index + 1}. ${titleOf(m)}` : titleOf(m),
		format: m.format,
		status: m.status,
		episodes: m.episodes,
		aired: airedOf(m),
		startDate: dateOf(m.startDate),
		nextEpisode: next?.episode ?? null,
		nextAiringAt: next ? new Date(next.airingAt * 1000).toISOString() : null
	}
}

/** A work as Watchlist keeps it, from its seasons at AniList (first to last). */
export function workFromAniList(seasons: AniMedia[]): Omit<Title, 'status'> {
	const first = seasons[0]
	// its face: the latest season out (an announced one's key visual often spoils or isn't final)
	const last = [...seasons].reverse().find(m => m.status !== 'NOT_YET_RELEASED') ?? seasons[seasons.length - 1]
	const list = seasons.map((m, i) => season(m, i, seasons.length))
	const upcoming = list.map(s => s.nextAiringAt ?? (s.status === 'NOT_YET_RELEASED' && s.startDate && s.startDate.length === 10 ? new Date(`${s.startDate}T00:00:00Z`).toISOString() : null))
		.filter((d): d is string => d !== null).sort()[0] ?? null
	return {
		source: 'anilist',
		sourceId: String(first.id),
		kind: 'anime',
		title: titleOf(first),
		altTitle: first.title.romaji && first.title.romaji !== titleOf(first) ? first.title.romaji : null,
		poster: last.coverImage.extraLarge ?? last.coverImage.large ?? first.coverImage.large,
		banner: last.bannerImage ?? first.bannerImage ?? null,
		color: last.coverImage.color ?? first.coverImage.color,
		format: first.format,
		year: first.seasonYear ?? first.startDate.year,
		genres: [...new Set(seasons.flatMap(m => m.genres ?? []))].slice(0, 30),
		description: plainText(first.description).slice(0, 20000),
		seasons: list,
		nextAiringAt: upcoming,
		refreshedAt: new Date().toISOString()
	}
}

/** The work an AniList entry belongs to (its seasons fetched: cached on the device). */
export async function aniListWork(id: number): Promise<Omit<Title, 'status'>> {
	return workFromAniList(await franchise(id))
}

export type Kind = Title['kind']

/** A work fetched from its source: an anime by any of its seasons at AniList, a film or a series at TMDB. */
export function fetchWork(kind: Kind, id: number): Promise<Omit<Title, 'status'>> {
	return kind === 'anime' ? aniListWork(id) : kind === 'movie' ? tmdbMovie(id) : tmdbSeries(id)
}

/** Its page in the hubby. */
export const workPath = (t: Pick<Title, 'kind' | 'sourceId'>): string => `/${t.kind === 'anime' ? 'anime' : t.kind === 'movie' ? 'movie' : 'tv'}/${t.sourceId}`

/** The work kept for a source entry (an anime by any of its seasons). */
export function keptFor(all: TitleDoc[] | null, kind: Kind, id: string): TitleDoc | null {
	return all?.find(t => t.kind === kind && (t.sourceId === id || (kind === 'anime' && t.seasons.some(s => s.id === id)))) ?? null
}

// --- reading ---

/** The works kept, live (each change here, in another window or on another device). */
export function useTitles(): TitleDoc[] | null {
	const [list, setList] = useState<TitleDoc[] | null>(null)
	useEffect(() => {
		let live = true
		const load = () => titles.findAll({ sort: '-_updatedAt' }).then(all => { if (live) setList(all) }, () => { if (live) setList([]) })
		load()
		const off = titles.onChange(load)
		return () => { live = false; off() }
	}, [])
	return list
}

/** The episodes seen, live: all, or one work's. */
export function useProgress(titleId?: string | null): ProgressDoc[] | null {
	const [list, setList] = useState<ProgressDoc[] | null>(null)
	useEffect(() => {
		if (titleId === null) { setList([]); return }
		setList(null)
		let live = true
		const load = () => progress.findAll(titleId ? { filter: { titleId } } : {}).then(all => { if (live) setList(all) }, () => { if (live) setList([]) })
		load()
		const off = progress.onChange(load)
		return () => { live = false; off() }
	}, [titleId])
	return list
}

export const episodeKey = (season: string, episode: number) => `${season}#${episode}`

/** The episodes seen of a work, by `season#episode`. */
export function seenSet(list: ProgressDoc[] | null, titleId: string): Set<string> {
	return new Set((list ?? []).filter(p => p.titleId === titleId).map(p => episodeKey(p.season, p.episode)))
}

export interface Next {
	season: Season
	seasonNumber: number
	episode: number
}

/** Its next episode to watch: the first one out it hasn't seen (null: none out). */
export function nextEpisode(title: Title, seen: Set<string>): Next | null {
	for (const [i, s] of title.seasons.entries()) {
		for (let e = 1; e <= s.aired; e++) {
			if (!seen.has(episodeKey(s.id, e))) return { season: s, seasonNumber: i + 1, episode: e }
		}
	}
	return null
}

/** Every episode of it is out and seen. */
function allSeen(title: Title, seen: Set<string>): boolean {
	if (!title.seasons.length) return false
	return title.seasons.every(s => s.status === 'FINISHED' && (s.episodes ?? s.aired) > 0
		&& Array.from({ length: s.episodes ?? s.aired }, (_, i) => i + 1).every(e => seen.has(episodeKey(s.id, e))))
}

// --- writing ---

/** Adds a work (or gives the one already kept). */
export async function addTitle(work: Omit<Title, 'status'>, status: WatchStatus = 'planned'): Promise<TitleDoc> {
	// (a film and a series may share an id at TMDB)
	const existing = (await titles.findAll({ filter: { sourceId: work.sourceId } })).find(t => t.source === work.source && t.kind === work.kind)
	if (existing) return existing
	return titles.create({ ...work, status })
}

export async function setStatus(title: TitleDoc, status: WatchStatus): Promise<void> {
	await titles.update(title.id, { status })
}

export async function removeTitle(title: TitleDoc): Promise<void> {
	await titles.remove(title.id)
}

/** Its status after the episodes seen changed (D6): started, finished. Paused/dropped stay. */
async function settle(title: TitleDoc): Promise<void> {
	const seen = seenSet(await progress.findAll({ filter: { titleId: title.id } }), title.id)
	const current = await titles.get(title.id)
	let status = current.status
	if (allSeen(current, seen)) status = 'completed'
	else if (seen.size > 0 && (status === 'planned' || status === 'completed')) status = 'watching'
	if (status !== current.status) await titles.update(title.id, { status })
}

/** Marks an episode seen or not. */
export async function setSeen(title: TitleDoc, season: string, episode: number, seen: boolean): Promise<void> {
	const found = (await progress.findAll({ filter: { titleId: title.id } })).filter(p => p.season === season && p.episode === episode)
	if (seen && !found.length) await progress.create({ titleId: title.id, season, episode, watchedAt: new Date().toISOString() })
	if (!seen && found.length) await progress.batch(found.map(p => ({ op: 'delete' as const, id: p.id })))
	await settle(title)
}

/**
 * Seen up to an episode (included): every episode before it, this season and the ones before,
 * marked seen.
 */
export async function seenUpTo(title: TitleDoc, seasonId: string, episode: number): Promise<void> {
	const done = seenSet(await progress.findAll({ filter: { titleId: title.id } }), title.id)
	const now = new Date().toISOString()
	const ops: Array<{ op: 'create', data: Partial<Progress> }> = []
	for (const s of title.seasons) {
		const last = s.id === seasonId ? episode : Math.max(s.aired, s.episodes ?? 0)
		for (let e = 1; e <= last; e++) if (!done.has(episodeKey(s.id, e))) ops.push({ op: 'create', data: { titleId: title.id, season: s.id, episode: e, watchedAt: now } })
		if (s.id === seasonId) break
	}
	for (let i = 0; i < ops.length; i += 100) await progress.batch(ops.slice(i, i + 100))
	await settle(title)
}

/** A season seen entirely, or not at all. */
export async function setSeasonSeen(title: TitleDoc, season: Season, seen: boolean): Promise<void> {
	const mine = (await progress.findAll({ filter: { titleId: title.id } })).filter(p => p.season === season.id)
	if (!seen) {
		for (let i = 0; i < mine.length; i += 100) await progress.batch(mine.slice(i, i + 100).map(p => ({ op: 'delete' as const, id: p.id })))
	}
	else {
		const done = new Set(mine.map(p => p.episode))
		const now = new Date().toISOString()
		const ops = Array.from({ length: season.aired }, (_, i) => i + 1).filter(e => !done.has(e))
			.map(e => ({ op: 'create' as const, data: { titleId: title.id, season: season.id, episode: e, watchedAt: now } }))
		for (let i = 0; i < ops.length; i += 100) await progress.batch(ops.slice(i, i + 100))
	}
	await settle(title)
}

const HOUR = 3600_000

/** Whether its snapshot is worth fetching again: old, or an episode it waited for is out. */
export function stale(title: Title, now = Date.now()): boolean {
	const refreshed = title.refreshedAt ? Date.parse(title.refreshedAt) : 0
	if (title.nextAiringAt && Date.parse(title.nextAiringAt) < now && refreshed < Date.parse(title.nextAiringAt)) return true
	const age = now - refreshed
	return title.status === 'watching' || title.status === 'planned' ? age > 24 * HOUR : age > 14 * 24 * HOUR
}

/** Its seasons fetched again from its source (a new season, new episodes out). */
export async function refreshTitle(title: TitleDoc): Promise<void> {
	const work = await fetchWork(title.kind, Number(title.sourceId))
	const { sourceId: _id, source: _source, kind: _kind, ...fresh } = work
	await titles.update(title.id, fresh)
	await settle(title)
}

let refreshing: Promise<void> | null = null

/** The stale works fetched again, one after the other (their sources' rates). */
export function refreshStale(list: TitleDoc[]): Promise<void> {
	refreshing ??= (async () => {
		for (const t of list.filter(t => stale(t))) {
			try { await refreshTitle(t) }
			catch (err) { console.warn('[watchlist] not refreshed', t.title, err) }
		}
	})().finally(() => { refreshing = null })
	return refreshing
}
