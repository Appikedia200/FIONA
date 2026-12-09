'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DollarSign, ArrowLeft, CheckCircle, Clock, XCircle, Calendar, Infinity } from 'lucide-react';

interface Subscription {
  status: string;
  isLifetime: boolean;
  expiresAt: string | null;
  daysLeft: number | null;
}

interface Payment {
  id: string;
  amount: number;
  currency: string;
  txHash: string;
  status: string;
  subscriptionMonths: number;
  createdAt: string;
  confirmedAt: string | null;
}

interface Wallets {
  btc: string | null;
  usdt: string | null;
  priceUsdt: number;
  priceBtc: number;
}

export default function BillingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [wallets, setWallets] = useState<Wallets | null>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    currency: 'USDT',
    amount: '',
    txHash: '',
    months: '1',
  });
  const [error, setError] = useState('');

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API}/api/technician/billing/status`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setSubscription(data.subscription);
        setPayments(data.payments || []);
        setWallets(data.wallets);
      }
    } catch (err: any) {
      console.error('Fetch billing error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch(`${API}/api/technician/billing/payment`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          currency: form.currency,
          amount: parseFloat(form.amount),
          txHash: form.txHash,
          subscriptionMonths: parseInt(form.months, 10),
        }),
      });

      const data = await res.json();

      if (data.success) {
        setShowPaymentForm(false);
        setForm({ currency: 'USDT', amount: '', txHash: '', months: '1' });
        fetchStatus();
      } else {
        setError(data.error || 'Failed to submit payment');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusColor = (status: string) => {
    if (status === 'ACTIVE') return '#10B981';
    if (status === 'PENDING') return '#F59E0B';
    if (status === 'EXPIRED') return '#EF4444';
    return '#64748B';
  };

  const getPaymentStatusColor = (status: string) => {
    if (status === 'CONFIRMED') return '#10B981';
    if (status === 'PENDING') return '#F59E0B';
    if (status === 'REJECTED') return '#EF4444';
    return '#64748B';
  };

  if (loading) {
    return (
      <div style={{ padding: '32px 24px', maxWidth: '1200px', margin: '0 auto' }}>
        <div style={{ color: '#64748B', textAlign: 'center' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px 24px', maxWidth: '1200px', margin: '0 auto' }}>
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
          Subscription & Billing
        </h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Manage your subscription and payment history
        </p>
      </div>

      {/* Subscription Status Card */}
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
          <DollarSign size={28} color="#3B82F6" />
          <h2 style={{ fontSize: '20px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>
            Subscription Status
          </h2>
        </div>

        {subscription ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px' }}>
            <div>
              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>Status</div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  backgroundColor: `${getStatusColor(subscription.status)}20`,
                  color: getStatusColor(subscription.status),
                  fontSize: '14px',
                  fontWeight: 500,
                }}
              >
                {subscription.status === 'ACTIVE' && <CheckCircle size={16} />}
                {subscription.status === 'PENDING' && <Clock size={16} />}
                {subscription.status === 'EXPIRED' && <XCircle size={16} />}
                {subscription.status}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>Type</div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '14px',
                  color: subscription.isLifetime ? '#10B981' : '#E2E8F0',
                }}
              >
                {subscription.isLifetime ? (
                  <>
                    <Infinity size={16} />
                    Lifetime
                  </>
                ) : (
                  <>
                    <Calendar size={16} />
                    Monthly
                  </>
                )}
              </div>
            </div>

            {!subscription.isLifetime && subscription.expiresAt && (
              <div>
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>Days Remaining</div>
                <div style={{ fontSize: '24px', fontWeight: 600, color: '#E2E8F0' }}>
                  {subscription.daysLeft !== null ? subscription.daysLeft : '—'}
                </div>
              </div>
            )}

            {!subscription.isLifetime && subscription.expiresAt && (
              <div>
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>Expires On</div>
                <div style={{ fontSize: '14px', color: '#E2E8F0' }}>
                  {new Date(subscription.expiresAt).toLocaleDateString()}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>
            No active subscription. Submit a payment to get started.
          </div>
        )}
      </div>

      {/* Payment Wallets */}
      {wallets && (
        <div
          style={{
            backgroundColor: '#12151E',
            border: '1px solid #1E2433',
            borderRadius: '12px',
            padding: '32px',
            marginBottom: '24px',
          }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#E2E8F0', marginBottom: '24px' }}>
            Payment Information
          </h2>

          <div style={{ display: 'grid', gap: '20px', marginBottom: '24px' }}>
            {wallets.btc && (
              <div>
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>
                  BTC Wallet (₿{wallets.priceBtc} per month)
                </div>
                <div
                  style={{
                    backgroundColor: '#0C0E14',
                    border: '1px solid #1E2433',
                    borderRadius: '6px',
                    padding: '12px',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    color: '#E2E8F0',
                    wordBreak: 'break-all',
                  }}
                >
                  {wallets.btc}
                </div>
              </div>
            )}

            {wallets.usdt && (
              <div>
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>
                  USDT Wallet (${wallets.priceUsdt} per month)
                </div>
                <div
                  style={{
                    backgroundColor: '#0C0E14',
                    border: '1px solid #1E2433',
                    borderRadius: '6px',
                    padding: '12px',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    color: '#E2E8F0',
                    wordBreak: 'break-all',
                  }}
                >
                  {wallets.usdt}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setShowPaymentForm(!showPaymentForm)}
            style={{
              backgroundColor: '#3B82F6',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '12px 24px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {showPaymentForm ? 'Cancel' : 'Submit Payment Proof'}
          </button>

          {showPaymentForm && (
            <form onSubmit={handleSubmit} style={{ marginTop: '24px' }}>
              {error && (
                <div
                  style={{
                    backgroundColor: '#7F1D1D',
                    color: '#FCA5A5',
                    padding: '12px',
                    borderRadius: '6px',
                    fontSize: '14px',
                    marginBottom: '16px',
                  }}
                >
                  {error}
                </div>
              )}

              <div style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '6px' }}>
                    Currency
                  </label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value })}
                    style={{
                      width: '100%',
                      backgroundColor: '#0C0E14',
                      border: '1px solid #1E2433',
                      borderRadius: '6px',
                      padding: '10px',
                      color: '#E2E8F0',
                      fontSize: '14px',
                    }}
                    required
                  >
                    <option value="USDT">USDT</option>
                    <option value="BTC">BTC</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '6px' }}>
                    Amount
                  </label>
                  <input
                    type="number"
                    step="0.00000001"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder={form.currency === 'BTC' ? '0.0005' : '50'}
                    style={{
                      width: '100%',
                      backgroundColor: '#0C0E14',
                      border: '1px solid #1E2433',
                      borderRadius: '6px',
                      padding: '10px',
                      color: '#E2E8F0',
                      fontSize: '14px',
                    }}
                    required
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '6px' }}>
                    Transaction Hash
                  </label>
                  <input
                    type="text"
                    value={form.txHash}
                    onChange={(e) => setForm({ ...form, txHash: e.target.value })}
                    placeholder="0x..."
                    style={{
                      width: '100%',
                      backgroundColor: '#0C0E14',
                      border: '1px solid #1E2433',
                      borderRadius: '6px',
                      padding: '10px',
                      color: '#E2E8F0',
                      fontSize: '14px',
                      fontFamily: 'monospace',
                    }}
                    required
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', color: '#64748B', display: 'block', marginBottom: '6px' }}>
                    Subscription Duration (Months)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={form.months}
                    onChange={(e) => setForm({ ...form, months: e.target.value })}
                    style={{
                      width: '100%',
                      backgroundColor: '#0C0E14',
                      border: '1px solid #1E2433',
                      borderRadius: '6px',
                      padding: '10px',
                      color: '#E2E8F0',
                      fontSize: '14px',
                    }}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    backgroundColor: submitting ? '#1E293B' : '#10B981',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {submitting ? 'Submitting...' : 'Submit Payment'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Payment History */}
      <div
        style={{
          backgroundColor: '#12151E',
          border: '1px solid #1E2433',
          borderRadius: '12px',
          padding: '32px',
        }}
      >
        <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#E2E8F0', marginBottom: '24px' }}>
          Payment History
        </h2>

        {payments.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>
            No payment history yet
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {payments.map((payment) => (
              <div
                key={payment.id}
                style={{
                  backgroundColor: '#0C0E14',
                  border: '1px solid #1E2433',
                  borderRadius: '8px',
                  padding: '16px',
                  display: 'grid',
                  gridTemplateColumns: 'auto 1fr auto',
                  gap: '16px',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '4px' }}>Amount</div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: '#E2E8F0' }}>
                    {payment.amount} {payment.currency}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '4px' }}>Transaction</div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#64748B',
                      fontFamily: 'monospace',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {payment.txHash.slice(0, 20)}...
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
                    {new Date(payment.createdAt).toLocaleString()}
                  </div>
                </div>

                <div
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    backgroundColor: `${getPaymentStatusColor(payment.status)}20`,
                    color: getPaymentStatusColor(payment.status),
                    fontSize: '12px',
                    fontWeight: 500,
                  }}
                >
                  {payment.status}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
