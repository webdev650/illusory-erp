import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { WidgetCard } from '../ui';
import { ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';

export const PendingPoliciesWidget = ({ dragHandleProps }) => {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/utilities/policies');
        if (res.success && Array.isArray(res.data)) {
          setPolicies(res.data.filter((p) => p.requiresAcknowledgement && !p.acknowledgedByMe));
        }
      } catch {
        // Ignore
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <WidgetCard
      title="Pending Policies"
      subtitle="Company rules requiring your acknowledgement"
      icon={ShieldCheck}
      iconColor="text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
      dragHandleProps={dragHandleProps}
      loading={loading}
      empty={policies.length === 0}
      emptyMessage="All published policies acknowledged."
      actions={
        <Link to="/utilities/policies" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5">
          Policy Hub <ArrowRight className="w-3 h-3" />
        </Link>
      }
    >
      <div className="space-y-2">
        {policies.slice(0, 3).map((p) => (
          <Link
            key={p._id}
            to="/utilities/policies"
            className="block p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] text-amber-800 dark:text-amber-300 font-bold">
              <span>{p.code}</span>
              <span>v{p.version}</span>
            </div>
            <p className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5 truncate">{p.title}</p>
          </Link>
        ))}
      </div>
    </WidgetCard>
  );
};

export default PendingPoliciesWidget;
