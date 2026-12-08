import React, { useEffect, useState } from 'react';
import { RefreshCw, Smartphone, CheckCircle2, Copy } from 'lucide-react';

export default function WhiteLabelAppsPanel() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [provisioningId, setProvisioningId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [isError, setIsError] = useState(false);
  const [provisionedStore, setProvisionedStore] = useState(null);
  const [copied, setCopied] = useState(false);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/app-requests');
      const data = await res.json();
      setRequests(data.requests || []);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const updateReqStatus = async (id, status) => {
    await fetch('/api/app-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    loadRequests();
  };

  const approveAndCreateStore = async (r) => {
    setIsError(false);
    setProvisionedStore(null);
    setCopied(false);
    setProvisioningId(r.id);
    setStatusMsg(`Creating store for ${r.brandName}...`);

    try {
      const res = await fetch('/api/provision-tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: r.brandName,
          ownerName: r.ownerName,
          email: r.email,
          currency: r.currency,
          logoUrl: r.logoUrl,
          primaryColor: r.primaryColor,
          accentColor: r.accentColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create store');

      await updateReqStatus(r.id, 'live');
      setProvisionedStore(data);
      setStatusMsg(`${r.brandName} is live!`);
    } catch (err) {
      setIsError(true);
      setStatusMsg(err.message);
    } finally {
      setProvisioningId('');
    }
  };

  const togglePauseStore = async (r) => {
    const nextPaused = r.status !== 'paused';
    setIsError(false);
    setProvisioningId(r.id);
    setStatusMsg(`${nextPaused ? 'Pausing' : 'Reactivating'} ${r.brandName}...`);
    try {
      const res = await fetch('/api/toggle-tenant-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandName: r.brandName, status: nextPaused ? 'paused' : 'active' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update store status');
      await updateReqStatus(r.id, nextPaused ? 'paused' : 'live');
      setStatusMsg(`${r.brandName} is now ${nextPaused ? 'paused' : 'live'}.`);
    } catch (err) {
      setIsError(true);
      setStatusMsg(err.message);
    } finally {
      setProvisioningId('');
    }
  };

  const copyDetails = async () => {
    if (!provisionedStore) return;
    const text =
      `Hi! Your ${provisionedStore.shopName} store is live:\n` +
      `Store URL: ${provisionedStore.liveUrl}\n` +
      `Owner Email: ${provisionedStore.ownerEmail}\n` +
      `Password: ${provisionedStore.tempPassword}`;
    await navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-white p-6 dark:bg-[#161619]">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-bold text-fg">Incoming White-Label App Requests</h2>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-fg-muted hover:text-fg"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {statusMsg && (
          <div
            className={`mb-4 rounded-xl border p-4 text-xs ${
              isError
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {!isError && <CheckCircle2 className="h-4 w-4" />}
              <span>{statusMsg}</span>
            </div>

            {provisionedStore && (
              <div className="mt-3 space-y-2 rounded-lg bg-canvas p-3 text-fg">
                <p>
                  <span className="text-fg-muted">Store URL:</span>{' '}
                  <a
                    href={provisionedStore.liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-indigo-400 underline"
                  >
                    {provisionedStore.liveUrl}
                  </a>
                </p>
                <p>
                  <span className="text-fg-muted">Owner Email:</span> {provisionedStore.ownerEmail}
                </p>
                <p>
                  <span className="text-fg-muted">Auto-Generated Password:</span>{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono">
                    {provisionedStore.tempPassword}
                  </code>
                </p>
                <p>
                  <span className="text-fg-muted">Android APK Build:</span>{' '}
                  {provisionedStore.apkBuildTriggered ? (
                    <span className="font-medium text-emerald-400">Triggered (ready in ~2–3 mins)</span>
                  ) : (
                    <span className="font-medium text-amber-400">
                      Not triggered ({provisionedStore.apkBuildError || 'unknown error'})
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={copyDetails}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-canvas"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? 'Copied!' : 'Copy Details to Send'}
                </button>
              </div>
            )}
          </div>
        )}

        {!requests.length ? (
          <p className="text-sm text-fg-muted">
            No white-label app requests yet. Requests submitted on aivanguardd.com/apps will appear here.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-canvas p-4"
              >
                <div className="flex items-center gap-3">
                  {r.logoUrl ? (
                    <img
                      src={r.logoUrl}
                      alt={`${r.brandName} logo`}
                      className="h-10 w-10 rounded-xl border border-line object-cover shrink-0"
                    />
                  ) : null}
                  <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-fg">{r.brandName}</strong>
                    <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-fg-muted">
                      {r.currency}
                    </span>
                    <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-400">
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    {r.ownerName} · {r.email} {r.phone ? `· ${r.phone}` : ''}
                  </p>
                  {r.notes && <p className="mt-1 text-xs text-fg-muted">{r.notes}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={r.status}
                    onChange={(e) => updateReqStatus(r.id, e.target.value)}
                    className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-fg dark:bg-[#161619]"
                  >
                    <option value="new">New</option>
                    <option value="building">Building</option>
                    <option value="live">Live</option>
                    <option value="paused">Paused</option>
                  </select>
                  {(r.status === 'live' || r.status === 'paused') && (
                    <button
                      type="button"
                      disabled={provisioningId === r.id}
                      onClick={() => togglePauseStore(r)}
                      className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-fg hover:bg-surface-subtle disabled:opacity-50"
                    >
                      {r.status === 'paused' ? 'Reactivate' : 'Pause'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={provisioningId === r.id}
                    onClick={() => approveAndCreateStore(r)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {provisioningId === r.id ? 'Creating...' : 'Approve & Create Store'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
