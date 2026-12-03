import { useEffect, useMemo, useRef, useState } from 'react'
import { errorMessage, nav } from '@cxxi-lab/hubbyware-sdk'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { episodeKey, workPath, nextEpisode, refreshStale, setSeen, useProgress, useTitles, type TitleDoc } from '../lib/store'
import { Empty, Poster, startLabel, whenLabel } from '../components/common'

/**
 * Up next: the next episode of each work being watched (seen in one tap), then what comes out
 * soon among the works watched or planned. Opening it fetches the stale works again.
 */
export function UpNext() {
	const titles = useTitles()
	const progress = useProgress()
	const [error, setError] = useState<string | null>(null)
	const [marking, setMarking] = useState<string | null>(null)
	const refreshed = useRef(false)

	useEffect(() => {
		if (!titles || refreshed.current) return
		refreshed.current = true
		void refreshStale(titles)
	}, [titles])

	const seenBy = useMemo(() => {
		const map = new Map<string, Set<string>>()
		for (const p of progress ?? []) {
			if (!map.has(p.titleId)) map.set(p.titleId, new Set())
			map.get(p.titleId)!.add(episodeKey(p.season, p.episode))
		}
		return map
	}, [progress])

	if (!titles) return <p className="p-6 text-sm text-steel-400">Loading…</p>

	const continuing = titles.filter(t => t.status === 'watching')
		.map(t => ({ title: t, next: nextEpisode(t, seenBy.get(t.id) ?? new Set()) }))
		.filter((e): e is { title: TitleDoc, next: NonNullable<typeof e.next> } => e.next !== null)
	const now = Date.now()
	const upcoming = titles.filter(t => (t.status === 'watching' || t.status === 'planned' || t.status === 'paused'))
		.flatMap(t => t.seasons.filter(s => s.nextAiringAt || s.status === 'NOT_YET_RELEASED').map(s => ({ title: t, season: s, at: s.nextAiringAt ?? (s.startDate ? `${s.startDate}` : '9999') })))
		.filter(u => !u.season.nextAiringAt || Date.parse(u.season.nextAiringAt) > now - 3600_000)
		.sort((a, b) => a.at.localeCompare(b.at))

	const mark = (t: TitleDoc, season: string, episode: number) => {
		setMarking(t.id)
		setError(null)
		setSeen(t, season, episode, true).catch(err => setError(errorMessage(err))).finally(() => setMarking(null))
	}

	return (
		<div className="flex flex-col gap-5 p-3 sm:p-5 max-w-3xl mx-auto w-full">
			{error && <p className="m-0 text-sm text-red-300">{error}</p>}
			<section className="flex flex-col gap-2">
				<h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-steel-400">Continue</h2>
				{!continuing.length && (
					<Empty>
						{titles.length ? 'Nothing out to watch right now.' : <>Nothing yet. <button type="button" className="text-primary-300" onClick={() => nav.navigate('/search')}>Search</button> a film, a series or an anime to start.</>}
					</Empty>
				)}
				<ul className="m-0 p-0 list-none flex flex-col gap-1">
					{continuing.map(({ title: t, next }) => (
						<li key={t.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-steel-800">
							<button type="button" onClick={() => nav.navigate(workPath(t))} className="flex flex-1 min-w-0 items-center gap-3 text-left">
								<Poster url={t.poster} color={t.color} className="w-12 h-[4.25rem]" />
								<span className="min-w-0">
									<span className="block truncate text-sm text-white">{t.title}</span>
									<span className="block text-xs text-steel-300">{t.kind === 'movie' ? 'Film' : <>{t.seasons.length > 1 ? `S${next.seasonNumber} · ` : ''}Episode {next.episode}</>}</span>
								</span>
							</button>
							<button
								type="button"
								disabled={marking === t.id}
								onClick={() => mark(t, next.season.id, next.episode)}
								title="Seen"
								className="shrink-0 h-10 w-10 rounded-full border border-steel-600 text-steel-200 hover:border-primary-500 hover:text-primary-300 disabled:opacity-50"
							>
								<FontAwesomeIcon icon={faCheck} />
							</button>
						</li>
					))}
				</ul>
			</section>

			<section className="flex flex-col gap-2">
				<h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-steel-400">Coming out</h2>
				{!upcoming.length && <Empty>Nothing announced among what you watch or plan.</Empty>}
				<ul className="m-0 p-0 list-none flex flex-col gap-1">
					{upcoming.map(({ title: t, season: s }) => (
						<li key={`${t.id}-${s.id}`}>
							<button type="button" onClick={() => nav.navigate(workPath(t))} className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-steel-800">
								<Poster url={t.poster} color={t.color} className="w-10 h-14" />
								<span className="flex-1 min-w-0">
									<span className="block truncate text-sm text-white">{t.title}</span>
									<span className="block truncate text-xs text-steel-400">{t.seasons.length > 1 ? s.title : ''}</span>
								</span>
								<span className="shrink-0 text-right text-xs text-steel-200">
									{s.nextAiringAt ? <>{t.kind === 'movie' ? 'Out' : `Ep. ${s.nextEpisode}`}<br /><span className="text-steel-400">{whenLabel(s.nextAiringAt)}</span></> : <>{t.kind === 'movie' ? 'Out' : 'Starts'}<br /><span className="text-steel-400">{startLabel(s.startDate)}</span></>}
								</span>
							</button>
						</li>
					))}
				</ul>
			</section>
		</div>
	)
}
