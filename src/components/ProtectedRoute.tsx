import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { IndiaLocationSelects } from './IndiaLocationSelects';
import { useAuth } from '../context/AuthContext';
import { USER_TYPES, type UserType } from '../types/rentsafe';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady, profileLoading, needsProfileCompletion, completeUserProfile } =
    useAuth();
  const location = useLocation();

  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [userType, setUserType] = useState<UserType>('Student');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (needsProfileCompletion) {
    const handleCompleteProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      if (!fullName.trim() || !city.trim()) {
        setError('Full name and city are required to set up your tenant profile.');
        return;
      }
      setSaving(true);
      try {
        await completeUserProfile({
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          userType,
          city: city.trim(),
          state: stateName.trim() || undefined,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save profile.');
      } finally {
        setSaving(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-2.5 text-slate-900 mb-2">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
            <h1 className="text-lg font-semibold">Complete your RentSafe profile</h1>
          </div>
          <p className="text-sm text-slate-600 mb-5">
            Add your tenant details once so inspection reports display accurate information.
          </p>
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          <form onSubmit={handleCompleteProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Aarav Sharma"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tenant Type *</label>
              <select
                value={userType}
                onChange={(e) => setUserType(e.target.value as UserType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {USER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <IndiaLocationSelects
                stateValue={stateName}
                cityValue={city}
                onStateChange={setStateName}
                onCityChange={setCity}
                stateRequired={false}
                cityRequired={true}
              />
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
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving Profile...' : 'Continue to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
