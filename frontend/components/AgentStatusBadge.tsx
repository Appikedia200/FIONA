'use client';

import { useEffect, useState } from 'react';
import { wsClient } from '@/lib/websocket-client';
import apiClient from '@/lib/api-client';

export default function AgentStatusBadge() {
  const [isElectron, setIsElectron] = useState(false);
  const [agentConnected, setAgentConnected] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !(window as any).fiona?.isElectron) {
      setChecking(false);
      return;
    }
    setIsElectron(true);

    // Poll backend for real connection status
    let mounted = true;
    const checkStatus = async () => {
      try {
        // Use role-appropriate endpoint
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const endpoint = user.role === 'ADMIN'
          ? '/api/admin/profiles/agent-status'
          : '/api/profiles/agent-status';
        const response = await apiClient.get(endpoint);
        if (mounted) {
          setAgentConnected(response.data.connected);
          setChecking(false);
        }
      } catch {
        if (mounted) {
          setAgentConnected(false);
          setChecking(false);
        }
      }
    };

    checkStatus();
    // Poll every 3 seconds as fallback
    const interval = setInterval(checkStatus, 3000);

    // Also listen for real-time updates via Socket.IO
    const handleConnectionChange = (data: { connected: boolean }) => {
      if (mounted) setAgentConnected(data.connected);
    };
    wsClient.onAgentConnectionChange(handleConnectionChange);

    return () => {
      mounted = false;
      clearInterval(interval);
      wsClient.offAgentConnectionChange(handleConnectionChange);
    };
  }, []);

  if (!isElectron) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px',
        backgroundColor: agentConnected ? '#0D2E1A' : '#1E293B',
        borderRadius: '8px',
        border: `1px solid ${agentConnected ? '#10B981' : '#475569'}`,
      }}
    >
      <div
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: checking ? '#F59E0B' : agentConnected ? '#10B981' : '#64748B',
          animation: agentConnected ? 'pulse 2s ease-in-out infinite' : 'none',
        }}
      />
      <span
        style={{
          fontSize: '12px',
          fontWeight: 500,
          color: checking ? '#F59E0B' : agentConnected ? '#10B981' : '#64748B',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        {checking ? 'Connecting...' : agentConnected ? 'Agent Connected' : 'Agent Offline'}
      </span>
      <style jsx>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
