'use client';

import { useRef, useState } from 'react';
import useSWR, { mutate as revalidate } from 'swr';
import { toast } from 'sonner';
import { Download, Pencil, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { useConfirm } from '@/components/confirm';
import { Modal } from '@/components/modal';

interface Dataset { key: string; block: string | null; bytes: number; type: string; updated_at: string; frozen: boolean; edited: boolean }

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const PERIOD: Record<string, string> = { last5: '2022–2026', '2026': '2026' };
const REGION = (r: string) => (r === 'all' ? 'all regions' : r);
/** A frozen figure's key in words: which chart and which filters (period, region, currency) it answers. */
export function frozenLabel(key: string): string {
	const [, kind, ...f] = key.split(':');
	const p = (s?: string) => PERIOD[s ?? ''] ?? s ?? '';
	switch (kind) {
		case 'summary': return `Headline totals · ${f[0]}`;
		case 'funding': return `Funding · ${p(f[0])} · ${REGION(f[1]!)} · ${f[2]}`;
		case 'ma': return `M&A · ${p(f[0])} · targets ${REGION(f[1]!)} · buyers ${REGION(f[2]!)} · ${f[3]}`;
		case 'subsector': return `Sub-sectors · ${p(f[0])} · ${REGION(f[1]!)} · ${f[2]}`;
		case 'dealsize': return `Deal sizes · ${p(f[0])} · ${REGION(f[1]!)} · ${f[2]}`;
		case 'ecosystem': return 'Ecosystem map';
		case 'unicorn-links': return 'Unicorn company links';
		case 'section': return 'Live-data section';
		default: return key;
	}
}

/**
 * A custom report's data (report_datasets): the numbers its charts, lists and maps show. Edit one in
 * place, or download the JSON, change it, and replace it (same structure). Frozen figures are listed
 * too, so an admin can correct one or keep an older value without refreshing them all. Hidden when
 * the report has none.
 */
export function ReportDatasetsPanel({ reportId, labelOf }: { reportId: string; labelOf: (block: string) => string }) {
	const ask = useConfirm();
	const { data, mutate } = useSWR<Dataset[]>([`/api/admin/reports/${reportId}/datasets`], { revalidateOnFocus: false });
	const [busy, setBusy] = useState<string | null>(null);
	const [q, setQ] = useState('');
	const [editing, setEditing] = useState<{ key: string; text: string } | null>(null);
	const file = useRef<HTMLInputElement>(null);
	const target = useRef<string | null>(null);
	if (!data?.length) return null;

	const fetchJson = (key: string) => api('GET', `/api/admin/reports/${reportId}/datasets/${encodeURIComponent(key)}`);
	const download = async (key: string) => {
		setBusy(key);
		try {
			const json = await fetchJson(key);
			const url = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }));
			const a = document.createElement('a');
			a.href = url; a.download = `${key.replace(/[^\w.-]+/g, '_')}.json`;
			document.body.appendChild(a); a.click(); a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
	};
	const save = async (key: string, json: unknown): Promise<boolean> => {
		setBusy(key);
		try {
			await api('PATCH', `/api/admin/reports/${reportId}/datasets/${encodeURIComponent(key)}`, { data: json });
			toast.success('Saved: live on the report');
			void mutate();
			void revalidate([`/api/admin/reports/${reportId}/standards`]);
			return true;
		} catch (e) { toast.error((e as Error).message); return false; } finally { setBusy(null); }
	};
	const replace = async (f: File) => {
		const key = target.current;
		if (!key) return;
		let json: unknown;
		try { json = JSON.parse(await f.text()); } catch { toast.error('That file is not valid JSON.'); return; }
		if (!(await ask({ title: `Replace “${key}”?`, message: 'The report shows the new data as soon as it’s saved. Download the current file first if you may need it back.', confirmLabel: 'Replace', danger: true }))) return;
		await save(key, json);
	};
	const openEditor = async (key: string) => {
		setBusy(key);
		try { setEditing({ key, text: JSON.stringify(await fetchJson(key), null, 2) }); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
	};
	const saveEdit = async () => {
		if (!editing) return;
		let json: unknown;
		try { json = JSON.parse(editing.text); } catch (e) { toast.error(`Not valid JSON: ${(e as Error).message}`); return; }
		if (await save(editing.key, json)) setEditing(null);
	};

	const own = data.filter((d) => !d.frozen);
	const needle = q.trim().toLowerCase();
	const frozen = data.filter((d) => d.frozen && (!needle || `${d.key} ${frozenLabel(d.key)}`.toLowerCase().includes(needle)));
	const frozenTotal = data.length - own.length;
	const edited = data.filter((d) => d.edited).length;

	const row = (d: Dataset) => (
		<div key={d.key} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', background: 'var(--bg-1)', border: '1px solid var(--border)', fontSize: 11 }}>
			<div style={{ flex: 1, minWidth: 0 }}>
				<div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.key}>
					{d.frozen ? frozenLabel(d.key) : d.key}
				</div>
				<div style={{ color: 'var(--fg-muted)' }}>
					{d.frozen ? d.key : d.block ? labelOf(d.block) : 'Whole page'} · {size(d.bytes)}
					{d.edited && <span style={{ color: '#b45309', fontWeight: 600 }}> · edited by hand</span>}
				</div>
			</div>
			<button type="button" className="btn ghost" disabled={busy === d.key} onClick={() => void openEditor(d.key)} title="Edit the figures here" aria-label={`Edit ${d.key}`}><Pencil size={12} /></button>
			<button type="button" className="btn ghost" disabled={busy === d.key} onClick={() => void download(d.key)} title="Download JSON" aria-label={`Download ${d.key}`}><Download size={12} /></button>
			<button type="button" className="btn ghost" disabled={busy === d.key} onClick={() => { target.current = d.key; file.current?.click(); }} title="Replace with a JSON file" aria-label={`Replace ${d.key}`}><Upload size={12} /></button>
		</div>
	);

	return (
		<div style={{ marginTop: 18 }}>
			<input ref={file} type="file" accept="application/json,.json" style={{ display: 'none' }}
				onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void replace(f); }} />
			{own.length > 0 && (
				<>
					<div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>Data</div>
					<div style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 8, lineHeight: 1.45 }}>
						The numbers behind the charts and maps. Edit one here, or download it, change it, and replace it with the same structure.
					</div>
					<div style={{ display: 'grid', gap: 4, maxHeight: 320, overflowY: 'auto' }}>{own.map(row)}</div>
				</>
			)}
			{frozenTotal > 0 && (
				<div style={{ marginTop: own.length ? 14 : 0 }}>
					<div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
						Frozen figures <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--fg-muted)' }}>({frozenTotal}{edited ? `, ${edited} edited by hand` : ''})</span>
					</div>
					<div style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 8, lineHeight: 1.45 }}>
						What readers see. Edit one to correct a figure or keep an older value: it goes live at once, and Atlas data changes never touch it.
						Each period, region and currency readers can pick has its own copy, so change every one that shows the figure.
						<strong> Refresh figures replaces every hand edit.</strong>
					</div>
					<input className="search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: funding, M&A, EU, 2026, USD…" aria-label="Search frozen figures" style={{ width: '100%', marginBottom: 6, fontSize: 12 }} />
					<div style={{ display: 'grid', gap: 4, maxHeight: 360, overflowY: 'auto' }}>
						{frozen.map(row)}
						{frozen.length === 0 && <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>No frozen figures match “{q}”.</div>}
					</div>
				</div>
			)}
			{editing && (
				<Modal title={editing.key.startsWith('frozen:') ? `Edit: ${frozenLabel(editing.key)}` : `Edit: ${editing.key}`} width={760} onClose={() => setEditing(null)}
					footer={(
						<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
							<button type="button" className="btn ghost" onClick={() => setEditing(null)}>Cancel</button>
							<button type="button" className="btn" disabled={busy === editing.key} onClick={() => void saveEdit()}>{busy === editing.key ? 'Saving…' : 'Save'}</button>
						</div>
					)}>
					<div style={{ fontSize: 12, color: 'var(--fg-muted)', marginBottom: 8, lineHeight: 1.5 }}>
						Change the values only: every field must stay, and a number stays a number (write 1543, not “1,543”). Rows can be added or removed. Amounts are in the units already used here.
						{editing.key.startsWith('frozen:') && ' Saving shows the change to readers at once; Refresh figures would replace it.'}
					</div>
					<textarea className="search-input" value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} spellCheck={false} aria-label="JSON data"
						style={{ width: '100%', minHeight: 420, fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12, lineHeight: 1.45, padding: 10 }} />
				</Modal>
			)}
		</div>
	);
}
