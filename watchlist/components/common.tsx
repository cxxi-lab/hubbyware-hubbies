import { useMediaUrl } from '@cxxi-lab/hubbyware-sdk'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faTv } from '@fortawesome/free-solid-svg-icons'
import { STATUSES, type WatchStatus } from '../lib/store'

/** A work's poster (fetched and kept by the device), its colour until it is here. */
export function Poster({ url, color, className = '' }: { url?: string | null, color?: string | null, className?: string }) {
	const src = useMediaUrl(url ?? null)
	return (
		<div className={`relative overflow-hidden rounded-md bg-steel-800 shrink-0 ${className}`} style={color ? { backgroundColor: color } : undefined}>
			{src
				? <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
				: <FontAwesomeIcon icon={faTv} className="absolute inset-0 m-auto text-steel-500/60" />}
		</div>
	)
}

export function StatusPicker({ value, onChange }: { value: WatchStatus | null, onChange: (s: WatchStatus) => void }) {
	return (
		<div className="flex flex-wrap gap-1.5">
			{STATUSES.map(s => (
				<button
					key={s.id}
					type="button"
					onClick={() => onChange(s.id)}
					className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${value === s.id ? 'bg-primary-500 border-primary-500 text-white' : 'border-steel-600 text-steel-300 hover:border-steel-400'}`}
				>
					{s.label}
				</button>
			))}
		</div>
	)
}

export const statusLabel = (s: WatchStatus): string => STATUSES.find(x => x.id === s)?.label ?? s

/** When something comes out: "today 18:00", "tomorrow", "Fri 5 Dec", "in 2027". */
export function whenLabel(iso: string | null | undefined, now = new Date()): string {
	if (!iso) return ''
	// a day only (TMDB gives days): its midnight UTC
	if (iso.endsWith('T00:00:00.000Z')) {
		const [y, m, day] = iso.slice(0, 10).split('-').map(Number)
		const d = new Date(y, m - 1, day)
		const days = Math.round((d.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
		if (days === 0) return 'today'
		if (days === 1) return 'tomorrow'
		if (days > 1 && days < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' })
		return d.toLocaleDateString('en-GB', days >= 0 && days < 300 ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
	}
	const d = new Date(iso)
	const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
	const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
	if (days < 0) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
	if (days === 0) return `today ${time}`
	if (days === 1) return `tomorrow ${time}`
	if (days < 7) return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${time}`
	if (days < 300) return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
	return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}

/** A start date AniList may know partly ("2027", "2027-04", "2027-04-10"). */
export function startLabel(date: string | null | undefined): string {
	if (!date) return 'date unknown'
	const [y, m, d] = date.split('-').map(Number)
	if (!m) return String(y)
	if (!d) return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
	return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function Empty({ children }: { children: React.ReactNode }) {
	return <p className="m-0 py-10 text-center text-sm text-steel-400">{children}</p>
}
