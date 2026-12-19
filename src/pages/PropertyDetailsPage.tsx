import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  ClipboardCheck,
  FileDown,
  FileText,
  GitCompareArrows,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Send,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PropertyNotificationModal } from '../components/PropertyNotificationModal';
import { RoommateEditorList } from '../components/RoommateEditorList';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatFirestoreTimestamp } from '../lib/firebase';
import {
  deletePropertyCascade,
  formatINR,
  generateSafeId,
  updatePropertyRecord,
} from '../lib/firestoreService';
import { BLUEPRINT_LIMITS, type RoommateEntry } from '../types/rentsafe';

export default function PropertyDetailsPage() {
  const { propertyId } = useParams<{ propertyId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { properties, inspections, photos, reports, loading } = useRentSafeData();
  const navigate = useNavigate();

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyPromptBanner, setNotifyPromptBanner] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Owner inline edit state
  const [editingOwner, setEditingOwner] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');
  const [ownerNotes, setOwnerNotes] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);

  // Roommates inline edit state
  const [editingRoommates, setEditingRoommates] = useState(false);
  const [draftRoommates, setDraftRoommates] = useState<RoommateEntry[]>([]);
  const [savingRoommates, setSavingRoommates] = useState(false);
  const [roommateError, setRoommateError] = useState<string | null>(null);

  const property = properties.find((p) => p.propertyId === propertyId);
  const propertyInspections = inspections.filter((i) => i.propertyId === propertyId);
  const propertyPhotos = photos.filter((ph) => ph.propertyId === propertyId);
  const propertyReports = reports.filter((r) => r.propertyId === propertyId);

  useEffect(() => {
    if (property && searchParams.get('notify') === '1') {
      setNotifyModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [property, searchParams, setSearchParams]);

  const handleDeleteProperty = async () => {
    if (!user || !property) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deletePropertyCascade(user.uid, property.propertyId);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete property.');
      setDeleting(false);
    }
  };

  const openOwnerEditor = () => {
    if (!property) return;
    setOwnerName(property.landlordName || '');
    setOwnerPhone(property.ownerPhone || '');
    setOwnerEmail(property.ownerEmail || '');
    setOwnerAddress(property.ownerAddress || '');
    setOwnerNotes(property.ownerNotes || '');
    setOwnerError(null);
    setEditingOwner(true);
  };

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setOwnerError(null);
    const trimmedEmail = ownerEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setOwnerError('Please enter a valid owner email address.');
      return;
    }

    setSavingOwner(true);
    try {
      await updatePropertyRecord(property.propertyId, {
        landlordName: ownerName,
        ownerPhone,
        ownerEmail: trimmedEmail,
        ownerAddress,
        ownerNotes,
      });
      setEditingOwner(false);
      if (trimmedEmail || (property.roommates || []).some((rm) => rm.email?.trim())) {
        setNotifyPromptBanner('Owner details saved. Would you like to email the updated property record to members?');
      }
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : 'Failed to update owner details.');
    } finally {
      setSavingOwner(false);
    }
  };

  const openRoommatesEditor = (seedEmptyIfNone = false) => {
    if (!property) return;
    const existing = property.roommates || [];
    if (existing.length === 0 && seedEmptyIfNone) {
      setDraftRoommates([
        {
          id: generateSafeId('rm'),
          fullName: '',
          phone: '',
          email: '',
          roomOrBed: '',
          moveInDate: property.moveInDate || '',
          occupation: '',
          emergencyContact: '',
        },
      ]);
    } else {
      setDraftRoommates(existing.map((rm) => ({ ...rm })));
    }
    setRoommateError(null);
    setEditingRoommates(true);
  };

  const handleSaveRoommates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setRoommateError(null);

    for (let i = 0; i < draftRoommates.length; i += 1) {
      const rm = draftRoommates[i];
      const hasAnyOtherField = Boolean(
        rm.phone?.trim() ||
          rm.email?.trim() ||
          rm.roomOrBed?.trim() ||
          rm.occupation?.trim() ||
          rm.emergencyContact?.trim()
      );
      if (!rm.fullName.trim() && hasAnyOtherField) {
        setRoommateError(`Please enter a full name for Roommate #${i + 1} or remove that entry.`);
        return;
      }
      if (rm.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rm.email.trim())) {
        setRoommateError(`Please enter a valid email address for Roommate #${i + 1}.`);
        return;
      }
    }

    setSavingRoommates(true);
    try {
      const nextRoommates = draftRoommates.filter((rm) => rm.fullName.trim().length > 0);
      await updatePropertyRecord(property.propertyId, {
        roommates: nextRoommates,
      });
      setEditingRoommates(false);
      if (property.ownerEmail?.trim() || nextRoommates.some((rm) => rm.email?.trim())) {
        setNotifyPromptBanner('Roommate details saved. Would you like to email the updated property record to members?');
      }
    } catch (err) {
      setRoommateError(err instanceof Error ? err.message : 'Failed to update roommates.');
    } finally {
      setSavingRoommates(false);
    }
  };

  if (loading) {
    return (
      <AppLayout title="Property Details">
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
          <div className="h-6 w-64 bg-slate-200 rounded" />
          <div className="h-4 w-96 bg-slate-100 rounded" />
        </div>
      </AppLayout>
    );
  }

  if (!property) {
    return (
      <AppLayout title="Property Not Found">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <p className="text-sm text-slate-600 mb-4">
            This property could not be found or you do not have access to it.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
          >
            Back to Dashboard
          </Link>
        </div>
      </AppLayout>
    );
  }

  const hasAnyOwnerInfo = Boolean(
    property.landlordName?.trim() ||
      property.ownerPhone?.trim() ||
      property.ownerEmail?.trim() ||
      property.ownerAddress?.trim() ||
      property.ownerNotes?.trim()
  );
  const roommatesList = property.roommates || [];

  return (
    <AppLayout
      title={property.propertyName}
      subtitle={`${property.propertyType} · Room ${property.roomNumber} · ${property.city}, ${property.state}`}
      action={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setNotifyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            Email Members
          </button>
          <Link
            to={`/inspections/new?propertyId=${property.propertyId}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            New Inspection
          </Link>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      }
    >
      <div className="mb-5">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </Link>
      </div>

      {deleteError && (
        <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {deleteError}
        </div>
      )}

      {notifyPromptBanner && (
        <div className="mb-6 p-4 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-medium text-blue-950">{notifyPromptBanner}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setNotifyPromptBanner(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => {
                setNotifyPromptBanner(null);
                setNotifyModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Notify by Email
            </button>
          </div>
        </div>
      )}

      {/* Property Metadata Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
        <h2 className="text-sm font-bold text-slate-900 mb-4">Property Details</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 text-sm">
          <div>
            <p className="text-xs text-slate-500 mb-1">Full Address</p>
            <p className="font-medium text-slate-900">
              {property.address}, {property.city}, {property.state} - {property.pinCode}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Move-In Date</p>
            <p className="font-mono font-medium text-slate-900 tabular-nums">
              {property.moveInDate}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Monthly Rent / Security Deposit</p>
            <p className="font-mono font-medium text-slate-900 tabular-nums">
              {formatINR(property.monthlyRent)} / {formatINR(property.securityDeposit)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Landlord / Warden</p>
            <p className="font-medium text-slate-900">
              {property.landlordName || 'Not specified'}
            </p>
          </div>
        </div>
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-600 space-y-1">
            <div>
              <span className="font-semibold text-slate-800">Configured Rooms: </span>
              {property.rooms.join(' · ')}
            </div>
            {property.lastNotifiedAt && (
              <div className="text-slate-500">
                Last emailed on{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  {property.lastNotifiedAt}
                </span>
                {property.lastNotifiedRecipients?.length
                  ? ` to ${property.lastNotifiedRecipients.join(', ')}`
                  : ''}
              </div>
            )}
          </div>
          {propertyInspections.length >= 2 && (
            <Link
              to={`/compare?propertyId=${property.propertyId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              <GitCompareArrows className="w-4 h-4" />
              Compare Move-In vs Move-Out
            </Link>
          )}
        </div>
      </div>

      {/* Owner Details & Roommates */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        {/* Owner / Landlord Details */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 h-fit">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">Owner / Landlord Details</h2>
            </div>
            {!editingOwner && (
              <button
                type="button"
                onClick={openOwnerEditor}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                {hasAnyOwnerInfo ? 'Edit' : 'Add Details'}
              </button>
            )}
          </div>

          {editingOwner ? (
            <form onSubmit={handleSaveOwner} className="space-y-3.5">
              {ownerError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {ownerError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner / Warden Name
                </label>
                <input
                  type="text"
                  value={ownerName}
                  maxLength={BLUEPRINT_LIMITS.MAX_LANDLORD_NAME}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g., Rajesh Kulkarni"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={ownerPhone}
                    maxLength={BLUEPRINT_LIMITS.MAX_PHONE}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+91 98201 44510"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={ownerEmail}
                    maxLength={BLUEPRINT_LIMITS.MAX_EMAIL}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Owner Address / Office
                </label>
                <input
                  type="text"
                  value={ownerAddress}
                  maxLength={BLUEPRINT_LIMITS.MAX_ADDRESS}
                  onChange={(e) => setOwnerAddress(e.target.value)}
                  placeholder="14th Main, Indiranagar, Bengaluru"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={ownerNotes}
                  maxLength={BLUEPRINT_LIMITS.MAX_OWNER_NOTES}
                  onChange={(e) => setOwnerNotes(e.target.value)}
                  placeholder="Caretaker phone, preferred hours, or agreement reference"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOwner(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOwner}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingOwner ? 'Saving...' : 'Save Owner'}
                </button>
              </div>
            </form>
          ) : !hasAnyOwnerInfo ? (
            <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
              <p className="text-xs text-slate-600 mb-3">
                No owner or warden contact details added yet.
              </p>
              <button
                type="button"
                onClick={openOwnerEditor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
              >
                Add Owner Details
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Name</p>
                <p className="font-semibold text-slate-900">
                  {property.landlordName || 'Not specified'}
                </p>
              </div>
              {property.ownerPhone && (
                <div className="flex items-center gap-2 text-slate-700">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <a
                    href={`tel:${property.ownerPhone}`}
                    className="font-mono text-xs tabular-nums hover:text-blue-700"
                  >
                    {property.ownerPhone}
                  </a>
                </div>
              )}
              {property.ownerEmail && (
                <div className="flex items-center gap-2 text-slate-700">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <a
                    href={`mailto:${property.ownerEmail}`}
                    className="text-xs hover:text-blue-700 break-all"
                  >
                    {property.ownerEmail}
                  </a>
                </div>
              )}
              {property.ownerAddress && (
                <div className="flex items-start gap-2 text-slate-700">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="text-xs leading-relaxed">{property.ownerAddress}</span>
                </div>
              )}
              {property.ownerNotes && (
                <div className="pt-2.5 border-t border-slate-100">
                  <p className="text-xs text-slate-500 mb-0.5">Notes</p>
                  <p className="text-xs text-slate-700 leading-relaxed">{property.ownerNotes}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Roommates & Co-Tenants */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 h-fit">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Roommates &amp; Co-Tenants{' '}
                <span className="font-mono tabular-nums text-slate-500 font-normal">
                  ({roommatesList.length})
                </span>
              </h2>
            </div>
            {!editingRoommates && (
              <button
                type="button"
                onClick={() => openRoommatesEditor(roommatesList.length === 0)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                {roommatesList.length > 0 ? 'Manage Roommates' : 'Add Roommate'}
              </button>
            )}
          </div>

          {editingRoommates ? (
            <form onSubmit={handleSaveRoommates} className="space-y-4">
              {roommateError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {roommateError}
                </div>
              )}
              <RoommateEditorList
                roommates={draftRoommates}
                onChange={setDraftRoommates}
                defaultMoveInDate={property.moveInDate}
              />
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingRoommates(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRoommates}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingRoommates ? 'Saving...' : 'Save Roommates'}
                </button>
              </div>
            </form>
          ) : roommatesList.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
              <p className="text-xs text-slate-600 mb-3">
                No roommates recorded for this property yet.
              </p>
              <button
                type="button"
                onClick={() => openRoommatesEditor(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
              >
                Add First Roommate
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {roommatesList.map((rm) => {
                const subMeta = [rm.roomOrBed, rm.occupation].filter(Boolean);
                return (
                  <div
                    key={rm.id}
                    className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                      <p className="text-sm font-semibold text-slate-900">{rm.fullName}</p>
                      {subMeta.length > 0 && (
                        <p className="text-xs text-slate-600">{subMeta.join(' · ')}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {rm.phone && (
                        <a
                          href={`tel:${rm.phone}`}
                          className="inline-flex items-center gap-1 font-mono tabular-nums hover:text-blue-700"
                        >
                          <Phone className="w-3 h-3 text-slate-400" />
                          {rm.phone}
                        </a>
                      )}
                      {rm.email && (
                        <a
                          href={`mailto:${rm.email}`}
                          className="inline-flex items-center gap-1 hover:text-blue-700"
                        >
                          <Mail className="w-3 h-3 text-slate-400" />
                          {rm.email}
                        </a>
                      )}
                      {rm.moveInDate && (
                        <span className="font-mono tabular-nums text-slate-500">
                          Moved in {rm.moveInDate}
                        </span>
                      )}
                      {rm.emergencyContact && (
                        <span className="text-slate-500">
                          Emergency: {rm.emergencyContact}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Property Condition History Chronological Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Property Condition History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological timeline of move-in and move-out inspections, photos, and PDF reports.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {propertyInspections.length} inspection(s) · {propertyPhotos.length} photo(s)
          </span>
        </div>

        {propertyInspections.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl">
            <ClipboardCheck className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 mb-1">
              No condition inspections recorded yet
            </p>
            <p className="text-xs text-slate-500 mb-4">
              Create a Move-In inspection to establish a baseline for this property.
            </p>
            <Link
              to={`/inspections/new?propertyId=${property.propertyId}&type=move_in`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Start Move-In Inspection
            </Link>
          </div>
        ) : (
          <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
            {propertyInspections.map((insp) => {
              const inspPhotos = propertyPhotos.filter(
                (ph) => ph.inspectionId === insp.inspectionId
              );
              const inspReports = propertyReports.filter(
                (r) => r.inspectionId === insp.inspectionId
              );
              const latestReport = inspReports[0];
              const isCompleted = insp.status === 'completed';

              return (
                <div key={insp.inspectionId} className="relative">
                  <span
                    className={`absolute -left-6 top-1.5 w-4 h-4 rounded-full border-2 border-white ${
                      isCompleted ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/40">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="font-mono tabular-nums">{insp.inspectionDate}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              isCompleted ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isCompleted ? 'Completed & Locked' : 'Draft'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Saved {formatFirestoreTimestamp(insp.createdAt)}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {insp.inspectionType === 'move_in'
                            ? 'Move-In Inspection'
                            : 'Move-Out Inspection'}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/inspections/${insp.inspectionId}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View Details
                        </Link>
                        {!isCompleted && (
                          <Link
                            to={`/inspections/${insp.inspectionId}/edit`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                          >
                            Edit Draft
                          </Link>
                        )}
                        <Link
                          to={`/reports/${insp.inspectionId}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          PDF Report
                        </Link>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3 text-xs pt-3 border-t border-slate-200/80">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Camera className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono tabular-nums">{inspPhotos.length}</span>{' '}
                        photographs uploaded
                      </div>
                      <div className="text-slate-600">
                        Rooms inspected:{' '}
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {insp.roomDetails.length}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        Report status:{' '}
                        <span className="font-medium text-slate-900">
                          {latestReport
                            ? `Generated (${formatFirestoreTimestamp(latestReport.generatedAt)})`
                            : 'Ready to generate'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Property Record?"
        description={`Deleting "${property.propertyName}" will permanently remove this property along with all associated inspections, uploaded photographs, comparison notes, and report logs.`}
        confirmLabel="Delete Property"
        destructive
        loading={deleting}
        onConfirm={handleDeleteProperty}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <PropertyNotificationModal
        open={notifyModalOpen}
        property={property}
        onClose={() => setNotifyModalOpen(false)}
      />
    </AppLayout>
  );
}
