'use client';

import { useEffect, useRef, useState } from 'react';
import useSWR, { mutate as revalidate } from 'swr';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Loader2, Snowflake } from 'lucide-react';
import { api } from '@/lib/api';
import { useConfirm } from '@/components/confirm';

interface Standards {
	live_sources: boolean;
	web: boolean;
	frozen_at: string | null;
	frozen_by_name: string | null;
	frozen_datasets: number;
	edited_datasets: number;
	locked_parts: number;
	pdf_free: boolean;
	pdf_paid: boolean;
	freezing: boolean;
	freezing_since: string | null;
	freeze_error: string | null;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const spin = { animation: 'rs-spin 1s linear infinite', flexShrink: 0 } as const;

/**
 * The report rules, checked for one report: its figures are frozen (they change only when an admin
 * refreshes them), and its PDFs match the web (paid = the whole report for Raise & Scout, free = what
 * Explore sees). Shown on the report's editor page.
 */
export function ReportStandards({ reportId, onOpenPdfs }: { reportId: string; onOpenPdfs: () => void }) {
	const ask = useConfirm();
	// A freeze runs on the server in the background: poll until it is done.
	const { data, mutate } = useSWR<Standards>([`/api/admin/reports/${reportId}/standards`], {
		revalidateOnFocus: false, refreshInterval: (d) => (d?.freezing ? 3000 : 0),
	});
	const [starting, setStarting] = useState(false);
	const wasFreezing = useRef(false);
	useEffect(() => {
		if (!data) return;
		if (wasFreezing.current && !data.freezing) {
			if (data.freeze_error) toast.error(`The freeze failed: ${data.freeze_error}`);
			else toast.success(`Figures frozen (${data.frozen_datasets.toLocaleString()} datasets saved)`);
			void revalidate([`/api/admin/reports/${reportId}/datasets`]);
		}
		wasFreezing.current = data.freezing;
	}, [data, reportId]);
	// Ticks once a second while freezing, for the elapsed time.
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!data?.freezing) return;
		const t = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(t);
	}, [data?.freezing]);
	if (!data) return null;
	const busy = starting || data.freezing;

	const freeze = async () => {
		const again = !!data.frozen_at;
		const edits = data.edited_datasets > 0
			? ` ${data.edited_datasets} frozen figure${data.edited_datasets === 1 ? ' was' : 's were'} edited by hand: the refresh replaces ${data.edited_datasets === 1 ? 'it' : 'them'} with Atlas data. Download any you want to keep first (Data panel).`
			: '';
		if (!(await ask({
			title: again ? 'Refresh the report’s figures?' : 'Freeze the report’s figures?',
			message: again
				? `The report’s charts and lists will be recalculated from Atlas data as it is now, replacing the frozen copy. Readers see the new figures when it finishes (about a minute).${edits}`
				: 'The report’s charts and lists will be fixed to Atlas data as it is now. Later changes to deals, M&A, companies or investors won’t reach the report until you refresh it here. It takes about a minute.',
			confirmLabel: again ? 'Refresh' : 'Freeze',
			danger: again && data.edited_datasets > 0,
		}))) return;
		setStarting(true);
		try {
			await api<{ started: boolean }>('POST', `/api/admin/reports/${reportId}/freeze`);
			setNow(Date.now());
			await mutate();
		} catch (e) { toast.error((e as Error).message); } finally { setStarting(false); }
	};

	const issues: string[] = [];
	if (data.live_sources && !data.frozen_at && !busy) issues.push('Its figures are live: they change whenever Atlas data changes. Freeze them.');
	if (data.freeze_error && !busy) issues.push(`The last freeze failed (${data.freeze_error}); nothing was changed. Try again.`);
	// The PDFs follow the locks (usePdfMode): two when a part is locked, else one for everyone.
	const pdfIssues: string[] = [];
	if (data.web && data.locked_parts > 0) {
		if (!data.pdf_free) pdfIssues.push('No free PDF: Explore readers get no Download button.');
		if (!data.pdf_paid) pdfIssues.push(`Explore readers lose ${data.locked_parts} part${data.locked_parts === 1 ? '' : 's'} on the web, but there is no paid PDF: Raise and Scout get no Download button.`);
	} else if (data.web) {
		if (!data.pdf_free && !data.pdf_paid) pdfIssues.push('No PDF: readers get no Download button.');
		if (data.pdf_free && data.pdf_paid) pdfIssues.push('Nothing is locked on the web, yet there are a free and a paid PDF: keep one (every reader gets it), or lock a part.');
	} else if (!data.pdf_free) pdfIssues.push('No free PDF: Explore readers get no Download button.');
	issues.push(...pdfIssues);
	const ok = issues.length === 0;
	const elapsed = data.freezing_since ? Math.max(0, Math.round((now - Date.parse(data.freezing_since)) / 1000)) : 0;

	return (
		<div className="card" style={{ padding: '10px 12px', display: 'flex', gap: 12, alignItems: 'flex-start', borderLeft: `3px solid ${busy ? '#2563eb' : ok ? '#16a34a' : '#b45309'}` }}>
			<style>{'@keyframes rs-spin { to { transform: rotate(360deg); } }'}</style>
			{busy ? <Loader2 size={15} style={{ ...spin, color: '#2563eb', marginTop: 1 }} />
				: ok ? <CheckCircle2 size={15} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} /> : <AlertTriangle size={15} style={{ color: '#b45309', flexShrink: 0, marginTop: 1 }} />}
			<div style={{ flex: 1, fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.55 }}>
				<div>
					<strong>Figures:</strong>{' '}
					{!data.live_sources ? 'fixed, saved with the report.'
						: data.frozen_at ? `frozen on ${when(data.frozen_at)}${data.frozen_by_name ? ` by ${data.frozen_by_name}` : ''}${data.edited_datasets ? `, ${data.edited_datasets} edited by hand since` : ''}. Atlas data changes don’t reach the report until you refresh; correct a single figure in the Data panel.`
							: 'live (not frozen yet).'}
					{' '}<strong>PDFs:</strong> {data.web && data.locked_parts === 0 ? (data.pdf_free || data.pdf_paid ? 'one for every reader ✓' : '—') : `free ${data.pdf_free ? '✓' : '—'} · paid ${data.pdf_paid ? '✓' : '—'}`}
					{' '}<strong>Locked for Explore:</strong> {data.locked_parts}
				</div>
				{busy && (
					<div role="status" aria-live="polite" style={{ color: '#2563eb', fontWeight: 600, marginTop: 2 }}>
						Freezing the figures… {data.freezing ? `${elapsed}s` : 'starting'}. This usually takes about a minute. You can leave this page: it carries on, and this card shows the new frozen date when it is done.
					</div>
				)}
				{issues.map((m) => <div key={m} style={{ color: '#b45309' }}>• {m}</div>)}
			</div>
			<div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
				{pdfIssues.length > 0 && <button className="btn ghost" onClick={onOpenPdfs}>PDFs</button>}
				{data.live_sources && (
					<button className="btn ghost" disabled={busy} aria-busy={busy} onClick={() => void freeze()} title="Save the report’s charts and lists, computed from Atlas data as it is now (about a minute)">
						{busy ? <Loader2 size={12} style={spin} /> : <Snowflake size={12} />} {busy ? 'Freezing…' : data.frozen_at ? 'Refresh figures' : 'Freeze figures'}
					</button>
				)}
			</div>
		</div>
	);
}
