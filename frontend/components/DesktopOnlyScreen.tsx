import { Monitor, AlertCircle } from 'lucide-react';

export default function DesktopOnlyScreen() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        backgroundColor: '#0C0E14',
        padding: '20px',
      }}
    >
      <div
        style={{
          maxWidth: '480px',
          width: '100%',
          textAlign: 'center',
        }}
      >
        {/* Logo */}
        <div
          style={{
            fontFamily: '"Geist Mono", monospace',
            fontWeight: 600,
            fontSize: '32px',
            letterSpacing: '0.3em',
            color: '#E2E8F0',
            marginBottom: '48px',
          }}
        >
          FIONA
        </div>

        {/* Icon */}
        <div
          style={{
            width: '80px',
            height: '80px',
            margin: '0 auto 32px',
            backgroundColor: '#1E293B',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #334155',
          }}
        >
          <Monitor size={40} color="#94A3B8" />
        </div>

        {/* Heading */}
        <h1
          style={{
            fontSize: '32px',
            fontWeight: 600,
            color: '#E2E8F0',
            marginBottom: '16px',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          Desktop App Required
        </h1>

        {/* Subtext */}
        <p
          style={{
            fontSize: '16px',
            color: '#94A3B8',
            lineHeight: '1.6',
            marginBottom: '32px',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          Technician accounts can only be accessed through the FIONA desktop app.
          Contact your administrator to get the installer.
        </p>

        {/* Error code */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            backgroundColor: '#1E293B',
            borderRadius: '8px',
            border: '1px solid #334155',
          }}
        >
          <AlertCircle size={14} color="#64748B" />
          <span
            style={{
              fontSize: '12px',
              fontFamily: '"Geist Mono", monospace',
              color: '#64748B',
            }}
          >
            Error code: DESKTOP_ONLY
          </span>
        </div>
      </div>
    </div>
  );
}
