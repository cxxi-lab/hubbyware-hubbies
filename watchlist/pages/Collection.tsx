import { useMemo, useState } from 'react'
import { nav } from '@cxxi-lab/hubbyware-sdk'
import { episodeKey, workPath, STATUSES, useProgress, useTitles, type Kind, type WatchStatus } from '../lib/store'
import { Empty, Poster } from '../components/common'

const KINDS: Array<{ id: Kind | 'all', label: string }> = [{ id: 'all', label: 'Everything' }, { id: 'series', label: 'Series' }, { id: 'movie', label: 'Films' }, { id: 'anime', label: 'Anime' }]

/** The collection: every work kept, by status, as posters with how far along it is. */
export function Collection() {
	const titles = useTitles()
	const progress = useProgress()
	const [filter, setFilter] = useState<WatchStatus | 'all'>('all')
	const [kind, setKind] = useState<Kind | 'all'>('all')

	const seenBy = useMemo(() => {
		const map = new Map<string, Set<string>>()
		for (const p of progress ?? []) {
			if (!map.has(p.titleId)) map.set(p.titleId, new Set())
			map.get(p.titleId)!.add(episodeKey(p.season, p.episode))
		}
		return map
	}, [progress])

	if (!titles) return <p className="p-6 text-sm text-steel-400">Loading…</p>
	const ofKind = kind === 'all' ? titles : titles.filter(t => t.kind === kind)
	const counts = new Map(STATUSES.map(s => [s.id, ofKind.filter(t => t.status === s.id).length]))
	const shown = filter === 'all' ? ofKind : ofKind.filter(t => t.status === filter)

	return (
		<div className="flex flex-col gap-3 p-3 sm:p-5 max-w-5xl mx-auto w-full">
			<div className="flex gap-1.5 overflow-x-auto -mx-3 px-3 pb-1 [scrollbar-width:none]">
				{[{ id: 'all' as const, label: 'All', count: ofKind.length }, ...STATUSES.map(s => ({ ...s, count: counts.get(s.id) ?? 0 }))].map(s => (
					<button
						key={s.id}
						type="button"
						onClick={() => setFilter(s.id)}
						className={`shrink-0 px-3 py-1.5 rounded-full text-xs border ${filter === s.id ? 'bg-primary-500 border-primary-500 text-white' : 'border-steel-600 text-steel-300'}`}
					>
						{s.label} <span className="opacity-70">{s.count}</span>
					</button>
				))}
			</div>
			<div className="flex gap-1.5">
				{KINDS.map(k => (
					<button key={k.id} type="button" onClick={() => setKind(k.id)} className={`px-2.5 py-1 rounded-md text-xs ${kind === k.id ? 'bg-steel-700 text-white' : 'text-steel-400'}`}>{k.label}</button>
				))}
			</div>
			{!shown.length && (
				<Empty>
					{titles.length ? 'Nothing here.' : <>Your watchlist is empty. <button type="button" className="text-primary-300" onClick={() => nav.navigate('/search')}>Search</button> a film, a series or an anime to add it.</>}
				</Empty>
			)}
			<ul className="m-0 p-0 list-none grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
				{shown.map(t => {
					const total = t.seasons.reduce((n, s) => n + Math.max(s.episodes ?? 0, s.aired), 0)
					const seen = seenBy.get(t.id)?.size ?? 0
					return (
						<li key={t.id}>
							<button type="button" onClick={() => nav.navigate(workPath(t))} className="w-full flex flex-col gap-1 text-left">
								<Poster url={t.poster} color={t.color} className="w-full aspect-[2/3]" />
								<div className="h-1 w-full rounded bg-steel-800 overflow-hidden">
									<div className="h-full bg-primary-500" style={{ width: `${total ? Math.min(100, Math.round(seen / total * 100)) : 0}%` }} />
								</div>
								<span className="text-xs text-steel-100 line-clamp-2 leading-tight">{t.title}</span>
								<span className="text-[11px] text-steel-500">{total ? `${seen} / ${total}` : '—'}</span>
							</button>
						</li>
					)
				})}
			</ul>
		</div>
	)
}
