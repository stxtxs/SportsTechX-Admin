'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Snowflake } from 'lucide-react';
import { api } from '@/lib/api';
import { useConfirm } from '@/components/confirm';

interface Standards {
	live_sources: boolean;
	frozen_at: string | null;
	frozen_by_name: string | null;
	locked_parts: number;
	pdf_free: boolean;
	pdf_paid: boolean;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * The report rules, checked for one report: its figures are frozen (they change only when an admin
 * refreshes them), and its PDFs match the web (paid = the whole report for Raise & Scout, free = what
 * Explore sees). Shown on the report's editor page.
 */
export function ReportStandards({ reportId, onOpenPdfs }: { reportId: string; onOpenPdfs: () => void }) {
	const ask = useConfirm();
	const { data, mutate } = useSWR<Standards>([`/api/admin/reports/${reportId}/standards`], { revalidateOnFocus: false });
	const [busy, setBusy] = useState(false);
	if (!data) return null;

	const freeze = async () => {
		const again = !!data.frozen_at;
		if (!(await ask({
			title: again ? 'Refresh the report’s figures?' : 'Freeze the report’s figures?',
			message: again
				? 'The report’s charts and lists will be recalculated from Atlas data as it is now, replacing the frozen copy. Readers see the new figures straight away.'
				: 'The report’s charts and lists will be fixed to Atlas data as it is now. Later changes to deals, M&A, companies or investors won’t reach the report until you refresh it here.',
			confirmLabel: again ? 'Refresh' : 'Freeze',
		}))) return;
		setBusy(true);
		try {
			const r = await api<{ tables: { table: string; rows: number }[] }>('POST', `/api/admin/reports/${reportId}/freeze`);
			toast.success(`Figures frozen (${r.tables.reduce((n, t) => n + t.rows, 0).toLocaleString()} rows copied)`);
			void mutate();
		} catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
	};

	const issues: string[] = [];
	if (data.live_sources && !data.frozen_at) issues.push('Its figures are live: they change whenever Atlas data changes. Freeze them.');
	if (!data.pdf_free) issues.push('No free PDF: Explore readers get no Download button.');
	if (data.locked_parts > 0 && !data.pdf_paid) issues.push(`Explore readers lose ${data.locked_parts} part${data.locked_parts === 1 ? '' : 's'} on the web, but there is no paid PDF: Raise and Scout download the free one.`);
	if (data.locked_parts === 0 && data.pdf_paid) issues.push('Nothing is locked on the web, yet there is a paid PDF: Explore readers see more online than in their PDF.');
	const ok = issues.length === 0;

	return (
		<div className="card" style={{ padding: '10px 12px', display: 'flex', gap: 12, alignItems: 'flex-start', borderLeft: `3px solid ${ok ? '#16a34a' : '#b45309'}` }}>
			{ok ? <CheckCircle2 size={15} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} /> : <AlertTriangle size={15} style={{ color: '#b45309', flexShrink: 0, marginTop: 1 }} />}
			<div style={{ flex: 1, fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.55 }}>
				<div>
					<strong>Figures:</strong>{' '}
					{!data.live_sources ? 'fixed, saved with the report.'
						: data.frozen_at ? `frozen on ${when(data.frozen_at)}${data.frozen_by_name ? ` by ${data.frozen_by_name}` : ''}. Atlas data changes don’t reach the report until you refresh.`
							: 'live (not frozen yet).'}
					{' '}<strong>PDFs:</strong> free {data.pdf_free ? '✓' : '—'} · paid {data.pdf_paid ? '✓' : '—'}
					{' '}<strong>Locked for Explore:</strong> {data.locked_parts}
				</div>
				{issues.map((m) => <div key={m} style={{ color: '#b45309' }}>• {m}</div>)}
			</div>
			<div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
				{(!data.pdf_free || (data.locked_parts > 0) !== data.pdf_paid) && <button className="btn ghost" onClick={onOpenPdfs}>PDFs</button>}
				{data.live_sources && (
					<button className="btn ghost" disabled={busy} onClick={() => void freeze()} title="Copy the Atlas data the report’s figures come from, as it is now">
						<Snowflake size={12} /> {busy ? 'Working…' : data.frozen_at ? 'Refresh figures' : 'Freeze figures'}
					</button>
				)}
			</div>
		</div>
	);
}
