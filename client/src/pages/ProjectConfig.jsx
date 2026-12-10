import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { Settings, GitBranch, ClipboardList, Tag, Plus, Lock, Check, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProjectConfig() {
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('project.configure');
  const canManageScenarios = hasPermission('testscenario.manage') || canConfigure;

  const [tab, setTab] = useState('scenarios'); // scenarios | workflows | types
  const [config, setConfig] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddScenario, setShowAddScenario] = useState(false);
  const [newScenario, setNewScenario] = useState({
    name: '',
    validationCriteria: '',
    expectedBehaviour: '',
    category: 'General',
  });
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [cfgRes, scRes] = await Promise.all([
        api.get('/projects/config'),
        api.get('/test-scenarios'),
      ]);
      setConfig(cfgRes.data?.data?.config || null);
      setWorkflows(cfgRes.data?.data?.workflows || []);
      setScenarios(scRes.data?.data || []);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to load configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleScenarioActive = async (sc) => {
    if (!canManageScenarios) return;
    try {
      await api.put(`/test-scenarios/${sc._id}`, { isActive: !sc.isActive });
      notify(`Scenario ${sc.code} ${sc.isActive ? 'deactivated' : 'activated'}`);
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update scenario');
    }
  };

  const createScenario = async (e) => {
    e.preventDefault();
    try {
      await api.post('/test-scenarios', newScenario);
      setShowAddScenario(false);
      setNewScenario({ name: '', validationCriteria: '', expectedBehaviour: '', category: 'General' });
      notify('Test scenario added');
      load();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to add scenario');
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1440px] mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Settings className="w-6 h-6 text-[var(--brand-500)]" />
            Project Configuration
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {canConfigure
              ? 'Configure workflows, task types, issue settings, and reusable QA test scenarios.'
              : 'Read-only view of project workflows, types, and QA test scenarios.'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-2">
        <button
          onClick={() => setTab('scenarios')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 min-h-[40px] ${
            tab === 'scenarios' ? 'bg-[var(--brand-600)] text-white' : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <ClipboardList className="w-4 h-4" /> Test Scenarios ({scenarios.length})
        </button>
        <button
          onClick={() => setTab('workflows')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 min-h-[40px] ${
            tab === 'workflows' ? 'bg-[var(--brand-600)] text-white' : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <GitBranch className="w-4 h-4" /> Workflows ({workflows.length})
        </button>
        <button
          onClick={() => setTab('types')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 min-h-[40px] ${
            tab === 'types' ? 'bg-[var(--brand-600)] text-white' : 'bg-[var(--surface-card)] text-[var(--text-secondary)]'
          }`}
        >
          <Tag className="w-4 h-4" /> Task Types & Issue Settings
        </button>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] animate-pulse" />
      ) : tab === 'scenarios' ? (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-xs text-[var(--text-secondary)]">
              Default scenarios cannot be deleted — only deactivated.
            </span>
            {canManageScenarios && (
              <button
                onClick={() => setShowAddScenario(true)}
                className="px-3 py-2 rounded-lg bg-[var(--brand-600)] text-white text-xs font-medium flex items-center gap-1 min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Scenario
              </button>
            )}
          </div>
          <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] bg-[var(--surface-muted)]/50">
                  <th className="p-3">Code</th>
                  <th className="p-3">Test Case Name</th>
                  <th className="p-3">Validation Criteria</th>
                  <th className="p-3">Expected Behaviour</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map((sc) => (
                  <tr key={sc._id} className="border-b border-[var(--border-color)]/60">
                    <td className="p-3 font-mono text-xs text-[var(--brand-500)]">{sc.code}</td>
                    <td className="p-3 font-medium text-[var(--text-primary)]">
                      {sc.name}
                      {sc.isDefault && (
                        <span className="ml-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-400">
                          <Lock className="w-2.5 h-2.5" /> Default
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-xs text-[var(--text-secondary)]">{sc.validationCriteria}</td>
                    <td className="p-3 text-xs text-[var(--text-secondary)]">{sc.expectedBehaviour}</td>
                    <td className="p-3 text-xs">{sc.category}</td>
                    <td className="p-3">
                      {canManageScenarios ? (
                        <button
                          onClick={() => toggleScenarioActive(sc)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                            sc.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-500/20 text-zinc-400'
                          }`}
                        >
                          {sc.isActive ? 'Active' : 'Inactive'}
                        </button>
                      ) : (
                        <span className="text-xs">{sc.isActive ? 'Active' : 'Inactive'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'workflows' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {workflows.map((wf) => (
            <div key={wf._id} className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">{wf.name}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">Category: {wf.category}</p>
                </div>
                {wf.isSample && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--brand-500)]/15 text-[var(--brand-500)]">
                    SAMPLE
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {wf.statuses.map((st) => (
                  <div key={st.key} className="flex items-center justify-between p-2 rounded-lg bg-[var(--surface-muted)] text-xs">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                      {st.name}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] uppercase">{st.type}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-2">
            <h3 className="text-sm font-semibold">Task Types</h3>
            <div className="flex flex-wrap gap-2">
              {(config?.taskTypes || []).map((t) => (
                <span key={t.key} className="px-3 py-1 rounded-full text-xs bg-[var(--surface-muted)] border border-[var(--border-color)]">
                  {t.label}
                </span>
              ))}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-color)] space-y-2">
            <h3 className="text-sm font-semibold">Issue Types & Severities</h3>
            <div className="flex flex-wrap gap-2">
              {(config?.issueTypes || []).map((t) => (
                <span key={t} className="px-3 py-1 rounded-full text-xs bg-[var(--surface-muted)] capitalize">
                  {t.replace('_', ' ')}
                </span>
              ))}
              {(config?.issueSeverities || []).map((s) => (
                <span key={s} className="px-3 py-1 rounded-full text-xs bg-rose-500/15 text-rose-400 capitalize">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAddScenario && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={createScenario} className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] border border-[var(--border-color)] p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-bold">Add Test Scenario</h2>
              <button type="button" onClick={() => setShowAddScenario(false)}><X className="w-5 h-5" /></button>
            </div>
            <input
              required
              placeholder="Test case name"
              value={newScenario.name}
              onChange={(e) => setNewScenario((s) => ({ ...s, name: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <textarea
              required
              rows={2}
              placeholder="Validation criteria"
              value={newScenario.validationCriteria}
              onChange={(e) => setNewScenario((s) => ({ ...s, validationCriteria: e.target.value }))}
              className="w-full p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <textarea
              required
              rows={2}
              placeholder="Expected behaviour"
              value={newScenario.expectedBehaviour}
              onChange={(e) => setNewScenario((s) => ({ ...s, expectedBehaviour: e.target.value }))}
              className="w-full p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border-color)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddScenario(false)} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--brand-600)] text-white text-sm font-medium flex items-center gap-1">
                <Check className="w-4 h-4" /> Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default ProjectConfig;
