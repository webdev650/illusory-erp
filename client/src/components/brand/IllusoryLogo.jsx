import React from 'react';

const SIZES = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

export const IllusoryLogo = ({
  collapsed = false,
  className = '',
  size = 'md',
  showText = true,
}) => {
  const sizeClass = SIZES[size] || SIZES.md;

  return (
    <div className={`flex items-center space-x-3 select-none ${className}`}>
      {/* Official Illusory Design Studios Brand Emblem */}
      <div
        className={`relative ${sizeClass} rounded-xl overflow-hidden shadow-md flex-shrink-0 border border-slate-800 bg-[#111111] flex items-center justify-center`}
      >
        <img
          src="/logo.png"
          alt="Illusory Design Studios Logo"
          className="w-full h-full object-contain transform transition-transform duration-300 hover:scale-105"
        />
      </div>

      {/* Brand Typography */}
      {!collapsed && showText && (
        <div className="flex flex-col truncate">
          <div className="flex items-center space-x-1.5">
            <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white leading-none">
              Illusory
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 leading-none">
              ERP
            </span>
          </div>
          <span className="text-[10px] font-medium tracking-wide text-slate-400 dark:text-slate-500 mt-1 uppercase">
            Illusory Design Studios
          </span>
        </div>
      )}
    </div>
  );
};

export default IllusoryLogo;
