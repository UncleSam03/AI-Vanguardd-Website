import React, { useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Smartphone, Send } from 'lucide-react';

export default function WhiteLabelAppsPanel() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  const [apiUrl, setApiUrl] = useState('https://apparel-shop-api.samukeliso.workers.dev');
  const [masterKey, setMasterKey] = useState(() => localStorage.getItem('aiVanguardMasterKey') || '');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [credStatus, setCredStatus] = useState('');
  const [credError, setCredError] = useState(false);
  const [provisioningId, setProvisioningId] = useState('');
  const [copyText, setCopyText] = useState('');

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

  const generateTempPassword = (ownerName, brandName) => {
    const base = (ownerName || brandName || 'Owner')
      .trim()
      .split(/\s+/)[0]
      .replace(/[^a-zA-Z0-9]/g, '');
    const prefix = base ? base.charAt(0).toUpperCase() + base.slice(1).toLowerCase() : 'Owner';
    const suffix = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${suffix}!`;
  };

  const approveAndProvision = async (r) => {
    setCredError(false);
    const key =
      masterKey.trim() ||
      window.prompt('Enter your Master OWNER_KEY (saved locally for next time):')?.trim() ||
      '';
    if (!key) {
      setCredError(true);
      setCredStatus('Master OWNER_KEY is required to approve & provision.');
      return;
    }
    if (key !== masterKey.trim()) {
      setMasterKey(key);
      localStorage.setItem('aiVanguardMasterKey', key);
    }
    const tenantId = (r.brandName || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!tenantId) {
      setCredError(true);
      setCredStatus('Invalid brand name for tenant slug.');
      return;
    }
    const tempPassword = ownerPassword || generateTempPassword(r.ownerName, r.brandName);
    setProvisioningId(r.id);
    setCredStatus(`Provisioning ${r.brandName} (${tenantId})...`);
    try {
      const res = await fetch(`${apiUrl.trim().replace(/\/+$/, '')}/api/tenants`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Key': key,
        },
        body: JSON.stringify({
          tenantId,
          shopName: r.brandName,
          currency: r.currency || 'ZAR',
          logoUrl: r.logoUrl || '',
          primaryColor: r.primaryColor || '#111111',
          accentColor: r.accentColor || '#6366f1',
          ownerEmail: r.email,
          ownerPassword: tempPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to provision tenant');
      await updateReqStatus(r.id, 'live');
      const liveUrl = `https://apparel-shop-web.samukeliso.workers.dev/?tenant=${tenantId}`;
      const summary = `Store: ${r.brandName}\nLive URL: ${liveUrl}\nOwner Email: ${r.email}\nTemp Password: ${tempPassword}`;
      setCopyText(summary);
      setCredStatus(`Provisioned ${r.brandName}! Live at ${liveUrl}`);
    } catch (err) {
      setCredError(true);
      setCredStatus(err.message);
    } finally {
      setProvisioningId('');
    }
  };

  const issueOwnerCredentials = async (e) => {
    e.preventDefault();
    setCredStatus('');
    try {
      const res = await fetch('/api/owner-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiUrl: apiUrl.trim(),
          masterKey: masterKey.trim(),
          ownerEmail: ownerEmail.trim(),
          ownerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to set credentials');
      if (data.emailed) {
        setCredStatus(`Credentials set & emailed to ${data.ownerEmail}!`);
      } else {
        setCredStatus(`Credentials set for ${data.ownerEmail}! (${data.emailNote || 'Email draft ready'})`);
        setCopyText(data.copyText || '');
        if (data.mailtoUrl) window.open(data.mailtoUrl, '_blank');
      }
      setOwnerPassword('');
    } catch (err) {
      setCredStatus(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Incoming White-Label App Requests */}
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

        {credStatus && (
          <div
            className={`mb-4 rounded-xl border p-3 text-xs ${
              credError
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            <p className="font-medium">{credStatus}</p>
            {copyText && (
              <div className="mt-2">
                <pre className="whitespace-pre-wrap rounded-lg bg-canvas p-2 text-[11px] text-fg">
                  {copyText}
                </pre>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(copyText)}
                  className="mt-2 rounded-lg bg-fg px-3 py-1 text-[11px] font-semibold text-canvas"
                >
                  Copy Login Details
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

                <div className="flex items-center gap-2">
                  <select
                    value={r.status}
                    onChange={(e) => updateReqStatus(r.id, e.target.value)}
                    className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-fg dark:bg-[#161619]"
                  >
                    <option value="new">New</option>
                    <option value="building">Building</option>
                    <option value="live">Live</option>
                  </select>
                  <button
                    type="button"
                    disabled={provisioningId === r.id}
                    onClick={() => approveAndProvision(r)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {provisioningId === r.id ? 'Provisioning...' : 'Approve & Provision'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOwnerEmail(r.email)}
                    className="rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-canvas"
                  >
                    Use Email
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Issue / Update Owner Login Credentials */}
      <div className="rounded-2xl border border-line bg-white p-6 dark:bg-[#161619]">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-emerald-500" />
          <h2 className="text-lg font-bold text-fg">Issue / Update Store Owner Credentials</h2>
        </div>
        <p className="mb-4 text-xs text-fg-muted">
          Set the initial email &amp; password for a store owner (e.g. Fides Apparell or a new client). They can change their password anytime inside their Owner Dashboard.
        </p>

        <form onSubmit={issueOwnerCredentials} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="url"
            required
            placeholder="Store Worker API URL"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-fg sm:col-span-2"
          />
          <input
            type="password"
            required
            placeholder="Your Master OWNER_KEY"
            value={masterKey}
            onChange={(e) => setMasterKey(e.target.value)}
            className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-fg sm:col-span-2"
          />
          <input
            type="email"
            required
            placeholder="Owner Email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-fg"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Temporary Password (min 6 chars)"
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-fg"
          />
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <Send className="h-4 w-4" />
              Set Owner Credentials
            </button>
            {credStatus && <p className="text-xs text-emerald-500">{credStatus}</p>}
            {copyText && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(copyText);
                  setCredStatus('Copied credentials message to clipboard!');
                }}
                className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-subtle"
              >
                Copy Credentials
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
