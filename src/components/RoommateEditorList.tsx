import { Plus, Trash2, UserPlus } from 'lucide-react';
import { generateSafeId } from '../lib/firestoreService';
import { BLUEPRINT_LIMITS, type RoommateEntry } from '../types/rentsafe';

interface RoommateEditorListProps {
  roommates: RoommateEntry[];
  onChange: (next: RoommateEntry[]) => void;
  defaultMoveInDate?: string;
}

export function RoommateEditorList({
  roommates,
  onChange,
  defaultMoveInDate = '',
}: RoommateEditorListProps) {
  const canAddMore = roommates.length < BLUEPRINT_LIMITS.MAX_ROOMMATES;

  const handleAddRoommate = () => {
    if (!canAddMore) return;
    const nextEntry: RoommateEntry = {
      id: generateSafeId('rm'),
      fullName: '',
      phone: '',
      email: '',
      roomOrBed: '',
      moveInDate: defaultMoveInDate,
      occupation: '',
      emergencyContact: '',
    };
    onChange([...roommates, nextEntry]);
  };

  const handleUpdate = (id: string, field: keyof RoommateEntry, value: string) => {
    onChange(
      roommates.map((rm) =>
        rm.id === id
          ? {
              ...rm,
              [field]: value,
            }
          : rm
      )
    );
  };

  const handleRemove = (id: string) => {
    onChange(roommates.filter((rm) => rm.id !== id));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Roommates &amp; Co-Tenants (Optional)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Keep a record of flatmates or PG roommates sharing this accommodation (up to{' '}
            {BLUEPRINT_LIMITS.MAX_ROOMMATES}).
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddRoommate}
          disabled={!canAddMore}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add Roommate
        </button>
      </div>

      {roommates.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center bg-slate-50/50">
          <p className="text-xs text-slate-600 mb-2">
            No roommates added yet. Add roommates if you share this room, PG, or flat.
          </p>
          <button
            type="button"
            onClick={handleAddRoommate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Roommate
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {roommates.map((rm, idx) => (
            <div
              key={rm.id}
              className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <span className="text-xs font-semibold text-slate-800">
                  Roommate <span className="font-mono tabular-nums">#{idx + 1}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(rm.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 p-1"
                  aria-label={`Remove roommate ${idx + 1}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={rm.fullName}
                    maxLength={BLUEPRINT_LIMITS.MAX_FULL_NAME}
                    onChange={(e) => handleUpdate(rm.id, 'fullName', e.target.value)}
                    placeholder="e.g., Ananya Sharma"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={rm.phone || ''}
                    maxLength={BLUEPRINT_LIMITS.MAX_PHONE}
                    onChange={(e) => handleUpdate(rm.id, 'phone', e.target.value)}
                    placeholder="e.g., +91 98765 43210"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={rm.email || ''}
                    maxLength={BLUEPRINT_LIMITS.MAX_EMAIL}
                    onChange={(e) => handleUpdate(rm.id, 'email', e.target.value)}
                    placeholder="e.g., ananya@example.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Room / Bed Assigned
                  </label>
                  <input
                    type="text"
                    value={rm.roomOrBed || ''}
                    maxLength={BLUEPRINT_LIMITS.MAX_ROOMMATE_ROOM_OR_BED}
                    onChange={(e) => handleUpdate(rm.id, 'roomOrBed', e.target.value)}
                    placeholder="e.g., Bed B / Bedroom 2"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Move-In Date
                  </label>
                  <input
                    type="date"
                    value={rm.moveInDate || ''}
                    onChange={(e) => handleUpdate(rm.id, 'moveInDate', e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Occupation / Course
                  </label>
                  <input
                    type="text"
                    value={rm.occupation || ''}
                    maxLength={BLUEPRINT_LIMITS.MAX_ROOMMATE_OCCUPATION}
                    onChange={(e) => handleUpdate(rm.id, 'occupation', e.target.value)}
                    placeholder="e.g., B.Tech Student / Analyst"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency Contact
                  </label>
                  <input
                    type="text"
                    value={rm.emergencyContact || ''}
                    maxLength={BLUEPRINT_LIMITS.MAX_EMERGENCY_CONTACT}
                    onChange={(e) => handleUpdate(rm.id, 'emergencyContact', e.target.value)}
                    placeholder="e.g., Parent: +91 98..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
