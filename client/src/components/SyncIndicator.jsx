import React from 'react';

/**
 * Visual subtle background syncing indicator
 * 
 * @param {boolean} updating - true when background fetch is in progress
 * @param {boolean} syncError - true when background fetch failed
 */
export default function SyncIndicator({ updating, syncError }) {
  if (!updating && !syncError) return null;

  return (
    <div
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-50 pointer-events-none flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md shadow-lg transition-all duration-300 animate-in fade-in"
      style={{
        background: syncError ? 'rgba(239, 68, 68, 0.16)' : 'rgba(15, 23, 42, 0.85)',
        border: `1px solid ${syncError ? 'rgba(239, 68, 68, 0.35)' : 'rgba(79, 195, 247, 0.3)'}`,
        boxShadow: syncError ? '0 4px 12px rgba(239,68,68,0.2)' : '0 4px 12px rgba(0,0,0,0.4), 0 0 10px rgba(79,195,247,0.15)',
      }}
    >
      {syncError ? (
        <>
          <span className="w-2 h-2 rounded-full bg-red-400" />
          <span className="text-[10px] font-medium text-red-300">Sync failed</span>
        </>
      ) : (
        <>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4FC3F7] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#4FC3F7]" />
          </span>
          <span className="text-[10px] font-medium tracking-wide" style={{ color: '#4FC3F7', opacity: 0.85 }}>
            Syncing...
          </span>
        </>
      )}
    </div>
  );
}
