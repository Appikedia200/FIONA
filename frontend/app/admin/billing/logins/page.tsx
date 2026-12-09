'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, ArrowLeft, Monitor, Smartphone } from 'lucide-react';

interface LoginSession {
  id: string;
  ip: string;
  userAgent: string | null;
  deviceType: string;
  machineId: string | null;
  pcName: string | null;
  loggedInAt: string;
  loggedOutAt: string | null;
  isActive: boolean;
  user: {
    id: string;
    email: string;
    fullName: string | null;
    role: string;
  };
}

export default function LoginHistoryPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<LoginSession[]>([]);

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const res = await fetch(`${API}/api/admin/billing/logins`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setSessions(data.sessions);
      }
    } catch (err) {
      console.error('Fetch sessions error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '32px 24px', maxWidth: '1400px', margin: '0 auto' }}>
        <div style={{ color: '#64748B', textAlign: 'center' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px 24px', maxWidth: '1400px', margin: '0 auto' }}>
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
        <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Login History</h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Last 200 login sessions across all users
        </p>
      </div>

      <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#0C0E14' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  User
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  IP Address
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Device
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Machine
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Login Time
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id} style={{ borderTop: '1px solid #1E2433' }}>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#E2E8F0' }}>
                    <div>{session.user.email}</div>
                    {session.user.fullName && (
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                        {session.user.fullName}
                      </div>
                    )}
                    <div
                      style={{
                        display: 'inline-block',
                        marginTop: '4px',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: session.user.role === 'ADMIN' ? '#7C3AED20' : '#3B82F620',
                        color: session.user.role === 'ADMIN' ? '#A78BFA' : '#60A5FA',
                        fontSize: '10px',
                        fontWeight: 500,
                      }}
                    >
                      {session.user.role}
                    </div>
                  </td>
                  <td style={{ padding: '16px', fontSize: '13px', color: '#E2E8F0', fontFamily: 'monospace' }}>
                    {session.ip}
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {session.deviceType === 'electron' ? (
                        <>
                          <Monitor size={16} color="#3B82F6" />
                          <span style={{ fontSize: '14px', color: '#E2E8F0' }}>Desktop</span>
                        </>
                      ) : (
                        <>
                          <Smartphone size={16} color="#64748B" />
                          <span style={{ fontSize: '14px', color: '#E2E8F0' }}>Web</span>
                        </>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '16px', fontSize: '13px', color: '#64748B' }}>
                    {session.pcName || '—'}
                    {session.machineId && (
                      <div style={{ fontSize: '11px', marginTop: '2px', fontFamily: 'monospace' }}>
                        {session.machineId.slice(0, 8)}...
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '16px', fontSize: '13px', color: '#E2E8F0' }}>
                    {new Date(session.loggedInAt).toLocaleString()}
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    <div
                      style={{
                        display: 'inline-block',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        backgroundColor: session.isActive ? '#10B98120' : '#64748B20',
                        color: session.isActive ? '#10B981' : '#64748B',
                        fontSize: '12px',
                        fontWeight: 500,
                      }}
                    >
                      {session.isActive ? 'Active' : 'Ended'}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
