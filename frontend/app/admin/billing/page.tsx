'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DollarSign, Users, Clock, CheckCircle, XCircle, Settings as SettingsIcon, Infinity, Trash2 } from 'lucide-react';
import Link from 'next/link';

interface Technician {
  id: string;
  email: string;
  fullName: string | null;
  subscription: {
    status: string;
    isLifetime: boolean;
    expiresAt: string | null;
  } | null;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
  loginSessions: Array<{
    id: string;
    ip: string;
    deviceType: string;
    loggedInAt: string;
  }>;
}

export default function AdminBillingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [selectedUser, setSelectedUser] = useState<Technician | null>(null);

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  const fetchData = async () => {
    try {
      const [overviewRes, pendingRes] = await Promise.all([
        fetch(`${API}/api/admin/billing/overview`, { headers: authHeaders() }),
        fetch(`${API}/api/admin/billing/payments/pending`, { headers: authHeaders() }),
      ]);

      const overviewData = await overviewRes.json();
      const pendingData = await pendingRes.json();

      if (overviewData.success) {
        setTechnicians(overviewData.technicians);
      }

      if (pendingData.success) {
        setPendingCount(pendingData.payments.length);
      }
    } catch (err) {
      console.error('Fetch billing data error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    // Check for ?user= query parameter
    const params = new URLSearchParams(window.location.search);
    const userId = params.get('user');
    
    if (userId && technicians.length > 0) {
      const user = technicians.find(t => t.id === userId);
      if (user) {
        setSelectedUser(user);
      }
    }
  }, [technicians]);

  const getStatusColor = (status: string) => {
    if (status === 'ACTIVE') return '#10B981';
    if (status === 'PENDING') return '#F59E0B';
    if (status === 'EXPIRED') return '#EF4444';
    return '#64748B';
  };

  const getDaysLeft = (expiresAt: string | null, isLifetime: boolean) => {
    if (isLifetime) return 'Lifetime';
    if (!expiresAt) return '—';
    const diff = new Date(expiresAt).getTime() - Date.now();
    const days = Math.max(0, Math.ceil(diff / 86400000));
    return `${days} days`;
  };

  const handleClearDevice = async (userId: string) => {
    if (!confirm('Clear device lock for this user? They will be able to login from a new device.')) return;

    try {
      const res = await fetch(`${API}/api/admin/billing/users/${userId}/device`, {
        method: 'DELETE',
        headers: authHeaders(),
      });

      const data = await res.json();

      if (data.success) {
        alert('Device lock cleared successfully');
        fetchData();
      } else {
        alert(data.error || 'Failed to clear device');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleGrantLifetime = async (userId: string) => {
    if (!confirm('Grant lifetime subscription to this user?')) return;

    try {
      const res = await fetch(`${API}/api/admin/billing/users/${userId}/lifetime`, {
        method: 'POST',
        headers: authHeaders(),
      });

      const data = await res.json();

      if (data.success) {
        alert('Lifetime subscription granted!');
        fetchData();
      } else {
        alert(data.error || 'Failed to grant lifetime');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleGrantSubscription = async (userId: string, months: number = 1) => {
    if (!confirm(`Grant ${months}-month subscription to this user?`)) return;
    try {
      const res = await fetch(`${API}/api/admin/billing/users/${userId}/subscription`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ months }),
      });
      const data = await res.json();
      if (data.success) {
        alert('Subscription granted!');
        fetchData();
      } else {
        alert(data.error || 'Failed to grant subscription');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '32px 24px', maxWidth: '1400px', margin: '0 auto' }}>
        <div style={{ color: '#64748B', textAlign: 'center' }}>Loading...</div>
      </div>
    );
  }

  const activeCount = technicians.filter((t) => t.subscription?.status === 'ACTIVE').length;
  const expiredCount = technicians.filter((t) => t.subscription?.status === 'EXPIRED').length;

  return (
    <div style={{ padding: '32px 24px', maxWidth: '1400px', margin: '0 auto' }}>
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>
          Billing & Subscriptions
        </h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Manage technician subscriptions and payments
        </p>
      </div>

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '32px' }}>
        <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Users size={20} color="#3B82F6" />
            <span style={{ fontSize: '12px', color: '#64748B' }}>Total Technicians</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0' }}>{technicians.length}</div>
        </div>

        <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <CheckCircle size={20} color="#10B981" />
            <span style={{ fontSize: '12px', color: '#64748B' }}>Active Subscriptions</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 600, color: '#10B981' }}>{activeCount}</div>
        </div>

        <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Clock size={20} color="#F59E0B" />
            <span style={{ fontSize: '12px', color: '#64748B' }}>Pending Payments</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 600, color: '#F59E0B' }}>{pendingCount}</div>
        </div>

        <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <XCircle size={20} color="#EF4444" />
            <span style={{ fontSize: '12px', color: '#64748B' }}>Expired</span>
          </div>
          <div style={{ fontSize: '28px', fontWeight: 600, color: '#EF4444' }}>{expiredCount}</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '32px' }}>
        <Link href="/admin/billing/pending">
          <button
            style={{
              backgroundColor: '#F59E0B',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '12px 24px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Clock size={16} />
            Pending Payments ({pendingCount})
          </button>
        </Link>

        <Link href="/admin/billing/settings">
          <button
            style={{
              backgroundColor: '#3B82F6',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '12px 24px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <SettingsIcon size={16} />
            Settings
          </button>
        </Link>

        <Link href="/admin/billing/logins">
          <button
            style={{
              backgroundColor: '#6366F1',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '12px 24px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Users size={16} />
            Login Sessions
          </button>
        </Link>
      </div>

      {/* Technicians Table */}
      <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ padding: '20px', borderBottom: '1px solid #1E2433' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>All Technicians</h2>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#0C0E14' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Email
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Status
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Time Left
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Payments
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Last Seen
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {technicians.map((tech) => (
                <tr key={tech.id} style={{ borderTop: '1px solid #1E2433' }}>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#E2E8F0' }}>
                    <div>{tech.email}</div>
                    {tech.fullName && <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>{tech.fullName}</div>}
                  </td>
                  <td style={{ padding: '16px' }}>
                    {tech.subscription ? (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          backgroundColor: `${getStatusColor(tech.subscription.status)}20`,
                          color: getStatusColor(tech.subscription.status),
                          fontSize: '12px',
                          fontWeight: 500,
                        }}
                      >
                        {tech.subscription.isLifetime && <Infinity size={14} />}
                        {tech.subscription.status}
                      </div>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#64748B' }}>No subscription</span>
                    )}
                  </td>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#E2E8F0' }}>
                    {tech.subscription
                      ? getDaysLeft(tech.subscription.expiresAt, tech.subscription.isLifetime)
                      : '—'}
                  </td>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#64748B' }}>
                    {tech.payments.length} total
                  </td>
                  <td style={{ padding: '16px', fontSize: '12px', color: '#64748B' }}>
                    {tech.loginSessions[0]
                      ? new Date(tech.loginSessions[0].loggedInAt).toLocaleDateString()
                      : 'Never'}
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                      <button
                        onClick={() => handleGrantSubscription(tech.id, 1)}
                        style={{
                          backgroundColor: '#3B82F6',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                        title="Grant 1 Month"
                      >
                        +30d
                      </button>
                      <button
                        onClick={() => handleGrantLifetime(tech.id)}
                        style={{
                          backgroundColor: '#10B981',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                        title="Grant Lifetime"
                      >
                        <Infinity size={14} />
                      </button>
                      <button
                        onClick={() => handleClearDevice(tech.id)}
                        style={{
                          backgroundColor: '#EF4444',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                        title="Clear Device Lock"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Actions Modal */}
      {selectedUser && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setSelectedUser(null)}
        >
          <div
            style={{
              backgroundColor: '#12151E',
              border: '1px solid #1E2433',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '500px',
              width: '90%',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontSize: '20px', fontWeight: 600, color: '#FFFFFF', marginBottom: '8px' }}>
              Manage Subscription
            </h2>
            <p style={{ fontSize: '14px', color: '#94A3B8', marginBottom: '24px' }}>
              {selectedUser.email}
            </p>

            {/* Current Status */}
            <div
              style={{
                backgroundColor: '#0C0E14',
                borderRadius: '8px',
                padding: '16px',
                marginBottom: '24px',
              }}
            >
              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '4px' }}>
                Current Status
              </div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: getStatusColor(selectedUser.subscription?.status || 'PENDING') }}>
                {selectedUser.subscription?.isLifetime
                  ? 'LIFETIME'
                  : selectedUser.subscription?.status || 'PENDING'}
              </div>
              {!selectedUser.subscription?.isLifetime && selectedUser.subscription?.expiresAt && (
                <div style={{ fontSize: '12px', color: '#94A3B8', marginTop: '4px' }}>
                  {getDaysLeft(selectedUser.subscription.expiresAt, false)} remaining
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                onClick={() => {
                  handleGrantSubscription(selectedUser.id, 1);
                  setSelectedUser(null);
                }}
                style={{
                  backgroundColor: '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                Grant 1 Month (+30d)
              </button>

              <button
                onClick={() => {
                  handleGrantLifetime(selectedUser.id);
                  setSelectedUser(null);
                }}
                style={{
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Infinity size={16} />
                Grant Lifetime Access
              </button>

              <button
                onClick={() => {
                  handleClearDevice(selectedUser.id);
                  setSelectedUser(null);
                }}
                style={{
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Trash2 size={16} />
                Clear Device Lock
              </button>

              <button
                onClick={() => setSelectedUser(null)}
                style={{
                  backgroundColor: 'transparent',
                  color: '#94A3B8',
                  border: '1px solid #1E2433',
                  borderRadius: '8px',
                  padding: '12px',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
