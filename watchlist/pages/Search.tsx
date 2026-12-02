import { useEffect, useMemo, useState } from 'react'
import { errorMessage, nav } from '@cxxi-lab/hubbyware-sdk'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { airingLabel, formatLabel, searchAnime, titleOf, type AniMedia } from '../lib/anilist'
import { useTitles } from '../lib/store'
import { Empty, Poster, statusLabel } from '../components/common'

/** Search: anime at AniList (films and series come with TMDB), a result opens its page. */
export function Search() {
	const [text, setText] = useState('')
	const [results, setResults] = useState<AniMedia[] | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)
	const kept = useTitles()
	// a result is kept when its work is (by any of its seasons: the work's id is its first one's)
	const keptIds = useMemo(() => new Map((kept ?? []).flatMap(t => t.seasons.map(s => [s.id, t] as const))), [kept])

	useEffect(() => {
		const q = text.trim()
		if (q.length < 2) { setResults(null); setError(null); return }
		let live = true
		const timer = setTimeout(() => {
			setLoading(true)
			searchAnime(q).then(r => { if (live) { setResults(r); setError(null) } }, err => { if (live) setError(errorMessage(err)) })
				.finally(() => { if (live) setLoading(false) })
		}, 400)
		return () => { live = false; clearTimeout(timer) }
	}, [text])

	return (
		<div className="flex flex-col gap-3 p-3 sm:p-5 max-w-3xl mx-auto w-full">
			<label className="flex items-center gap-2 rounded-lg border border-steel-600 bg-steel-900 px-3 focus-within:border-primary-500">
				<FontAwesomeIcon icon={faMagnifyingGlass} className="text-steel-400" />
				<input
					autoFocus
					value={text}
					onChange={e => setText(e.target.value)}
					placeholder="Search an anime"
					className="flex-1 min-w-0 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-steel-500"
				/>
				{loading && <span className="text-xs text-steel-500">…</span>}
			</label>
			<p className="m-0 text-[11px] text-steel-500">Anime for now (AniList). Films and series come next.</p>
			{error && <p className="m-0 text-sm text-red-300">{error}</p>}
			{results && !results.length && <Empty>Nothing found.</Empty>}
			<ul className="m-0 p-0 list-none flex flex-col gap-1">
				{results?.map(m => {
					const mine = keptIds.get(String(m.id))
					return (
						<li key={m.id}>
							<button type="button" onClick={() => nav.navigate(`/anime/${m.id}`)} className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-steel-800 active:bg-steel-800">
								<Poster url={m.coverImage.medium ?? m.coverImage.large} color={m.coverImage.color} className="w-12 h-[4.25rem]" />
								<span className="flex-1 min-w-0">
									<span className="block truncate text-sm text-white">{titleOf(m)}</span>
									<span className="block truncate text-xs text-steel-400">
										{[formatLabel(m.format), m.seasonYear ?? m.startDate.year, m.episodes ? `${m.episodes} ep.` : null, airingLabel(m.status)].filter(Boolean).join(' · ')}
									</span>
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
		</div>
	)
}
