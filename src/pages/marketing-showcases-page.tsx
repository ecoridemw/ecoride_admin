import { useEffect, useMemo, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import type React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMarketingShowcase, deactivateMarketingShowcase, getCompanies, getMarketingColorOptions,
  getMarketingShowcases, removeMarketingShowcaseImage, updateMarketingShowcase, uploadMarketingShowcaseImage,
} from '../api';
import { DataCard, MetricCard, MetricsGrid, PageHeader, ResponsiveDataSurface } from '../components';
import type { MarketingShowcaseCard, SaveMarketingShowcaseRequest } from '../types';

const inputClass = 'w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30';
const labelClass = 'space-y-1 text-xs font-medium text-muted-foreground';
const routes = ['/', '/promotions', '/referrals', '/activity', '/account', '/corporate'];
const defaults: SaveMarketingShowcaseRequest = {
  heroText: '{sessionGreeting}', supportingText: 'Enjoy comfortable trips everywhere you go',
  backgroundStartColor: 'infoBlue', backgroundEndColor: 'infoBlueDark', textColor: 'white', displayOrder: 0,
  isActive: false, audienceMode: 'allRiders', audienceCompanyIds: [],
};

function statusOf(card: MarketingShowcaseCard) {
  const now = Date.now();
  if (!card.isActive) return 'Inactive';
  if (card.startsAt && new Date(card.startsAt).getTime() > now) return 'Scheduled';
  if (card.endsAt && new Date(card.endsAt).getTime() <= now) return 'Expired';
  return 'Active';
}
function displayColor(value: string | undefined, options: Array<{ name: string; value: string }>, fallback: string) {
  if (!value) return fallback;
  const resolved = options.find((option) => option.name === value)?.value ?? value;
  if (/^#[0-9a-f]{8}$/i.test(resolved)) return `#${resolved.slice(3)}`;
  return resolved;
}
function contrastRatio(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const color = hex.replace('#', '').slice(-6);
    const channels = [0, 2, 4].map((index) => parseInt(color.slice(index, index + 2), 16) / 255).map((value) => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  };
  const [a, b] = [luminance(foreground), luminance(background)].sort((x, y) => y - x);
  return (a + .05) / (b + .05);
}
function toRequest(card: MarketingShowcaseCard): SaveMarketingShowcaseRequest {
  return {
    sponsorCompanyId: card.sponsorCompanyId, badgeText: card.badgeText, eyebrowText: card.eyebrowText,
    heroText: card.heroText, supportingText: card.supportingText,
    backgroundStartColor: card.backgroundStartColorToken ?? card.backgroundStartColor,
    backgroundEndColor: card.backgroundEndColorToken ?? card.backgroundEndColor,
    textColor: card.textColorToken ?? card.textColor, action: card.action, displayOrder: card.displayOrder,
    startsAt: card.startsAt, endsAt: card.endsAt, isActive: card.isActive, audienceMode: card.audienceMode,
    audienceCompanyIds: card.audienceCompanyIds, targetLatitude: card.targetLatitude, targetLongitude: card.targetLongitude,
    targetRadiusMeters: card.targetRadiusMeters, minRating: card.minRating, maxRating: card.maxRating,
    minCompletedRides: card.minCompletedRides, maxCompletedRides: card.maxCompletedRides,
    minTotalSpentMwk: card.minTotalSpentMwk, maxTotalSpentMwk: card.maxTotalSpentMwk,
  };
}

export default function MarketingShowcasesPage() {
  const queryClient = useQueryClient();
  const { data: cards = [], isLoading } = useQuery({ queryKey: ['marketingShowcases'], queryFn: () => getMarketingShowcases(true) });
  const { data: companies = [] } = useQuery({ queryKey: ['companies', 'marketingShowcases'], queryFn: getCompanies });
  const { data: colorOptions = [] } = useQuery({ queryKey: ['marketingShowcaseColors'], queryFn: getMarketingColorOptions });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<MarketingShowcaseCard | 'new' | null>(null);
  const [form, setForm] = useState<SaveMarketingShowcaseRequest>(defaults);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');
  const previewUrl = useMemo(() => image ? URL.createObjectURL(image) : editing !== 'new' ? editing?.imageUrl : undefined, [image, editing]);
  useEffect(() => () => { if (image && previewUrl) URL.revokeObjectURL(previewUrl); }, [image, previewUrl]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['marketingShowcases'] });
  const save = useMutation({
    mutationFn: async () => {
      const requestedActive = form.isActive;
      let card = editing === 'new' ? await createMarketingShowcase({ ...form, isActive: false }) : await updateMarketingShowcase(editing!.id, { ...form, isActive: image ? false : requestedActive });
      if (removeImage && editing !== 'new') { await removeMarketingShowcaseImage(card.id); }
      if (image) card = await uploadMarketingShowcaseImage(card.id, image);
      if (requestedActive && !card.isActive) card = await updateMarketingShowcase(card.id, { ...form, isActive: true });
      return card;
    },
    onSuccess: () => { refresh(); setEditing(null); setImage(null); setError(''); },
    onError: (reason) => setError(reason instanceof Error ? reason.message : 'Unable to save showcase'),
  });
  const deactivate = useMutation({ mutationFn: deactivateMarketingShowcase, onSuccess: refresh });
  const open = (card?: MarketingShowcaseCard) => { setEditing(card ?? 'new'); setForm(card ? toRequest(card) : defaults); setImage(null); setRemoveImage(false); setError(''); };
  const filtered = cards.filter((card) => `${card.heroText} ${card.supportingText}`.toLowerCase().includes(search.toLowerCase()) && (status === 'all' || statusOf(card).toLowerCase() === status));
  const counts = cards.reduce<Record<string, number>>((result, card) => { const key = statusOf(card).toLowerCase(); result[key] = (result[key] ?? 0) + 1; return result; }, {});
  const background = displayColor(form.backgroundStartColor, colorOptions, '#2563EB');
  const foreground = displayColor(form.textColor, colorOptions, '#FFFFFF');
  const contrast = Math.min(contrastRatio(foreground, background), contrastRatio(foreground, displayColor(form.backgroundEndColor, colorOptions, background)));
  const imagePresent = Boolean(previewUrl && !removeImage);
  const canPublish = imagePresent || contrast >= 4.5;
  const personalized = (value: string) => value.split('{firstName}').join('Paul').split('{sessionGreeting}').join('Welcome to Ecoride, Paul!');

  const field = (label: string, key: keyof SaveMarketingShowcaseRequest, inputOptions: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={labelClass}>{label}<input className={inputClass} {...inputOptions} value={(form[key] as string | number | undefined) ?? ''} onChange={(event) => setForm({ ...form, [key]: inputOptions.type === 'number' ? (event.target.value === '' ? undefined : Number(event.target.value)) : event.target.value })} /></label>
  );

  return <div className="space-y-4">
    <PageHeader title="Marketing Showcases" subtitle="Publish targeted Rider carousel content without an app release." right={<button className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => open()}>New showcase</button>} />
    <MetricsGrid>
      <MetricCard label="Active" value={counts.active ?? 0} /><MetricCard label="Scheduled" value={counts.scheduled ?? 0} />
      <MetricCard label="Inactive" value={counts.inactive ?? 0} /><MetricCard label="Expired" value={counts.expired ?? 0} />
    </MetricsGrid>
    <DataCard>
      <div className="flex flex-col gap-2 sm:flex-row"><input aria-label="Search showcases" className={inputClass} placeholder="Search copy" value={search} onChange={(event) => setSearch(event.target.value)} /><select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="scheduled">Scheduled</option><option value="inactive">Inactive</option><option value="expired">Expired</option></select></div>
      <ResponsiveDataSurface
        mobile={<>{filtered.map((card) => <article key={card.id} className="space-y-2 p-4"><div className="flex justify-between"><strong>{card.heroText}</strong><span className="text-xs">{statusOf(card)}</span></div><p className="text-xs text-muted-foreground">{card.supportingText}</p><button className="text-xs font-semibold text-primary" onClick={() => open(card)}>Edit</button></article>)}</>}
        desktop={<table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="p-3">Showcase</th><th>Status</th><th>Audience</th><th>Order</th><th className="text-right pr-3">Actions</th></tr></thead><tbody>{filtered.map((card) => <tr key={card.id} className="border-b border-border last:border-0"><td className="p-3"><strong>{card.heroText}</strong><p className="text-xs text-muted-foreground">{card.supportingText}</p></td><td>{statusOf(card)}</td><td>{card.audienceMode === 'allRiders' ? 'All riders' : `${card.audienceCompanyIds.length} companies`}</td><td>{card.displayOrder}</td><td className="space-x-3 pr-3 text-right"><button className="text-primary" onClick={() => open(card)}>Edit</button>{card.isActive && <button className="text-destructive" onClick={() => deactivate.mutate(card.id)}>Deactivate</button>}</td></tr>)}</tbody></table>}
      />
      {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading showcases…</p>}
    </DataCard>

    {editing && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-3 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="showcase-title">
      <form className="mx-auto grid max-w-6xl gap-5 rounded-xl bg-card p-5 shadow-2xl lg:grid-cols-[1fr_420px]" onSubmit={(event: FormEvent) => { event.preventDefault(); if (form.isActive && !canPublish) { setError('Text contrast must be at least 4.5:1 for a colour-only card.'); return; } save.mutate(); }}>
        <section className="space-y-4"><div className="flex items-center justify-between"><div><h2 id="showcase-title" className="text-lg font-semibold">{editing === 'new' ? 'New showcase' : 'Edit showcase'}</h2><p className="text-xs text-muted-foreground">Cards are saved as drafts before media upload and publication.</p></div><button type="button" className="text-muted-foreground" onClick={() => setEditing(null)}>Close</button></div>
          <div className="grid gap-3 sm:grid-cols-2">{field('Badge (40)', 'badgeText', { maxLength: 40 })}{field('Eyebrow (60)', 'eyebrowText', { maxLength: 60 })}</div>
          <label className={labelClass}>Hero copy (120)<textarea className={inputClass} maxLength={120} required value={form.heroText} onChange={(event) => setForm({ ...form, heroText: event.target.value })} /></label>
          <label className={labelClass}>Supporting copy (240)<textarea className={inputClass} maxLength={240} required value={form.supportingText} onChange={(event) => setForm({ ...form, supportingText: event.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-3">{field('Start colour/token', 'backgroundStartColor', { required: true, list: 'marketing-colors' })}{field('End colour/token', 'backgroundEndColor', { list: 'marketing-colors' })}{field('Text colour/token', 'textColor', { required: true, list: 'marketing-colors' })}</div>
          <datalist id="marketing-colors">{colorOptions.map((color) => <option key={color.name} value={color.name}>{color.value}</option>)}</datalist>
          <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Sponsor company<select className={inputClass} value={form.sponsorCompanyId ?? ''} onChange={(event) => setForm({ ...form, sponsorCompanyId: event.target.value || undefined })}><option value="">No sponsor</option>{companies.map((company) => <option value={company.id} key={company.id}>{company.companyName}</option>)}</select></label><label className={labelClass}>Audience<select className={inputClass} value={form.audienceMode} onChange={(event) => setForm({ ...form, audienceMode: event.target.value as SaveMarketingShowcaseRequest['audienceMode'], audienceCompanyIds: [] })}><option value="allRiders">All riders</option><option value="selectedCompanies">Selected companies</option></select></label></div>
          {form.audienceMode === 'selectedCompanies' && <fieldset className="grid max-h-36 gap-2 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-2"><legend className="px-1 text-xs">Audience companies</legend>{companies.map((company) => <label key={company.id} className="flex gap-2 text-sm"><input type="checkbox" checked={form.audienceCompanyIds.includes(company.id)} onChange={(event) => setForm({ ...form, audienceCompanyIds: event.target.checked ? [...form.audienceCompanyIds, company.id] : form.audienceCompanyIds.filter((id) => id !== company.id) })} />{company.companyName}</label>)}</fieldset>}
          <div className="grid gap-3 sm:grid-cols-3">{field('Latitude', 'targetLatitude', { type: 'number', step: 'any' })}{field('Longitude', 'targetLongitude', { type: 'number', step: 'any' })}{field('Radius (m)', 'targetRadiusMeters', { type: 'number', min: 1 })}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{field('Min rating', 'minRating', { type: 'number', min: 0, max: 5, step: .01 })}{field('Max rating', 'maxRating', { type: 'number', min: 0, max: 5, step: .01 })}{field('Min rides', 'minCompletedRides', { type: 'number', min: 0 })}{field('Max rides', 'maxCompletedRides', { type: 'number', min: 0 })}{field('Min spend MWK', 'minTotalSpentMwk', { type: 'number', min: 0 })}{field('Max spend MWK', 'maxTotalSpentMwk', { type: 'number', min: 0 })}{field('Display order', 'displayOrder', { type: 'number' })}</div>
          <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Starts at<input className={inputClass} type="datetime-local" value={form.startsAt?.slice(0, 16) ?? ''} onChange={(event) => setForm({ ...form, startsAt: event.target.value ? new Date(event.target.value).toISOString() : undefined })} /></label><label className={labelClass}>Ends at<input className={inputClass} type="datetime-local" value={form.endsAt?.slice(0, 16) ?? ''} onChange={(event) => setForm({ ...form, endsAt: event.target.value ? new Date(event.target.value).toISOString() : undefined })} /></label></div>
          <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Action type<select className={inputClass} value={form.action?.type ?? ''} onChange={(event) => setForm({ ...form, action: event.target.value ? { type: event.target.value as 'internalRoute' | 'externalUrl', target: event.target.value === 'internalRoute' ? '/' : 'https://' } : undefined })}><option value="">No action</option><option value="internalRoute">Rider route</option><option value="externalUrl">HTTPS URL</option></select></label>{form.action?.type === 'internalRoute' ? <label className={labelClass}>Rider route<select className={inputClass} value={form.action.target} onChange={(event) => setForm({ ...form, action: { type: 'internalRoute', target: event.target.value } })}>{routes.map((route) => <option key={route}>{route}</option>)}</select></label> : null}</div>
          {form.action?.type === 'externalUrl' && <label className={labelClass}>External HTTPS URL<input className={inputClass} type="url" pattern="https://.*" value={form.action.target} onChange={(event) => setForm({ ...form, action: { type: 'externalUrl', target: event.target.value } })} /></label>}
          <label className={labelClass}>Marketing image<input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { setImage(event.target.files?.[0] ?? null); setRemoveImage(false); }} /><span className="block font-normal">Recommended 1600×800 px · minimum 1200×600 · JPEG, PNG, or WebP · 5 MB max.</span></label>
          {editing !== 'new' && editing.imageUrl && <label className="flex gap-2 text-sm"><input type="checkbox" checked={removeImage} onChange={(event) => setRemoveImage(event.target.checked)} />Remove current image</label>}
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />Publish after saving and uploading</label>
          {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{error}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="rounded-md border border-border px-4 py-2 text-sm" onClick={() => setEditing(null)}>Cancel</button><button disabled={save.isPending} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{save.isPending ? 'Saving…' : 'Save showcase'}</button></div>
        </section>
        <aside className="lg:sticky lg:top-4 lg:self-start"><h3 className="mb-2 text-sm font-semibold">Rider App Widget</h3><div className="relative aspect-[2/1] overflow-hidden rounded-[24px] bg-gradient-to-br from-[var(--preview-start)] to-[var(--preview-end)] shadow-xl" style={{ '--preview-start': background, '--preview-end': displayColor(form.backgroundEndColor, colorOptions, background) } as React.CSSProperties}>{imagePresent && <img className="absolute inset-0 h-full w-full object-cover" src={previewUrl} alt="Marketing preview" />} {imagePresent && <div className="absolute inset-0 bg-black/40" />}<div className="pointer-events-none absolute inset-x-[12.5%] inset-y-[10%] rounded border border-dashed border-white/40" aria-hidden="true" /><div className="relative flex h-full flex-col p-5" style={{ color: foreground }}>{form.badgeText && <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs">{form.badgeText}</span>}<div className="mt-auto">{form.eyebrowText && <p className="text-xs font-bold uppercase tracking-wider opacity-90">{form.eyebrowText}</p>}<h4 className="line-clamp-2 text-xl font-bold">{personalized(form.heroText)}</h4><p className="line-clamp-2 text-sm font-semibold opacity-90">{personalized(form.supportingText)}</p></div>{form.action && <span className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-black/20">→</span>}</div></div><p className={`mt-2 text-xs ${!imagePresent && contrast < 4.5 ? 'text-destructive' : 'text-muted-foreground'}`}>Colour-only contrast: {contrast.toFixed(2)}:1 {!imagePresent && contrast < 4.5 ? '— publishing blocked' : ''}</p><p className="text-xs text-muted-foreground">Dashed guide marks the centered text-safe area. Preview uses cover cropping.</p></aside>
      </form>
    </div>}
  </div>;
}
