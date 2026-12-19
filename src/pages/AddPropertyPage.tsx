import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { IndiaLocationSelects } from '../components/IndiaLocationSelects';
import { RoommateEditorList } from '../components/RoommateEditorList';
import { useAuth } from '../context/AuthContext';
import { createPropertyRecord } from '../lib/firestoreService';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_ROOMS_BY_PROPERTY_TYPE,
  PROPERTY_TYPES,
  type PropertyType,
  type RoommateEntry,
} from '../types/rentsafe';

const propertySchema = z.object({
  propertyName: z
    .string()
    .trim()
    .min(2, 'Property name is required')
    .max(BLUEPRINT_LIMITS.MAX_PROPERTY_NAME),
  propertyType: z.enum([
    'PG',
    'Hostel',
    'Independent Room',
    'Apartment',
    'Shared Flat',
    'Other',
  ]),
  address: z
    .string()
    .trim()
    .min(5, 'Full address is required')
    .max(BLUEPRINT_LIMITS.MAX_ADDRESS),
  city: z.string().trim().min(2, 'City is required').max(BLUEPRINT_LIMITS.MAX_CITY),
  state: z.string().trim().min(2, 'State is required').max(BLUEPRINT_LIMITS.MAX_STATE),
  pinCode: z
    .string()
    .trim()
    .regex(BLUEPRINT_LIMITS.PIN_PATTERN, 'Enter a valid 6-digit Indian PIN code'),
  roomNumber: z
    .string()
    .trim()
    .min(1, 'Room or flat number is required')
    .max(BLUEPRINT_LIMITS.MAX_ROOM_NUMBER),
  landlordName: z.string().trim().max(BLUEPRINT_LIMITS.MAX_LANDLORD_NAME).optional(),
  ownerPhone: z.string().trim().max(BLUEPRINT_LIMITS.MAX_PHONE).optional(),
  ownerEmail: z
    .string()
    .trim()
    .max(BLUEPRINT_LIMITS.MAX_EMAIL)
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: 'Enter a valid owner email address',
    })
    .optional(),
  ownerAddress: z.string().trim().max(BLUEPRINT_LIMITS.MAX_ADDRESS).optional(),
  ownerNotes: z.string().trim().max(BLUEPRINT_LIMITS.MAX_OWNER_NOTES).optional(),
  moveInDate: z.string().min(8, 'Move-in date is required'),
  monthlyRent: z.string().optional(),
  securityDeposit: z.string().optional(),
});

type PropertyFormValues = z.infer<typeof propertySchema>;

export default function AddPropertyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState<string[]>(DEFAULT_ROOMS_BY_PROPERTY_TYPE.Apartment);
  const [newRoomName, setNewRoomName] = useState('');
  const [roommates, setRoommates] = useState<RoommateEntry[]>([]);
  const [notifyOnSave, setNotifyOnSave] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    defaultValues: {
      propertyType: 'Apartment',
      moveInDate: new Date().toISOString().split('T')[0],
      state: '',
      city: '',
    },
  });

  const watchedMoveInDate = watch('moveInDate');
  const watchedState = watch('state') || '';
  const watchedCity = watch('city') || '';
  const watchedOwnerEmail = watch('ownerEmail');
  const emailRecipientCount =
    (watchedOwnerEmail?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(watchedOwnerEmail.trim())
      ? 1
      : 0) +
    roommates.filter(
      (rm) =>
        rm.fullName.trim() &&
        rm.email?.trim() &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rm.email.trim())
    ).length;

  const handlePropertyTypeChange = (type: PropertyType) => {
    setValue('propertyType', type);
    setRooms(DEFAULT_ROOMS_BY_PROPERTY_TYPE[type]);
  };

  const addRoom = () => {
    const trimmed = newRoomName.trim();
    if (!trimmed) return;
    if (rooms.includes(trimmed)) {
      setNewRoomName('');
      return;
    }
    if (rooms.length >= BLUEPRINT_LIMITS.MAX_ROOMS) return;
    setRooms((prev) => [...prev, trimmed]);
    setNewRoomName('');
  };

  const removeRoom = (room: string) => {
    if (rooms.length <= 1) return;
    setRooms((prev) => prev.filter((r) => r !== room));
  };

  const onSubmit = async (values: PropertyFormValues) => {
    if (!user) return;
    setSubmitError(null);

    const parsedRent = values.monthlyRent?.trim() ? Number(values.monthlyRent) : undefined;
    const parsedDeposit = values.securityDeposit?.trim()
      ? Number(values.securityDeposit)
      : undefined;

    if (parsedRent !== undefined && (Number.isNaN(parsedRent) || parsedRent < 0)) {
      setSubmitError('Monthly rent must be a valid non-negative number.');
      return;
    }
    if (parsedDeposit !== undefined && (Number.isNaN(parsedDeposit) || parsedDeposit < 0)) {
      setSubmitError('Security deposit must be a valid non-negative number.');
      return;
    }

    for (let i = 0; i < roommates.length; i += 1) {
      const rm = roommates[i];
      const hasAnyOtherField = Boolean(
        rm.phone?.trim() ||
          rm.email?.trim() ||
          rm.roomOrBed?.trim() ||
          rm.occupation?.trim() ||
          rm.emergencyContact?.trim()
      );
      if (!rm.fullName.trim() && hasAnyOtherField) {
        setSubmitError(`Please enter a full name for Roommate #${i + 1} or remove that entry.`);
        return;
      }
      if (rm.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rm.email.trim())) {
        setSubmitError(`Please enter a valid email address for Roommate #${i + 1}.`);
        return;
      }
    }

    try {
      const propertyId = await createPropertyRecord(user.uid, {
        propertyName: values.propertyName,
        propertyType: values.propertyType,
        address: values.address,
        city: values.city,
        state: values.state,
        pinCode: values.pinCode,
        roomNumber: values.roomNumber,
        landlordName: values.landlordName?.trim() || undefined,
        ownerPhone: values.ownerPhone?.trim() || undefined,
        ownerEmail: values.ownerEmail?.trim() || undefined,
        ownerAddress: values.ownerAddress?.trim() || undefined,
        ownerNotes: values.ownerNotes?.trim() || undefined,
        roommates: roommates.filter((rm) => rm.fullName.trim().length > 0),
        moveInDate: values.moveInDate,
        monthlyRent: parsedRent,
        securityDeposit: parsedDeposit,
        rooms,
      });
      const shouldOpenNotify = notifyOnSave && emailRecipientCount > 0;
      navigate(shouldOpenNotify ? `/properties/${propertyId}?notify=1` : `/properties/${propertyId}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save property.');
    }
  };

  return (
    <AppLayout
      title="Register Rental Property"
      subtitle="Add your PG, hostel room, shared flat, or apartment details before documenting its condition."
    >
      <div className="max-w-3xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        {submitError && (
          <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Property / Building Name *
              </label>
              <input
                type="text"
                {...register('propertyName')}
                placeholder="e.g., Greenview Residency"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.propertyName && (
                <p className="mt-1 text-xs text-red-600">{errors.propertyName.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Property Type *
              </label>
              <select
                {...register('propertyType')}
                onChange={(e) => handlePropertyTypeChange(e.target.value as PropertyType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Street Address *
            </label>
            <input
              type="text"
              {...register('address')}
              placeholder="House/Flat No, Street, Locality, Landmark"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.address && (
              <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <IndiaLocationSelects
              stateValue={watchedState}
              cityValue={watchedCity}
              onStateChange={(nextState) =>
                setValue('state', nextState, { shouldValidate: true })
              }
              onCityChange={(nextCity) =>
                setValue('city', nextCity, { shouldValidate: true })
              }
              stateRequired={true}
              cityRequired={true}
              stateError={errors.state?.message}
              cityError={errors.city?.message}
            />

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">PIN Code *</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                {...register('pinCode')}
                placeholder="560034"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.pinCode && (
                <p className="mt-1 text-xs text-red-600">{errors.pinCode.message}</p>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Room / Unit Number *
              </label>
              <input
                type="text"
                {...register('roomNumber')}
                placeholder="e.g., 304 / B-12"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.roomNumber && (
                <p className="mt-1 text-xs text-red-600">{errors.roomNumber.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Move-In Date *
              </label>
              <input
                type="date"
                {...register('moveInDate')}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {errors.moveInDate && (
                <p className="mt-1 text-xs text-red-600">{errors.moveInDate.message}</p>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly Rent in INR (Optional)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                {...register('monthlyRent')}
                placeholder="e.g., 14000"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Security Deposit in INR (Optional)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                {...register('securityDeposit')}
                placeholder="e.g., 45000"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Owner / Landlord Details */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Owner / Landlord Details (Optional)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Store landlord, PG owner, or warden contact details for your tenancy records and PDF reports.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner / Warden Name
                </label>
                <input
                  type="text"
                  {...register('landlordName')}
                  placeholder="e.g., Rajesh Kulkarni"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner Phone Number
                </label>
                <input
                  type="tel"
                  {...register('ownerPhone')}
                  placeholder="e.g., +91 98201 44510"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner Email Address
                </label>
                <input
                  type="email"
                  {...register('ownerEmail')}
                  placeholder="e.g., owner@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.ownerEmail && (
                  <p className="mt-1 text-xs text-red-600">{errors.ownerEmail.message}</p>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner Address / Office
                </label>
                <input
                  type="text"
                  {...register('ownerAddress')}
                  placeholder="e.g., 14th Main, Indiranagar, Bengaluru"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner / Caretaker Notes
                </label>
                <input
                  type="text"
                  {...register('ownerNotes')}
                  placeholder="e.g., Caretaker Suresh (+91 98...), rent due 5th"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Roommates & Co-Tenants */}
          <div className="pt-4 border-t border-slate-200">
            <RoommateEditorList
              roommates={roommates}
              onChange={setRoommates}
              defaultMoveInDate={watchedMoveInDate || ''}
            />
          </div>

          {/* Room Setup for Inspection Checklists */}
          <div className="pt-4 border-t border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              Rooms &amp; Areas to Inspect
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              These rooms will appear in your move-in and move-out checklists.
            </p>

            <div className="space-y-2 mb-3">
              {rooms.map((room) => (
                <div
                  key={room}
                  className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                >
                  <span className="font-medium text-slate-800">{room}</span>
                  <button
                    type="button"
                    onClick={() => removeRoom(room)}
                    disabled={rooms.length <= 1}
                    className="text-slate-400 hover:text-red-600 disabled:opacity-40 p-1"
                    aria-label={`Remove ${room}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addRoom();
                  }
                }}
                placeholder="Add another room (e.g., Balcony, Study Area)"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={addRoom}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add Room
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-4">
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyOnSave}
                onChange={(e) => setNotifyOnSave(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div className="text-xs">
                <p className="font-semibold text-slate-900">
                  Send email notification to owner and roommates after saving
                </p>
                <p className="text-slate-600 mt-0.5">
                  {emailRecipientCount > 0
                    ? `${emailRecipientCount} recipient email${emailRecipientCount === 1 ? '' : 's'} detected — you will review and confirm before emails are sent via Gmail.`
                    : 'Add an owner email or roommate email above to notify members automatically after saving.'}
                </p>
              </div>
            </label>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-60"
              >
                {isSubmitting ? 'Saving Property...' : 'Save Property'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
