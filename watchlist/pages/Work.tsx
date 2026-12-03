import { useEffect, useMemo, useRef, useState } from 'react'
import { errorMessage, useMediaUrl } from '@cxxi-lab/hubbyware-sdk'
import { Button, ConfirmationModal } from '@cxxi-lab/hubbyware-ui'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck, faChevronDown, faTrash } from '@fortawesome/free-solid-svg-icons'
import { airingLabel, formatLabel } from '../lib/anilist'
import { notConnected, TMDB_NOTICE } from '../lib/tmdb'
import { TmdbConnect } from '../components/TmdbConnect'
import {
	addTitle, fetchWork, keptFor, type Kind, episodeKey, nextEpisode, refreshTitle, removeTitle, seenSet, seenUpTo, setSeasonSeen, setSeen, setStatus, stale,
	useProgress, useTitles, type Season, type Title, type TitleDoc, type WatchStatus
} from '../lib/store'
import { Poster, startLabel, StatusPicker, whenLabel } from '../components/common'

export const AnimeWork = ({ params }: { params: Record<string, string> }) => <Work kind="anime" id={Number(params.id)} />
export const MovieWork = ({ params }: { params: Record<string, string> }) => <Work kind="movie" id={Number(params.id)} />
export const SeriesWork = ({ params }: { params: Record<string, string> }) => <Work kind="series" id={Number(params.id)} />

/**
 * A work (`/anime/:id` by any of its seasons at AniList, `/movie/:id` and `/tv/:id` at TMDB): what it
 * is, its status in the watchlist, its seasons and their episodes (a film: seen or not). An episode
 * is seen by a tap; a long press marks all of them seen up to it.
 */
function Work({ kind, id }: { kind: Kind, id: number }) {
	const all = useTitles()
	const kept = useMemo(() => keptFor(all, kind, String(id)), [all, kind, id])
	const [missing, setMissing] = useState(false)
	const [attempt, setAttempt] = useState(0)
	const [fetched, setFetched] = useState<Omit<Title, 'status'> | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const refreshed = useRef(false)

	// not kept: fetched to be shown; kept: its snapshot, fetched again when stale
	useEffect(() => {
		if (all === null || kept) return
		let live = true
		setMissing(false)
		fetchWork(kind, id).then(w => { if (live) setFetched(w) }, err => {
			if (!live) return
			if (notConnected(err)) setMissing(true)
			else setError(errorMessage(err))
		})
		return () => { live = false }
	}, [kind, id, all === null, !!kept, attempt])
	useEffect(() => {
		if (!kept || refreshed.current || !stale(kept)) return
		refreshed.current = true
		refreshTitle(kept).catch(err => console.warn('[watchlist] not refreshed', err))
	}, [kept])

	const progress = useProgress(kept ? kept.id : null)
	const seen = useMemo(() => kept ? seenSet(progress, kept.id) : new Set<string>(), [progress, kept])
	const work: Omit<Title, 'status'> | null = kept ?? fetched

	const run = async (action: () => Promise<unknown>) => {
		setBusy(true)
		setError(null)
		try { await action() }
		catch (err) { setError(errorMessage(err)) }
		finally { setBusy(false) }
	}
	/** kept first (a tap on an episode of a work not kept yet adds it, as watching) */
	const ensure = async (status: WatchStatus): Promise<TitleDoc> => kept ?? addTitle(fetched!, status)

	if (missing && !work) return <div className="p-3 sm:p-5 max-w-3xl mx-auto w-full"><TmdbConnect onConnected={() => setAttempt(a => a + 1)} /></div>
	if (error && !work) return <p className="p-6 text-sm text-red-300">{error}</p>
	// (its episodes seen first: the season to open is the next one's)
	if (!work || (kept && progress === null)) return <p className="p-6 text-sm text-steel-400">Loading…</p>

	// the next one to watch (not kept: its first episode out)
	const next = nextEpisode({ ...work, status: kept?.status ?? 'planned' }, seen)
	return (
		<div className="flex flex-col pb-10">
			<Header work={work} />
			<div className="flex flex-col gap-5 px-3 sm:px-5 max-w-3xl mx-auto w-full">
				<section className="flex flex-col gap-2">
					<span className="text-xs text-steel-400">{kept ? 'In your watchlist' : 'Add to your watchlist as'}</span>
					<StatusPicker value={kept?.status ?? null} onChange={s => run(() => kept ? setStatus(kept, s) : addTitle(fetched!, s))} />
					{!kept && <p className="m-0 text-[11px] text-steel-500">Tap a status to add it.</p>}
				</section>

				{work.kind !== 'movie' && ((kept && next) || work.nextAiringAt) && (
					<section className="flex flex-col gap-1 rounded-lg bg-steel-900 border border-steel-700 p-3 text-sm">
						{kept && next && <span className="text-white">Next: season {next.seasonNumber}, episode {next.episode}</span>}
						{work.seasons.filter(s => s.nextAiringAt || s.status === 'NOT_YET_RELEASED').slice(0, 2).map(s => (
							<span key={s.id} className="text-steel-300 text-xs">
								{s.nextAiringAt ? `Episode ${s.nextEpisode} ${whenLabel(s.nextAiringAt)}` : `${work.kind === 'movie' ? 'Out' : 'Starts'} ${startLabel(s.startDate)}`}
								{work.seasons.length > 1 ? ` · ${s.title}` : ''}
							</span>
						))}
					</section>
				)}

				{error && <p className="m-0 text-sm text-red-300">{error}</p>}

				{work.kind === 'movie' && work.seasons[0] && (
					<MovieSeen
						season={work.seasons[0]}
						seen={seen.has(episodeKey(work.seasons[0].id, 1))}
						busy={busy}
						onToggle={on => run(async () => { const t = await ensure('watching'); await setSeen(t, work.seasons[0].id, 1, on) })}
					/>
				)}

				{work.kind !== 'movie' && <section className="flex flex-col gap-2">
					{work.seasons.map((s, i) => (
						<SeasonRow
							key={s.id}
							season={s}
							number={i + 1}
							count={work.seasons.length}
							seen={seen}
							open={work.seasons.length === 1 || next?.season.id === s.id || (!next && i === work.seasons.length - 1)}
							busy={busy}
							onToggle={e => run(async () => { const t = await ensure('watching'); await setSeen(t, s.id, e, !seen.has(episodeKey(s.id, e))) })}
							onUpTo={e => run(async () => { const t = await ensure('watching'); await seenUpTo(t, s.id, e) })}
							onAll={on => run(async () => { const t = await ensure('watching'); await setSeasonSeen(t, s, on) })}
						/>
					))}
				</section>}

				{work.description && <Description text={work.description} />}
				{!!work.genres?.length && (
					<div className="flex flex-wrap gap-1.5">
						{work.genres.map(g => <span key={g} className="px-2 py-0.5 rounded bg-steel-800 text-[11px] text-steel-300">{g}</span>)}
					</div>
				)}
				{kept && <Remove title={kept} />}
				<p className="m-0 text-[11px] text-steel-500">{work.source === 'tmdb' ? `From TMDB. ${TMDB_NOTICE}` : 'From AniList.'}</p>
			</div>
		</div>
	)
}

function Header({ work }: { work: Omit<Title, 'status'> }) {
	const banner = useMediaUrl(work.banner ?? null)
	const last = work.seasons[work.seasons.length - 1]
	const state = work.kind === 'movie' ? (last?.status === 'NOT_YET_RELEASED' ? `Out ${startLabel(last.startDate)}` : '')
		: work.seasons.some(s => s.status === 'RELEASING') ? 'Airing'
		: work.seasons.length > 1 && last?.status === 'NOT_YET_RELEASED' ? 'New season announced'
		// (TMDB: a series whose seasons are all out may still come back: said only when announced)
		: work.source === 'tmdb' ? ''
		: airingLabel(last?.status)
	const meta = [work.kind === 'anime' ? 'Anime' : null, formatLabel(work.format), work.year, work.kind === 'movie' ? null : work.seasons.length > 1 ? `${work.seasons.length} seasons` : (last?.episodes ? `${last.episodes} episodes` : null), state].filter(Boolean).join(' · ')
	return (
		<header className="relative mb-4">
			<div className="h-28 sm:h-40 w-full overflow-hidden bg-steel-900" style={work.color ? { backgroundColor: work.color } : undefined}>
				{banner && <img src={banner} alt="" className="h-full w-full object-cover opacity-60" />}
			</div>
			<div className="flex items-end gap-3 px-3 sm:px-5 -mt-12 max-w-3xl mx-auto">
				<Poster url={work.poster} color={work.color} className="w-24 h-36 sm:w-28 sm:h-40 shadow-lg ring-2 ring-steel-950" />
				<div className="min-w-0 pb-1">
					<h1 className="m-0 text-lg sm:text-xl font-semibold text-white leading-tight">{work.title}</h1>
					{work.altTitle && <p className="m-0 text-xs text-steel-400 truncate">{work.altTitle}</p>}
					<p className="m-0 mt-1 text-xs text-steel-300">{meta}</p>
				</div>
			</div>
		</header>
	)
}

interface SeasonRowProps {
	season: Season
	number: number
	count: number
	seen: Set<string>
	open: boolean
	busy: boolean
	onToggle: (episode: number) => void
	onUpTo: (episode: number) => void
	onAll: (seen: boolean) => void
}

function SeasonRow({ season: s, number, count, seen, open: initiallyOpen, busy, onToggle, onUpTo, onAll }: SeasonRowProps) {
	const [open, setOpen] = useState(initiallyOpen)
	const total = Math.max(s.episodes ?? 0, s.aired, s.nextEpisode ?? 0)
	const seenCount = Array.from({ length: total }, (_, i) => i + 1).filter(e => seen.has(episodeKey(s.id, e))).length
	const all = s.aired > 0 && seenCount >= s.aired
	return (
		<div className="rounded-lg border border-steel-700 bg-steel-900">
			<button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 p-3 text-left">
				<span className="flex-1 min-w-0">
					<span className="block truncate text-sm text-white">{count > 1 ? s.title : 'Episodes'}</span>
					<span className="block text-xs text-steel-400">
						{s.status === 'NOT_YET_RELEASED' ? `Starts ${startLabel(s.startDate)}` : `${seenCount} / ${s.episodes ?? `${s.aired}+`} seen`}
						{s.format && count > 1 ? ` · ${formatLabel(s.format)}` : ''}
					</span>
				</span>
				<div className="h-1.5 w-16 rounded bg-steel-700 overflow-hidden shrink-0">
					<div className="h-full bg-primary-500" style={{ width: `${total ? Math.round(seenCount / total * 100) : 0}%` }} />
				</div>
				<FontAwesomeIcon icon={faChevronDown} className={`text-steel-400 transition-transform ${open ? 'rotate-180' : ''}`} />
			</button>
			{open && total > 0 && (
				<div className="flex flex-col gap-2 px-3 pb-3">
					<div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
						{Array.from({ length: total }, (_, i) => i + 1).map(e => (
							<Episode key={e} number={e} seen={seen.has(episodeKey(s.id, e))} out={e <= s.aired} disabled={busy} onTap={() => onToggle(e)} onLongPress={() => onUpTo(e)} />
						))}
					</div>
					<div className="flex items-center justify-between gap-2">
						<span className="text-[11px] text-steel-500">Long press: seen up to there{number > 1 ? ' (earlier seasons too)' : ''}</span>
						{s.aired > 0 && <button type="button" disabled={busy} onClick={() => onAll(!all)} className="text-xs text-primary-300 disabled:opacity-50">{all ? 'Clear season' : 'Season seen'}</button>}
					</div>
				</div>
			)}
		</div>
	)
}

function Episode({ number, seen, out, disabled, onTap, onLongPress }: { number: number, seen: boolean, out: boolean, disabled: boolean, onTap: () => void, onLongPress: () => void }) {
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const long = useRef(false)
	const start = () => {
		long.current = false
		timer.current = setTimeout(() => { long.current = true; onLongPress() }, 550)
	}
	const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
	return (
		<button
			type="button"
			disabled={disabled || !out}
			onPointerDown={start}
			onPointerUp={cancel}
			onPointerLeave={cancel}
			onContextMenu={e => e.preventDefault()}
			onClick={() => { if (!long.current) onTap() }}
			title={out ? (seen ? 'Seen' : 'Not seen') : 'Not out yet'}
			className={`h-10 rounded-md text-sm select-none touch-manipulation transition-colors ${seen ? 'bg-primary-500 text-white' : out ? 'bg-steel-800 text-steel-200 hover:bg-steel-700' : 'border border-dashed border-steel-700 text-steel-600'}`}
		>
			{number}
		</button>
	)
}

function Description({ text }: { text: string }) {
	const [all, setAll] = useState(false)
	return (
		<section className="flex flex-col gap-1">
			<p className={`m-0 whitespace-pre-line text-sm text-steel-300 ${all ? '' : 'line-clamp-4'}`}>{text}</p>
			{text.length > 280 && <button type="button" onClick={() => setAll(a => !a)} className="self-start text-xs text-primary-300">{all ? 'Less' : 'More'}</button>}
		</section>
	)
}

function Remove({ title }: { title: TitleDoc }) {
	const [asking, setAsking] = useState(false)
	return (
		<>
			<Button label="Remove from watchlist" icon={faTrash} color="secondary" className="self-start" onClick={() => setAsking(true)} />
			{asking && (
				<ConfirmationModal title="Remove from watchlist?" confirmLabel="Remove" confirmColor="danger" onClose={() => setAsking(false)} onConfirm={async () => { await removeTitle(title); setAsking(false) }}>
					<p className="m-0 text-sm text-steel-300">{title.title} and the episodes you marked seen are removed.</p>
				</ConfirmationModal>
			)}
		</>
	)
}

function MovieSeen({ season, seen, busy, onToggle }: { season: Season, seen: boolean, busy: boolean, onToggle: (seen: boolean) => void }) {
	// (not out yet: its date is in the header)
	if (season.aired < 1) return null
	return (
		<button
			type="button"
			disabled={busy}
			onClick={() => onToggle(!seen)}
			className={`self-start flex items-center gap-2 h-10 px-4 rounded-full text-sm transition-colors disabled:opacity-50 ${seen ? 'bg-primary-500 text-white' : 'border border-steel-600 text-steel-200 hover:border-primary-500'}`}
		>
			<FontAwesomeIcon icon={faCheck} /> {seen ? 'Seen' : 'Mark as seen'}
		</button>
	)
}
