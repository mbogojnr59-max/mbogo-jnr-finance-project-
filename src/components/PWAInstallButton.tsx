import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { StudioTheme } from '../types/studio';

interface PWAInstallButtonProps {
  theme: StudioTheme;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ theme }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="flex items-center gap-2 text-xs font-medium" style={{ color: theme.accent }}>
        <CheckCircle2 className="w-4 h-4" />
        Installed as Standalone App
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
        style={{ backgroundColor: theme.accent, color: '#04120E' }}
      >
        <Download className="w-4 h-4" />
        Install Mbogo Jnr App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
        style={{ borderColor: theme.border, color: theme.text }}
      >
        <Smartphone className="w-4 h-4" />
        {isIOS ? 'Install on iOS Safari' : 'Offline App Install Guide'}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-sm rounded-xl border p-5 shadow-2xl"
            style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }}
          >
            <h3 className="text-base font-semibold font-display">Install Mbogo Jnr</h3>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: theme.muted }}>
              {isIOS ? (
                <>
                  1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                  3. Launch Mbogo Jnr offline anytime from your Home Screen.
                </>
              ) : (
                <>
                  Use your browser&apos;s address-bar install icon (or Menu → <strong>Install Mbogo Jnr</strong>) to run this economics studio standalone and offline.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-lg py-2 text-xs font-semibold"
              style={{ backgroundColor: theme.accent, color: '#04120E' }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
