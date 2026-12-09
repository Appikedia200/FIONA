'use client';

import { useEffect, useState } from 'react';

export default function AgentStatusBadge() {
  const [isElectron, setIsElectron] = useState(false);
  const [agentRunning, setAgentRunning] = useState(false);

  useEffect(() => {
    // Check if running in Electron
    const checkElectron = async () => {
      if (typeof window !== 'undefined' && (window as any).fiona?.isElectron) {
        setIsElectron(true);
        
        // Get initial agent status
        try {
          const running = await (window as any).fiona.agentRunning();
          setAgentRunning(running);
        } catch (err) {
          console.error('Failed to get agent status:', err);
        }

        // Listen for status changes
        (window as any).fiona.onStatus((status: { running: boolean }) => {
          setAgentRunning(status.running);
        });
      }
    };

    checkElectron();
  }, []);

  if (!isElectron) {
    return null;
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px',
        backgroundColor: agentRunning ? '#0D2E1A' : '#1E293B',
        borderRadius: '8px',
        border: `1px solid ${agentRunning ? '#10B981' : '#475569'}`,
      }}
    >
      <div
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: agentRunning ? '#10B981' : '#64748B',
          animation: agentRunning ? 'pulse 2s ease-in-out infinite' : 'none',
        }}
      />
      <span
        style={{
          fontSize: '12px',
          fontWeight: 500,
          color: agentRunning ? '#10B981' : '#64748B',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        {agentRunning ? 'Agent Connected' : 'Agent Offline'}
      </span>
      <style jsx>{`
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }
      `}</style>
    </div>
  );
}
