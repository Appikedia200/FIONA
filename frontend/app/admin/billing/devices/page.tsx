'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Monitor, ArrowLeft, Unlock } from 'lucide-react';

interface User {
  id: string;
  email: string;
  fullName: string | null;
  machineId: string | null;
  pcName: string | null;
  lastSeenAt: string | null;
}

export default function DevicesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [unlocking, setUnlocking] = useState<string | null>(null);

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  useEffect(() => {
    fetchTechnicians();
  }, []);

  const fetchTechnicians = async () => {
    try {
      const res = await fetch(`${API}/api/admin/billing/overview`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setTechnicians(data.technicians);
      }
    } catch (err) {
      console.error('Fetch technicians error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async (userId: string) => {
    if (!confirm('Clear device lock? The user will be able to login from a new device.')) return;

    setUnlocking(userId);
    try {
      const res = await fetch(`${API}/api/admin/billing/users/${userId}/device`, {
        method: 'DELETE',
        headers: authHeaders(),
      });

      const data = await res.json();

      if (data.success) {
        alert('Device lock cleared successfully!');
        fetchTechnicians();
      } else {
        alert(data.error || 'Failed to clear device lock');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUnlocking(null);
    }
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
        <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Device Management</h1>
        <p style={{ fontSize: '14px', color: '#64748B', marginTop: '8px' }}>
          Manage technician device locks and registrations
        </p>
      </div>

      <div style={{ backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#0C0E14' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Technician
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  PC Name
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Machine ID
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Last Seen
                </th>
                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {technicians.map((tech) => (
                <tr key={tech.id} style={{ borderTop: '1px solid #1E2433' }}>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#E2E8F0' }}>
                    <div>{tech.email}</div>
                    {tech.fullName && (
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>{tech.fullName}</div>
                    )}
                  </td>
                  <td style={{ padding: '16px', fontSize: '14px', color: '#E2E8F0' }}>
                    {tech.pcName ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Monitor size={16} color="#3B82F6" />
                        {tech.pcName}
                      </div>
                    ) : (
                      <span style={{ color: '#64748B' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '16px', fontSize: '13px', color: '#64748B', fontFamily: 'monospace' }}>
                    {tech.machineId ? `${tech.machineId.slice(0, 12)}...` : '—'}
                  </td>
                  <td style={{ padding: '16px', fontSize: '13px', color: '#E2E8F0' }}>
                    {tech.lastSeenAt ? new Date(tech.lastSeenAt).toLocaleString() : 'Never'}
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    {tech.machineId ? (
                      <button
                        onClick={() => handleUnlock(tech.id)}
                        disabled={unlocking === tech.id}
                        style={{
                          backgroundColor: unlocking === tech.id ? '#1E293B' : '#EF4444',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '8px 16px',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: unlocking === tech.id ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Unlock size={14} />
                        {unlocking === tech.id ? 'Unlocking...' : 'Unlock'}
                      </button>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#64748B' }}>No device</span>
                    )}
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
