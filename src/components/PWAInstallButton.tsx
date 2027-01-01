import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [tipNote, setTipNote] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setTipNote(
      isIOS
        ? 'Safari on iPhone and iPad uses Share → Add to Home Screen.'
        : 'Use your browser menu to install FretPulse for offline launch.'
    );
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#E59A3D] px-3.5 py-2 text-xs font-semibold text-[#0E0F12] transition-colors hover:bg-[#F0AD56] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#16181D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2
                id="install-guide-title"
                className="text-lg font-semibold text-[#F3F1ED]"
              >
                Install FretPulse
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="-mr-1 -mt-1 flex h-9 w-9 items-center justify-center rounded-lg text-[#9A9CA3] transition-colors hover:bg-white/5 hover:text-[#F3F1ED] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {tipNote && (
              <p className="mt-2 text-sm text-[#9A9CA3]">{tipNote}</p>
            )}

            <div className="mt-5 space-y-4 text-sm text-[#F3F1ED]">
              <div>
                <div className="font-medium text-[#E59A3D]">Android (Chrome)</div>
                <p className="mt-1 text-[#9A9CA3]">
                  Tap the three-dot menu in the top-right corner, then choose{' '}
                  <strong className="text-[#F3F1ED]">Install app</strong> or{' '}
                  <strong className="text-[#F3F1ED]">Add to Home screen</strong>.
                </p>
              </div>
              <div className="border-t border-white/8 pt-4">
                <div className="font-medium text-[#E59A3D]">iPhone / iPad (Safari)</div>
                <p className="mt-1 text-[#9A9CA3]">
                  Tap the <strong className="text-[#F3F1ED]">Share</strong> icon in the toolbar,
                  scroll down, and select{' '}
                  <strong className="text-[#F3F1ED]">Add to Home Screen</strong>.
                </p>
              </div>
              <div className="border-t border-white/8 pt-4">
                <div className="font-medium text-[#E59A3D]">Desktop (Chrome / Edge)</div>
                <p className="mt-1 text-[#9A9CA3]">
                  Click the install icon at the right edge of the address bar to run FretPulse in
                  its own offline window.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 min-h-[44px] w-full rounded-xl bg-white/8 px-4 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:bg-white/14 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
