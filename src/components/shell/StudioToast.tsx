import React from 'react';

export interface StudioToastProps {
  message: string | null;
}

export const StudioToast: React.FC<StudioToastProps> = ({ message }) => {
  if (!message) return null;
  return (
    <div className="fixed bottom-20 lg:bottom-11 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1d2027] border border-[#3a3e49] text-[12px] text-[#eceef2] shadow-2xl pointer-events-none whitespace-nowrap max-w-[92vw] truncate">
      {message}
    </div>
  );
};
