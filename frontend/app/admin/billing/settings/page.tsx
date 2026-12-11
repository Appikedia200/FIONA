'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings as SettingsIcon, ArrowLeft, Save, RefreshCw } from 'lucide-react';

interface BillingSettings {
  btcWallet: string;
  usdtWallet: string;
  priceUsdt: number;
  priceBtc: number;
}

export default function BillingSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculatingBtc, setCalculatingBtc] = useState(false);
  const [settings, setSettings] = useState<BillingSettings>({
    btcWallet: '',
    usdtWallet: '',
    priceUsdt: 50,
    priceBtc: 0.0005,
  });

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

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

  const calculateBtcPrice = async () => {
    if (!settings.priceUsdt || settings.priceUsdt <= 0) {
      alert('Please enter a valid USDT price first');
      return;
    }

    setCalculatingBtc(true);
    try {
      // Fetch live BTC/USDT rate from Binance
      const response = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT');
      const data = await response.json();
      
      if (data.price) {
        const btcPriceInUsdt = parseFloat(data.price);
        const btcAmount = settings.priceUsdt / btcPriceInUsdt;
        
        setSettings({
          ...settings,
          priceBtc: parseFloat(btcAmount.toFixed(8)),
        });
        
        alert(`BTC price calculated: ${btcAmount.toFixed(8)} BTC (1 BTC = $${btcPriceInUsdt.toFixed(2)} USDT)`);
      } else {
        alert('Failed to fetch BTC price');
      }
    } catch (error: any) {
      console.error('Calculate BTC error:', error);
      alert('Failed to fetch live BTC price: ' + error.message);
    } finally {
      setCalculatingBtc(false);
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
            Set USDT price and auto-calculate BTC using live exchange rate
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                Price in USDT (per month)
              </label>
              <input
                type="number"
                step="0.01"
                value={settings.priceUsdt}
                onChange={(e) => setSettings({ ...settings, priceUsdt: parseFloat(e.target.value) })}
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

            <div>
              <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '8px' }}>
                Price in BTC (per month)
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="number"
                  step="0.00000001"
                  value={settings.priceBtc}
                  onChange={(e) => setSettings({ ...settings, priceBtc: parseFloat(e.target.value) })}
                  style={{
                    flex: 1,
                    backgroundColor: '#0C0E14',
                    border: '1px solid #1E2433',
                    borderRadius: '6px',
                    padding: '12px',
                    color: '#E2E8F0',
                    fontSize: '14px',
                  }}
                  required
                />
                <button
                  type="button"
                  onClick={calculateBtcPrice}
                  disabled={calculatingBtc}
                  style={{
                    backgroundColor: calculatingBtc ? '#1E293B' : '#3B82F6',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '12px',
                    color: '#FFFFFF',
                    cursor: calculatingBtc ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  title="Auto-calculate BTC from USDT using live exchange rate"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
              <p style={{ fontSize: '11px', color: '#64748B', marginTop: '6px' }}>
                Click <RefreshCw size={12} style={{ display: 'inline', verticalAlign: 'middle' }} /> to auto-calculate from USDT
              </p>
            </div>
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
