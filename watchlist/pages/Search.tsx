import { useEffect, useState } from 'react'
import { errorMessage, nav } from '@cxxi-lab/hubbyware-sdk'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { airingLabel, formatLabel, searchAnime, titleOf } from '../lib/anilist'
import { image, notConnected, searchTmdb, TMDB_NOTICE } from '../lib/tmdb'
import { keptFor, useTitles, workPath, type Kind } from '../lib/store'
import { Empty, Poster, statusLabel } from '../components/common'
import { TmdbConnect } from '../components/TmdbConnect'

interface Result {
	key: string
	kind: Kind
	id: string
	title: string
	poster: string | null
	color: string | null
	meta: string
}

const KINDS: Array<{ id: Kind | 'all', label: string }> = [{ id: 'all', label: 'Everything' }, { id: 'series', label: 'Series' }, { id: 'movie', label: 'Films' }, { id: 'anime', label: 'Anime' }]

/** One list from two: TMDB's and AniList's, taken in turns (each is ranked already). */
function interleave(a: Result[], b: Result[]): Result[] {
	const out: Result[] = []
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		if (i < a.length) out.push(a[i])
		if (i < b.length) out.push(b[i])
	}
	return out
}

/**
 * Search: films and series at TMDB, anime at AniList (server docs/plan-watchlist.md D2), mixed, with
 * a filter. A result opens its page. Without a TMDB account connected, anime only and a card to
 * connect one.
 */
export function Search() {
	const [text, setText] = useState('')
	const [kind, setKind] = useState<Kind | 'all'>('all')
	const [anime, setAnime] = useState<Result[] | null>(null)
	const [tmdb, setTmdb] = useState<Result[] | null>(null)
	const [tmdbMissing, setTmdbMissing] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)
	const [attempt, setAttempt] = useState(0)
	const kept = useTitles()

	useEffect(() => {
		const q = text.trim()
		if (q.length < 2) { setAnime(null); setTmdb(null); setError(null); return }
		let live = true
		const timer = setTimeout(() => {
			setLoading(true)
			const fromAniList = searchAnime(q).then(list => {
				if (live) setAnime(list.map(m => ({
					key: `anime-${m.id}`, kind: 'anime' as const, id: String(m.id), title: titleOf(m),
					poster: m.coverImage.medium ?? m.coverImage.large, color: m.coverImage.color,
					meta: ['Anime', formatLabel(m.format), m.seasonYear ?? m.startDate.year, m.episodes ? `${m.episodes} ep.` : null, airingLabel(m.status)].filter(Boolean).join(' · ')
				})))
			})
			const fromTmdb = searchTmdb(q).then(list => {
				if (!live) return
				setTmdbMissing(false)
				setTmdb(list.map(r => {
					const movie = r.media_type === 'movie'
					const date = movie ? r.release_date : r.first_air_date
					return {
						key: `${r.media_type}-${r.id}`, kind: movie ? 'movie' as const : 'series' as const, id: String(r.id),
						title: (movie ? r.title : r.name) ?? `#${r.id}`, poster: image(r.poster_path, 'w154'), color: null,
						meta: [movie ? 'Film' : 'Series', date ? date.slice(0, 4) : null].filter(Boolean).join(' · ')
					}
				}))
			}, err => {
				if (!live) return
				setTmdb([])
				if (notConnected(err)) setTmdbMissing(true)
				else throw err
			})
			Promise.allSettled([fromAniList, fromTmdb]).then(results => {
				if (!live) return
				const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
				setError(failed ? errorMessage(failed.reason) : null)
				setLoading(false)
			})
		}, 400)
		return () => { live = false; clearTimeout(timer) }
	}, [text, attempt])

	const all = anime || tmdb ? interleave(tmdb ?? [], anime ?? []) : null
	const shown = all && (kind === 'all' ? all : all.filter(r => r.kind === kind))

	return (
		<div className="flex flex-col gap-3 p-3 sm:p-5 max-w-3xl mx-auto w-full">
			<label className="flex items-center gap-2 rounded-lg border border-steel-600 bg-steel-900 px-3 focus-within:border-primary-500">
				<FontAwesomeIcon icon={faMagnifyingGlass} className="text-steel-400" />
				<input
					autoFocus
					value={text}
					onChange={e => setText(e.target.value)}
					placeholder="Search a film, a series, an anime"
					className="flex-1 min-w-0 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-steel-500"
				/>
				{loading && <span className="text-xs text-steel-500">…</span>}
			</label>
			<div className="flex gap-1.5">
				{KINDS.map(k => (
					<button key={k.id} type="button" onClick={() => setKind(k.id)} className={`px-3 py-1.5 rounded-full text-xs border ${kind === k.id ? 'bg-primary-500 border-primary-500 text-white' : 'border-steel-600 text-steel-300'}`}>{k.label}</button>
				))}
			</div>
			{tmdbMissing && kind !== 'anime' && <TmdbConnect onConnected={() => setAttempt(a => a + 1)} />}
			{error && <p className="m-0 text-sm text-red-300">{error}</p>}
			{shown && !shown.length && !loading && <Empty>Nothing found.</Empty>}
			<ul className="m-0 p-0 list-none flex flex-col gap-1">
				{shown?.map(r => {
					const mine = keptFor(kept, r.kind, r.id)
					return (
						<li key={r.key}>
							<button type="button" onClick={() => nav.navigate(workPath({ kind: r.kind, sourceId: r.id }))} className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-steel-800 active:bg-steel-800">
								<Poster url={r.poster} color={r.color} className="w-12 h-[4.25rem]" />
								<span className="flex-1 min-w-0">
									<span className="block truncate text-sm text-white">{r.title}</span>
									<span className="block truncate text-xs text-steel-400">{r.meta}</span>
								</span>
								{mine && (
									<span className="shrink-0 flex items-center gap-1 text-[11px] text-primary-300">
										<FontAwesomeIcon icon={faCheck} /> {statusLabel(mine.status)}
									</span>
								)}
							</button>
						</li>
					)
				})}
			</ul>
			{!!tmdb?.length && <p className="m-0 text-[11px] text-steel-500">Films and series from TMDB. {TMDB_NOTICE} Anime from AniList.</p>}
		</div>
	)
}
