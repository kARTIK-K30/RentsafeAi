import React, { useEffect, useState } from 'react';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { IndiaLocationSelects } from '../components/IndiaLocationSelects';
import { useAuth } from '../context/AuthContext';
import { formatFirestoreTimestamp } from '../lib/firebase';
import { USER_TYPES, type UserType } from '../types/rentsafe';

export default function ProfilePage() {
  const { user, userProfile, updateProfileData, resendVerificationEmail } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [userType, setUserType] = useState<UserType>('Student');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifySent, setVerifySent] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setFullName(userProfile.fullName);
      setPhone(userProfile.phone || '');
      setUserType(userProfile.userType);
      setCity(userProfile.city);
      setStateName(userProfile.state || '');
    } else if (user) {
      setFullName(user.displayName || '');
    }
  }, [userProfile, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);
    if (!fullName.trim() || !city.trim()) {
      setErrorMsg('Full name and city are required.');
      return;
    }
    setSaving(true);
    try {
      await updateProfileData({
        fullName,
        phone,
        userType,
        city,
        state: stateName,
      });
      setSavedMsg('Your tenant profile has been updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendVerify = async () => {
    setErrorMsg(null);
    try {
      await resendVerificationEmail();
      setVerifySent(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send verification email.');
    }
  };

  return (
    <AppLayout
      title="Tenant Profile"
      subtitle="Manage the personal details shown on your inspection PDF reports."
    >
      <div className="max-w-2xl space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-5 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Signed-in Email</p>
              <p className="text-sm font-semibold text-slate-900">{user?.email}</p>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                Profile Created: {formatFirestoreTimestamp(userProfile?.createdAt)}
              </p>
            </div>

            {user?.emailVerified ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <MailCheck className="w-4 h-4" />
                Email Verified
              </span>
            ) : (
              <button
                type="button"
                onClick={handleSendVerify}
                disabled={verifySent}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60"
              >
                {verifySent ? 'Verification Email Sent' : 'Send Verification Email'}
              </button>
            )}
          </div>

          {savedMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {savedMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tenant Type *
                </label>
                <select
                  value={userType}
                  onChange={(e) => setUserType(e.target.value as UserType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {USER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <IndiaLocationSelects
                stateValue={stateName}
                cityValue={city}
                onStateChange={setStateName}
                onCityChange={setCity}
                stateRequired={false}
                cityRequired={true}
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppLayout>
  );
}
