import { XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface SubscriptionExpiredOverlayProps {
  onClose?: () => void;
}

export default function SubscriptionExpiredOverlay({ onClose }: SubscriptionExpiredOverlayProps) {
  const router = useRouter();

  const handleRenew = () => {
    router.push('/settings/billing');
    onClose?.();
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(12, 14, 20, 0.95)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          backgroundColor: '#12151E',
          border: '1px solid #EF4444',
          borderRadius: '16px',
          padding: '48px',
          maxWidth: '480px',
          width: '100%',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            margin: '0 auto 24px',
            backgroundColor: '#7F1D1D',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <XCircle size={36} color="#EF4444" />
        </div>

        <h2
          style={{
            fontSize: '28px',
            fontWeight: 600,
            color: '#EF4444',
            marginBottom: '12px',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          Subscription Expired
        </h2>

        <p
          style={{
            fontSize: '15px',
            color: '#94A3B8',
            marginBottom: '32px',
            lineHeight: '1.6',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          Your subscription has expired. Renew to continue using FIONA.
        </p>

        <button
          onClick={handleRenew}
          style={{
            width: '100%',
            backgroundColor: '#EF4444',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            padding: '14px 24px',
            fontSize: '15px',
            fontWeight: 500,
            cursor: 'pointer',
            fontFamily: 'Inter, sans-serif',
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#DC2626')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#EF4444')}
        >
          Renew Subscription
        </button>
      </div>
    </div>
  );
}
