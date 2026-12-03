import { useState } from 'react'
import { errorMessage, oauth } from '@cxxi-lab/hubbyware-sdk'
import { Button } from '@cxxi-lab/hubbyware-ui'

/**
 * Films and series need the user's TMDB account (free), approved once on TMDB's page: the app
 * keeps its token and puts it in the calls (hubby.json "connect" tmdb).
 */
export function TmdbConnect({ onConnected, compact = false }: { onConnected: () => void, compact?: boolean }) {
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const connect = () => {
		setBusy(true)
		setError(null)
		oauth.connect('tmdb').then(c => { if (c) onConnected() }, err => setError(errorMessage(err))).finally(() => setBusy(false))
	}
	return (
		<div className="flex flex-col gap-2 rounded-lg border border-steel-700 bg-steel-900 p-3">
			<p className="m-0 text-sm text-white">Films and series come from TMDB</p>
			{!compact && <p className="m-0 text-xs text-steel-400">Connect your TMDB account (free) once: you approve it on TMDB's page, then come back here.</p>}
			<Button label={busy ? 'Waiting for TMDB…' : 'Connect TMDB'} isLoading={busy} className="self-start" onClick={connect} />
			{error && <p className="m-0 text-xs text-red-300">{error}</p>}
		</div>
	)
}
