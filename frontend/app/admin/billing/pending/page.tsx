'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, CheckCircle, XCircle, ArrowLeft, ExternalLink } from 'lucide-react';

interface Payment {
  id: string;
  amount: number;
  currency: string;
  txHash: string;
  subscriptionMonths: number;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string | null;
  };
}

export default function PendingPaymentsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [processing, setProcessing] = useState<string | null>(null);

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  const fetchPayments = async () => {
    try {
      const res = await fetch(`${API}/api/admin/billing/payments/pending`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setPayments(data.payments);
      }
    } catch (err) {
      console.error('Fetch payments error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const handleConfirm = async (paymentId: string) => {
    if (!confirm('Confirm this payment? This will activate/extend the user\'s subscription.')) return;

    setProcessing(paymentId);
    try {
      const res = await fetch(`${API}/api/admin/billing/payments/${paymentId}/confirm`, {
        method: 'POST',
        headers: authHeaders(),
      });

      const data = await res.json();

      if (data.success) {
        alert('Payment confirmed and subscription activated!');
        fetchPayments();
      } else {
        alert(data.error || 'Failed to confirm payment');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (paymentId: string) => {
    if (!confirm('Reject this payment? This action cannot be undone.')) return;

    setProcessing(paymentId);
    try {
      const res = await fetch(`${API}/api/admin/billing/payments/${paymentId}/reject`, {
        method: 'POST',
        headers: authHeaders(),
      });

      const data = await res.json();

      if (data.success) {
        alert('Payment rejected');
        fetchPayments();
      } else {
        alert(data.error || 'Failed to reject payment');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(null);
    }
  };

  const getExplorerUrl = (currency: string, txHash: string) => {
    if (currency === 'BTC') {
      return `https://blockchair.com/bitcoin/transaction/${txHash}`;
    } else if (currency === 'USDT') {
      return `https://etherscan.io/tx/${txHash}`;
    }
    return null;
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
          Pending Payments
        </h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Review and approve payment submissions
        </p>
      </div>

      {payments.length === 0 ? (
        <div
          style={{
            backgroundColor: '#12151E',
            border: '1px solid #1E2433',
            borderRadius: '12px',
            padding: '64px 32px',
            textAlign: 'center',
          }}
        >
          <Clock size={48} color="#64748B" style={{ margin: '0 auto 16px' }} />
          <div style={{ fontSize: '16px', color: '#64748B' }}>No pending payments</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {payments.map((payment) => (
            <div
              key={payment.id}
              style={{
                backgroundColor: '#12151E',
                border: '1px solid #1E2433',
                borderRadius: '12px',
                padding: '24px',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '24px', marginBottom: '20px' }}>
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: '#E2E8F0', marginBottom: '8px' }}>
                    {payment.user.email}
                  </div>
                  {payment.user.fullName && (
                    <div style={{ fontSize: '14px', color: '#64748B', marginBottom: '12px' }}>
                      {payment.user.fullName}
                    </div>
                  )}
                  <div style={{ fontSize: '12px', color: '#64748B' }}>
                    Submitted {new Date(payment.createdAt).toLocaleString()}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0' }}>
                    {payment.amount} {payment.currency}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    {payment.subscriptionMonths} month{payment.subscriptionMonths > 1 ? 's' : ''}
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#0C0E14',
                  border: '1px solid #1E2433',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: '20px',
                }}
              >
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>Transaction Hash</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      flex: 1,
                      fontFamily: 'monospace',
                      fontSize: '13px',
                      color: '#E2E8F0',
                      wordBreak: 'break-all',
                    }}
                  >
                    {payment.txHash}
                  </div>
                  {getExplorerUrl(payment.currency, payment.txHash) && (
                    <a
                      href={getExplorerUrl(payment.currency, payment.txHash)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        color: '#3B82F6',
                        fontSize: '12px',
                        textDecoration: 'none',
                      }}
                    >
                      <ExternalLink size={14} />
                      Verify
                    </a>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  onClick={() => handleConfirm(payment.id)}
                  disabled={processing === payment.id}
                  style={{
                    flex: 1,
                    backgroundColor: processing === payment.id ? '#1E293B' : '#10B981',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: processing === payment.id ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle size={16} />
                  {processing === payment.id ? 'Processing...' : 'Confirm Payment'}
                </button>

                <button
                  onClick={() => handleReject(payment.id)}
                  disabled={processing === payment.id}
                  style={{
                    flex: 1,
                    backgroundColor: processing === payment.id ? '#1E293B' : '#EF4444',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: processing === payment.id ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <XCircle size={16} />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
