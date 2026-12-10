import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export const LegalPage = ({ type = 'privacy' }) => {
  const isPrivacy = type === 'privacy';
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 px-4 py-10">
      <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Login
        </Link>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {isPrivacy ? 'Privacy Policy — Illusory ERP' : 'Terms & Conditions — Illusory ERP'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isPrivacy
            ? 'Illusory Design Studios Pvt. Ltd. collects and processes employee attendance, leave, project, and profile records strictly for internal HR, payroll, and operational purposes. Sensitive identifiers (PAN, Aadhaar, bank details) are encrypted at rest and masked by default.'
            : 'Access to Illusory ERP is restricted to authorized employees and administrators of Illusory Design Studios Pvt. Ltd. All actions, exports, and sensitive-field reveals are audit-logged in accordance with company policy.'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
          Support &amp; Contact: <a href="mailto:support@illusorydesignstudios.com" className="text-brand-600 dark:text-brand-400 hover:underline">support@illusorydesignstudios.com</a>
        </p>
      </div>
    </main>
  );
};

export default LegalPage;
