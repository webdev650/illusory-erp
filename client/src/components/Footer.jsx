import React from 'react';
import pkg from '../../package.json';

export const Footer = () => {
  const version = pkg?.version || '1.0.0';
  const shortVersion = version.endsWith('.0') && version.split('.').length === 3
    ? version.split('.').slice(0, 2).join('.')
    : version;

  return (
    <footer className="w-full border-t border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-[#111520]/60 backdrop-blur-sm py-3 px-6 sm:px-8 mt-auto text-xs text-slate-500 dark:text-slate-400">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center space-x-1.5">
          <span>Made with love in India - Illusory ERP v{shortVersion}</span>
        </div>
        <div className="text-[11px] text-slate-400">
          <span>Illusory Design Studios Pvt. Ltd.</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
