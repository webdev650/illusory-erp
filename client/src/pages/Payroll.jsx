import React, { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Card, Button, Badge, ConfirmDialog } from '../components/ui';
import { IndianRupee, Download, CheckCircle2, Plus, FileText, Loader2 } from 'lucide-react';

const formatINR = (paise = 0) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const Payroll = () => {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const canManage = hasPermission('payroll.manage');

  const [tab, setTab] = useState(canManage ? 'runs' : 'my-payslips');
  const [loading, setLoading] = useState(true);
  const [myPayslips, setMyPayslips] = useState([]);
  const [runs, setRuns] = useState([]);
  const [structures, setStructures] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [approveTarget, setApproveTarget] = useState(null);
  const [acting, setActing] = useState(false);

  const now = new Date();
  const [genForm, setGenForm] = useState({
    employeeId: '',
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const slipsRes = await api.get('/payroll/my-payslips');
      if (slipsRes.success) setMyPayslips(slipsRes.data || []);

      if (canManage) {
        const [runsRes, strRes, empRes] = await Promise.all([
          api.get('/payroll/runs'),
          api.get('/payroll/structures'),
          api.get('/employees?limit=100'),
        ]);
        if (runsRes.success) setRuns(runsRes.data || []);
        if (strRes.success) setStructures(strRes.data || []);
        if (empRes.success) setEmployees(empRes.data?.employees || []);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load payroll data');
    } finally {
      setLoading(false);
    }
  }, [canManage, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!genForm.employeeId) {
      toast.warning('Please select an employee');
      return;
    }
    setActing(true);
    try {
      const res = await api.post('/payroll/generate', genForm);
      if (res.success) {
        toast.success('Payroll generated');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Generation failed');
    } finally {
      setActing(false);
    }
  };

  const confirmApprove = async () => {
    if (!approveTarget) return;
    setActing(true);
    try {
      const res = await api.patch(`/payroll/runs/${approveTarget._id}/approve`);
      if (res.success) {
        toast.success('Payroll approved');
        setApproveTarget(null);
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Approval failed');
    } finally {
      setActing(false);
    }
  };

  const downloadPdf = (id) => {
    window.open(`/api/v1/payroll/payslips/${id}/pdf`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Payroll & Payslips"
        subtitle="View monthly payslips, salary structures, and payroll runs"
        icon={IndianRupee}
      />

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === 'my-payslips' ? 'primary' : 'secondary'} onClick={() => setTab('my-payslips')}>
          My Payslips
        </Button>
        {canManage && (
          <>
            <Button variant={tab === 'runs' ? 'primary' : 'secondary'} onClick={() => setTab('runs')}>
              Payroll Runs
            </Button>
            <Button variant={tab === 'structures' ? 'primary' : 'secondary'} onClick={() => setTab('structures')}>
              Salary Structures
            </Button>
          </>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-brand-600" />
        </div>
      ) : tab === 'my-payslips' ? (
        <Card className="p-5">
          {myPayslips.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
              No approved payslips available yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myPayslips.map((slip) => (
                <div key={slip._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {slip.month}/{slip.year} — Net Pay {formatINR(slip.netPaise)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Gross {formatINR(slip.grossPaise)} · Deductions {formatINR(slip.deductionsPaise)} · Payable {slip.payableDays}/{slip.totalDays} days
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => downloadPdf(slip._id)}>
                    <Download className="w-3.5 h-3.5 mr-1.5" /> Download PDF
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : tab === 'runs' && canManage ? (
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Generate Monthly Payroll</h3>
            <form onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={genForm.employeeId}
                onChange={(e) => setGenForm((p) => ({ ...p, employeeId: e.target.value }))}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">Select Employee</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.employeeId} — {e.personal?.firstName} {e.personal?.lastName}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={12}
                value={genForm.month}
                onChange={(e) => setGenForm((p) => ({ ...p, month: Number(e.target.value) }))}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={2020}
                max={2100}
                value={genForm.year}
                onChange={(e) => setGenForm((p) => ({ ...p, year: Number(e.target.value) }))}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <Button type="submit" disabled={acting}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Generate
              </Button>
            </form>
          </Card>

          <Card className="p-5">
            {runs.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">No payroll runs yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {runs.map((r) => (
                  <div key={r._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {r.employee?.personal?.firstName} {r.employee?.personal?.lastName} ({r.month}/{r.year})
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Net {formatINR(r.netPaise)} · Payable {r.payableDays}/{r.totalDays} days
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={r.status === 'approved' ? 'success' : 'warning'}>{r.status}</Badge>
                      {r.status === 'draft' && (
                        <Button size="sm" onClick={() => setApproveTarget(r)}>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => downloadPdf(r._id)}>
                        <Download className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card className="p-5">
          {structures.length === 0 ? (
            <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">No salary structures configured.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {structures.map((s) => (
                <div key={s._id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Basic {formatINR(s.basicPaise)} · HRA {formatINR(s.hraPaise)} · Allowances {formatINR(s.allowancesPaise)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="Approve payroll run?"
        message={`Approve payroll for ${approveTarget?.employee?.personal?.firstName || 'employee'} (${approveTarget?.month}/${approveTarget?.year})?`}
        confirmLabel="Approve"
        variant="primary"
        loading={acting}
        onCancel={() => setApproveTarget(null)}
        onConfirm={confirmApprove}
      />
    </div>
  );
};

export default Payroll;
