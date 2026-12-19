import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';

export default function SettingsPage() {
  const { user, resetPassword, logout } = useAuth();
  const { properties, inspections, photos, reports } = useRentSafeData();
  const navigate = useNavigate();

  const [resetSent, setResetSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    setErrorMsg(null);
    try {
      await resetPassword(user.email);
      setResetSent(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  return (
    <AppLayout
      title="Account & Security Settings"
      subtitle="Manage authentication credentials, account records, and documentation standards."
    >
      <div className="max-w-2xl space-y-6">
        {/* Account Security */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Authentication &amp; Password</h2>
          </div>
          <p className="text-sm text-slate-600">
            Signed in as <span className="font-semibold text-slate-900">{user?.email}</span>. If
            you signed up with email and password, you can request a password reset link at any
            time.
          </p>

          {resetSent && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Password reset link sent to {user?.email}.
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={sendingReset || !user?.email}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60"
            >
              {sendingReset ? 'Sending...' : 'Send Password Reset Email'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Stored Records Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-bold text-slate-900 mb-3">Your Stored Records Summary</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Properties</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {properties.length}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Inspections</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {inspections.length}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Photographs</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {photos.length}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">PDF Exports</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {reports.length}
              </span>
            </div>
          </div>
        </div>

        {/* Privacy & Evidence Policy */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-bold">Data Isolation &amp; Evidence Transparency</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            All properties, inspection checklists, photographs, comparison notes, and report logs
            are isolated to your user UID via Firebase Security Rules. Server timestamps record
            when records and uploads are saved; they are clearly distinguished from client file
            modification dates and do not replace independent verification.
          </p>
        </div>
      </div>
    </AppLayout>
  );
}
