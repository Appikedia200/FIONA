'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Trash2, PlusCircle, CheckCircle, XCircle, ArrowLeft } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';

interface Bot { id: string; name: string; chatId: string; tokenMasked: string; active: boolean; createdAt: string; }

export default function TechnicianTelegramSettingsPage() {
  const router = useRouter();
  const [bots, setBots] = useState<Bot[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ passed: string[]; failed: string[] } | null>(null);
  const [form, setForm] = useState({ name: '', token: '', chatId: '' });
  const [formError, setFormError] = useState('');
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; botId: string | null; botName: string }>({ isOpen: false, botId: null, botName: '' });

  const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.fioona.org';
  const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const fetchBots = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/technician/telegram/bots`, { headers: authHeaders() });
      const data = await res.json();
      if (data.success) setBots(data.bots);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchBots(); }, []);

  const handleAdd = async () => {
    setFormError('');
    if (!form.name || !form.token || !form.chatId) { setFormError('All fields are required'); return; }
    setAdding(true);
    try {
      const res = await fetch(`${API}/api/technician/telegram/bots`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(form) });
      const data = await res.json();
      if (data.success) { setForm({ name: '', token: '', chatId: '' }); fetchBots(); }
      else setFormError(data.error || 'Failed');
    } catch (e: any) { setFormError(e.message); }
    finally { setAdding(false); }
  };

  const handleDelete = async () => {
    if (!deleteModal.botId) return;
    await fetch(`${API}/api/technician/telegram/bots/${deleteModal.botId}`, { method: 'DELETE', headers: authHeaders() });
    setDeleteModal({ isOpen: false, botId: null, botName: '' });
    fetchBots();
  };

  const handleToggle = async (id: string, active: boolean) => {
    await fetch(`${API}/api/technician/telegram/bots/${id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ active: !active }) });
    fetchBots();
  };

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    try {
      const res = await fetch(`${API}/api/technician/telegram/test`, { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      setTestResult(data.success ? { passed: data.passed || [], failed: data.failed || [] } : { passed: [], failed: [data.error || 'Error'] });
    } catch (e: any) { setTestResult({ passed: [], failed: [e.message] }); }
    finally { setTesting(false); }
  };

  const card: React.CSSProperties = { backgroundColor: '#12151E', border: '1px solid #1E2433', borderRadius: '8px', padding: '24px', marginBottom: '24px' };
  const inp: React.CSSProperties = { width: '100%', backgroundColor: '#0C0E14', border: '1px solid #1E2433', borderRadius: '6px', padding: '8px 12px', color: '#E2E8F0', fontFamily: 'Inter, sans-serif', fontSize: '13px', outline: 'none', boxSizing: 'border-box', marginBottom: '12px' };
  const lbl: React.CSSProperties = { display: 'block', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#64748B', marginBottom: '6px' };

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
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
          transition: 'color 0.2s'
        }}
        onMouseEnter={(e) => e.currentTarget.style.color = '#E2E8F0'}
        onMouseLeave={(e) => e.currentTarget.style.color = '#64748B'}
      >
        <ArrowLeft size={18} />
        Back
      </button>
      
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontFamily: 'Inter, sans-serif', fontSize: '24px', fontWeight: 600, color: '#E2E8F0', margin: 0 }}>Telegram Notifications</h1>
        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '14px', color: '#64748B', marginTop: '8px', marginBottom: 0 }}>
          Receive instant notifications when your victims land (🚨 alert) and when authentication completes (🔥 cookies + session.txt file).
        </p>
      </div>

      <div style={card}>
        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 500, color: '#94A3B8', marginBottom: '16px' }}>Add Bot</div>
        <label style={lbl}>Bot name</label>
        <input style={inp} placeholder="e.g. My alerts" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <label style={lbl}>Bot token</label>
        <input style={inp} type="password" placeholder="1234567890:ABC..." value={form.token} onChange={(e) => setForm((f) => ({ ...f, token: e.target.value }))} />
        <label style={lbl}>Chat ID</label>
        <input style={{ ...inp, marginBottom: 0 }} placeholder="-1001234567890" value={form.chatId} onChange={(e) => setForm((f) => ({ ...f, chatId: e.target.value }))} />
        {formError && <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#EF4444', marginTop: '8px' }}>{formError}</p>}
        <button onClick={handleAdd} disabled={adding} style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#4F7FFF', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 16px', fontFamily: 'Inter, sans-serif', fontSize: '13px', cursor: adding ? 'not-allowed' : 'pointer', opacity: adding ? 0.6 : 1 }}>
          <PlusCircle size={14} />{adding ? 'Adding…' : 'Add bot'}
        </button>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 500, color: '#94A3B8' }}>Your Bots ({bots.filter((b) => b.active).length} active)</span>
          <button onClick={handleTest} disabled={testing || !bots.length} style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'transparent', border: '1px solid #1E2433', borderRadius: '6px', padding: '6px 12px', color: '#64748B', fontFamily: 'Inter, sans-serif', fontSize: '12px', cursor: testing || !bots.length ? 'not-allowed' : 'pointer' }}>
            <Send size={12} />{testing ? 'Sending…' : 'Test all'}
          </button>
        </div>

        {testResult && (
          <div style={{ marginBottom: '12px', padding: '10px 12px', backgroundColor: '#0C0E14', borderRadius: '6px' }}>
            {testResult.passed.map((n) => <div key={n} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}><CheckCircle size={12} color="#22D3A5" /><span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#22D3A5' }}>{n}</span></div>)}
            {testResult.failed.map((m, i) => <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}><XCircle size={12} color="#EF4444" /><span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#EF4444' }}>{m}</span></div>)}
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#334155' }}>Loading…</p>
        ) : !bots.length ? (
          <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#334155' }}>No bots added yet. Only you will receive notifications for your campaigns.</p>
        ) : bots.map((bot) => (
          <div key={bot.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #1E2433' }}>
            <div>
              <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: '#E2E8F0' }}>{bot.name}</div>
              <div style={{ fontFamily: '"Geist Mono", monospace', fontSize: '11px', color: '#334155', marginTop: '2px' }}>token: {bot.tokenMasked} · chat: {bot.chatId}</div>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button onClick={() => handleToggle(bot.id, bot.active)} style={{ backgroundColor: bot.active ? '#0D2E1A' : '#1A1E2E', color: bot.active ? '#22D3A5' : '#4A5568', border: 'none', borderRadius: '4px', padding: '4px 10px', fontFamily: '"Geist Mono", monospace', fontSize: '10px', cursor: 'pointer' }}>
                {bot.active ? 'ON' : 'OFF'}
              </button>
              <button onClick={() => setDeleteModal({ isOpen: true, botId: bot.id, botName: bot.name })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4A5568', display: 'flex' }}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, botId: null, botName: '' })}
        onConfirm={handleDelete}
        title="Remove Telegram Bot"
        message={`Are you sure you want to remove "${deleteModal.botName}"? This action cannot be undone.`}
        confirmText="Remove"
        variant="danger"
      />
    </div>
  );
}
