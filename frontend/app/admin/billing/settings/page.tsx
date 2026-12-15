'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings as SettingsIcon, ArrowLeft, Save } from 'lucide-react';

interface BillingSettings {
  btcWallet: string;
  usdtWallet: string;
  priceUsdt: number;
  priceBtc: number;
  adminNotificationChatId: string;
}

export default function BillingSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // CHANGE 1: Two new state variables
  const [btcRate, setBtcRate] = useState(0);
  const [fetchingRate, setFetchingRate] = useState(false);
  const [settings, setSettings] = useState<BillingSettings>({
    btcWallet: '',
    usdtWallet: '',
    priceUsdt: 50,
    priceBtc: 0.0005,
    adminNotificationChatId: '',
  });

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  // CHANGE 3: Call fetchBtcRate on page load
  useEffect(() => {
    fetchSettings();
    fetchBtcRate();
  }, []);

  // CHANGE 2: Fetch live BTC price from Binance
  const fetchBtcRate = async () => {
    try {
      setFetchingRate(true);
      const res = await fetch(`${API}/api/admin/billing/btc-rate`, { headers: authHeaders() });
      const data = await res.json();
      const rate = data.rate;
      setBtcRate(rate);
      return rate;
    } catch (err) {
      console.error('Failed to fetch BTC rate:', err);
      return 0;
    } finally {
      setFetchingRate(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch(`${API}/api/admin/billing/settings`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
      }
    } catch (err) {
      console.error('Fetch settings error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const res = await fetch(`${API}/api/admin/billing/settings`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(settings),
      });

      const data = await res.json();

      if (data.success) {
        alert('Settings saved successfully!');
      } else {
        alert(data.error || 'Failed to save settings');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '32px 24px', maxWidth: '800px', margin: '0 auto' }}>
        <div style={{ color: '#64748B', textAlign: 'center' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px 24px', maxWidth: '800px', margin: '0 auto' }}>
      <button
        onClick={() => router.back()}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: 'transparent',
          border: 'none',
          color: '#64748B',
          cursor: 'pointer',
          padding: '8px 0',
          marginBottom: '24px',
          fontFamily: 'Inter, sans-serif',
          fontSize: '14px',
        }}
      >
        <ArrowLeft size={18} />
        Back
      </button>

      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>
          Billing Settings
        </h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Configure wallet addresses and subscription pricing
        </p>
      </div>

      <form onSubmit={handleSave}>
        <div
          style={{
            backgroundColor: '#12151E',
            border: '1px solid #1E2433',
            borderRadius: '12px',
            padding: '32px',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
            <SettingsIcon size={24} color="#3B82F6" />
            <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>
              Wallet Addresses
            </h2>
          </div>

          <div style={{ display: 'grid', gap: '20px' }}>
            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                BTC Wallet Address
              </label>
              <input
                type="text"
                value={settings.btcWallet}
                onChange={(e) => setSettings({ ...settings, btcWallet: e.target.value })}
                placeholder="bc1q..."
                style={{
                  width: '100%',
                  backgroundColor: '#0C0E14',
                  border: '1px solid #1E2433',
                  borderRadius: '6px',
                  padding: '12px',
                  color: '#E2E8F0',
                  fontSize: '14px',
                  fontFamily: 'monospace',
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                USDT Wallet Address (TRC20)
              </label>
              <input
                type="text"
                value={settings.usdtWallet}
                onChange={(e) => setSettings({ ...settings, usdtWallet: e.target.value })}
                placeholder="T..."
                style={{
                  width: '100%',
                  backgroundColor: '#0C0E14',
                  border: '1px solid #1E2433',
                  borderRadius: '6px',
                  padding: '12px',
                  color: '#E2E8F0',
                  fontSize: '14px',
                  fontFamily: 'monospace',
                }}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#12151E',
            border: '1px solid #1E2433',
            borderRadius: '12px',
            padding: '32px',
            marginBottom: '24px',
          }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#E2E8F0', marginBottom: '8px' }}>
            Monthly Pricing
          </h2>
          <p style={{ fontSize: '12px', color: '#64748B', marginBottom: '24px' }}>
            Set USDT price — BTC equivalent is auto-calculated from live Binance rate
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            {/* USDT Price */}
            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                Price in USDT (per month)
              </label>
              <input
                type="number"
                step="0.01"
                value={settings.priceUsdt}
                // CHANGE 4: Auto-calculate BTC when USDT price changes
                onChange={(e) => {
                  const usdt = parseFloat(e.target.value) || 0;
                  setSettings(prev => ({
                    ...prev,
                    priceUsdt: usdt,
                    priceBtc: btcRate > 0 ? parseFloat((usdt / btcRate).toFixed(8)) : prev.priceBtc,
                  }));
                }}
                style={{
                  width: '100%',
                  backgroundColor: '#0C0E14',
                  border: '1px solid #1E2433',
                  borderRadius: '6px',
                  padding: '12px',
                  color: '#E2E8F0',
                  fontSize: '14px',
                }}
                required
              />
            </div>

            {/* CHANGE 5: BTC price read-only with live rate display and Sync button */}
            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                Price in BTC (per month) — auto-calculated
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="number"
                  step="0.00000001"
                  value={settings.priceBtc}
                  readOnly
                  style={{
                    width: '100%',
                    backgroundColor: '#0C0E14',
                    border: '1px solid #1E2433',
                    borderRadius: '6px',
                    padding: '12px',
                    color: '#94A3B8',
                    fontSize: '14px',
                    cursor: 'not-allowed',
                  }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    const rate = await fetchBtcRate();
                    if (rate > 0) {
                      setSettings(prev => ({
                        ...prev,
                        priceBtc: parseFloat((prev.priceUsdt / rate).toFixed(8)),
                      }));
                    }
                  }}
                  style={{
                    backgroundColor: '#1E2433',
                    border: '1px solid #2D3748',
                    borderRadius: '6px',
                    padding: '12px 16px',
                    color: '#64748B',
                    fontSize: '12px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fetchingRate ? '...' : '↻ Sync'}
                </button>
              </div>
              {btcRate > 0 && (
                <p style={{ fontSize: '11px', color: '#475569', marginTop: '6px' }}>
                  1 BTC = ${btcRate.toLocaleString()} USDT (Binance live rate)
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Admin Notification Chat ID */}
        <div style={{ backgroundColor: '#1E293B', borderRadius: '12px', padding: '24px', marginBottom: '24px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#F1F5F9', marginBottom: '16px' }}>
            🔔 Admin Notifications
          </h3>
          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, color: '#94A3B8', marginBottom: '6px' }}>
              Telegram Chat ID for Payment Alerts
            </label>
            <input
              type="text"
              value={settings.adminNotificationChatId}
              onChange={e => setSettings(prev => ({ ...prev, adminNotificationChatId: e.target.value }))}
              placeholder="e.g. 123456789"
              style={{
                width: '100%',
                backgroundColor: '#0F172A',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '14px',
                color: '#F1F5F9',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <p style={{ fontSize: '11px', color: '#475569', marginTop: '6px' }}>
              The bot will send a notification to this Telegram chat ID when a payment is detected.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{
            width: '100%',
            backgroundColor: saving ? '#1E293B' : '#10B981',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            padding: '14px',
            fontSize: '14px',
            fontWeight: 500,
            cursor: saving ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <Save size={16} />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
