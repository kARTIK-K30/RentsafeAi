import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, ExternalLink, Eye, EyeOff, Mail } from 'lucide-react';
import { IndiaLocationSelects } from '../components/IndiaLocationSelects';
import { formatAuthError, useAuth } from '../context/AuthContext';
import { FIREBASE_AUTH_PROVIDERS_URL } from '../lib/firebase';
import { BLUEPRINT_LIMITS, USER_TYPES } from '../types/rentsafe';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(BLUEPRINT_LIMITS.MAX_FULL_NAME),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().trim().max(BLUEPRINT_LIMITS.MAX_PHONE).optional(),
  userType: z.enum(['Student', 'Working Professional', 'PG Resident', 'Flat Tenant', 'Other']),
  city: z.string().trim().min(2, 'City is required').max(BLUEPRINT_LIMITS.MAX_CITY),
  state: z.string().trim().max(BLUEPRINT_LIMITS.MAX_STATE).optional(),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { registerWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitInFlightRef = useRef(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      userType: 'Student',
      state: '',
      city: '',
    },
  });

  const watchedEmail = watch('email') || '';
  const watchedState = watch('state') || '';
  const watchedCity = watch('city') || '';

  const onSubmit = async (values: RegisterFormValues) => {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setAuthError(null);
    try {
      await registerWithEmail(values);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      submitInFlightRef.current = false;
    }
  };

  const handleGoogle = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to RentSafe
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs">
          <div className="mb-6">
            <Link to="/" className="text-xl font-bold tracking-tight text-slate-900">
              RentSafe
            </Link>
            <h1 className="text-xl font-bold text-slate-900 mt-4">Create your tenant account</h1>
            <p className="text-sm text-slate-600 mt-1">
              Start documenting your rented room, PG, or apartment condition.
            </p>
          </div>

          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed space-y-2">
              <p>{authError}</p>
              {authError.toLowerCase().includes('already exists') && (
                <div>
                  <Link
                    to="/login"
                    state={{ prefillEmail: watchedEmail.trim() }}
                    className="font-semibold text-blue-700 hover:text-blue-800 underline"
                  >
                    Go to Sign In with {watchedEmail.trim() || 'this email'}
                  </Link>
                </div>
              )}
              {authError.includes('Firebase Console') && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href={FIREBASE_AUTH_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 underline"
                  >
                    Open Firebase Sign-in Method
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleLoading || isSubmitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            <Mail className="w-4 h-4 text-blue-700" />
            {googleLoading ? 'Connecting...' : 'Sign up with Google'}
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-xs text-slate-400">or register with email</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                {...register('fullName')}
                placeholder="e.g., Priya Nair"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                autoComplete="off"
                {...register('email')}
                placeholder="priya@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...register('password')}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tenant Type *
                </label>
                <select
                  {...register('userType')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {USER_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone (Optional)
                </label>
                <input
                  type="tel"
                  {...register('phone')}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <IndiaLocationSelects
                stateValue={watchedState}
                cityValue={watchedCity}
                onStateChange={(nextState) =>
                  setValue('state', nextState, { shouldValidate: true })
                }
                onCityChange={(nextCity) =>
                  setValue('city', nextCity, { shouldValidate: true })
                }
                stateRequired={false}
                cityRequired={true}
                stateError={errors.state?.message}
                cityError={errors.city?.message}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || googleLoading}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {isSubmitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-blue-700 hover:text-blue-800">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
