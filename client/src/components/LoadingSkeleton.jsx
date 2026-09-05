import React from 'react';

export default function LoadingSkeleton() {
  const shimmer = {
    background: 'linear-gradient(90deg, #161619 25%, #1E1E22 50%, #161619 75%)',
    backgroundSize: '200% 100%',
    animation: 'shimmer 1.5s infinite',
    borderRadius: 8,
  };

  return (
    <div className="w-full min-h-screen bg-[#0E0E10] text-[#E1E1E3] p-6 flex flex-col gap-4">
      <style>{`@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}`}</style>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} style={{ ...shimmer, height: 84 }} />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {[...Array(2)].map((_, i) => (
          <div key={i} style={{ ...shimmer, height: 220 }} />
        ))}
      </div>
      <div style={{ ...shimmer, height: 320 }} />
    </div>
  );
}
