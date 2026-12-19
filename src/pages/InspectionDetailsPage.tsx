import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Edit3,
  FileDown,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EvidenceImage } from '../components/EvidenceImage';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatFirestoreTimestamp } from '../lib/firebase';
import {
  deleteInspectionRecord,
  deletePhotoEvidence,
  uploadInspectionPhoto,
} from '../lib/firestoreService';
import {
  BLUEPRINT_LIMITS,
  INSPECTION_CATEGORIES,
  type InspectionCategory,
  type PhotoEvidenceRecord,
} from '../types/rentsafe';

export default function InspectionDetailsPage() {
  const { inspectionId } = useParams<{ inspectionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { properties, inspections, photos, loading } = useRentSafeData();

  const inspection = inspections.find((i) => i.inspectionId === inspectionId);
  const property = inspection
    ? properties.find((p) => p.propertyId === inspection.propertyId)
    : undefined;
  const inspectionPhotos = photos.filter((p) => p.inspectionId === inspectionId);

  const [uploadRoom, setUploadRoom] = useState('');
  const [uploadCategory, setUploadCategory] = useState<InspectionCategory>('Walls and Paint');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [photoToDelete, setPhotoToDelete] = useState<PhotoEvidenceRecord | null>(null);
  const [confirmDeleteInsp, setConfirmDeleteInsp] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (loading) {
    return (
      <AppLayout title="Inspection Record">
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
          <div className="h-6 w-60 bg-slate-200 rounded" />
          <div className="h-40 bg-slate-100 rounded" />
        </div>
      </AppLayout>
    );
  }

  if (!inspection) {
    return (
      <AppLayout title="Inspection Not Found">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <p className="text-sm text-slate-600 mb-4">
            This inspection record could not be found or you do not have permission to view it.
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

  const effectiveRoom = uploadRoom || inspection.roomDetails[0]?.roomName || 'Main Room';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setUploadError(null);
    setUploading(true);
    setUploadPct(0);
    try {
      await uploadInspectionPhoto({
        userId: user.uid,
        propertyId: inspection.propertyId,
        inspectionId: inspection.inspectionId,
        roomName: effectiveRoom,
        category: uploadCategory,
        description: uploadDesc,
        inspectionDate: inspection.inspectionDate,
        file,
        onProgress: (pct) => setUploadPct(pct),
      });
      setUploadDesc('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!photoToDelete) return;
    setDeleting(true);
    try {
      await deletePhotoEvidence(photoToDelete);
      setPhotoToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteInspection = async () => {
    if (!user) return;
    setDeleting(true);
    try {
      await deleteInspectionRecord(user.uid, inspection.inspectionId);
      navigate(property ? `/properties/${property.propertyId}` : '/dashboard', { replace: true });
    } finally {
      setDeleting(false);
    }
  };

  const typeLabel =
    inspection.inspectionType === 'move_in' ? 'Move-In Inspection' : 'Move-Out Inspection';
  const isCompleted = inspection.status === 'completed';

  return (
    <AppLayout
      title={typeLabel}
      subtitle={`${property?.propertyName || 'Property'} · Inspection Date: ${inspection.inspectionDate}`}
      action={
        <div className="flex flex-wrap items-center gap-2.5">
          {!isCompleted && (
            <Link
              to={`/inspections/${inspection.inspectionId}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4" />
              Edit Draft
            </Link>
          )}
          <Link
            to={`/reports/${inspection.inspectionId}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            Preview &amp; Download PDF
          </Link>
        </div>
      }
    >
      <div className="flex items-center justify-between mb-5">
        <Link
          to={property ? `/properties/${property.propertyId}` : '/dashboard'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Property History
        </Link>

        <button
          type="button"
          onClick={() => setConfirmDeleteInsp(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete Record
        </button>
      </div>

      {/* Status & Metadata Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 grid sm:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block mb-1">Status</span>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isCompleted ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {isCompleted && <Lock className="w-3.5 h-3.5" />}
            {isCompleted ? 'Completed & Locked' : 'Draft (Editable)'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block mb-1">Inspection Date</span>
          <span className="font-mono font-medium text-slate-900 tabular-nums">
            {inspection.inspectionDate}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block mb-1">Saved Timestamp</span>
          <span className="font-mono text-slate-800 tabular-nums">
            {formatFirestoreTimestamp(inspection.createdAt)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block mb-1">Attached Photos</span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {inspectionPhotos.length}
          </span>
        </div>
      </div>

      {/* Room-Wise Checklist Summary */}
      <div className="space-y-6 mb-8">
        {inspection.roomDetails.map((room) => (
          <div key={room.roomName} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{room.roomName}</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {room.items.length} categories
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {room.items.map((item) => {
                const condColor =
                  item.condition === 'Major Damage'
                    ? 'text-red-700'
                    : item.condition === 'Minor Damage'
                      ? 'text-amber-700'
                      : item.condition === 'Good'
                        ? 'text-emerald-700'
                        : 'text-slate-500';
                return (
                  <div
                    key={item.category}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.category}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {item.notes?.trim() || 'No notes recorded.'}
                      </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <span className={`text-xs font-semibold ${condColor}`}>
                        {item.condition}
                      </span>
                      {item.existingDamageMarked && (
                        <p className="text-[11px] text-amber-700 mt-0.5">Marked existing damage</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Overall Notes & Reviewed Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-8 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 mb-1.5">Overall Inspection Notes</h2>
          <p className="text-sm text-slate-700 whitespace-pre-line">
            {inspection.overallNotes?.trim() || 'No overall notes provided.'}
          </p>
        </div>
        {inspection.reviewedSummary?.trim() && (
          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-sm font-bold text-blue-800 mb-1.5">
              Tenant-Reviewed Inspection Summary
            </h3>
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {inspection.reviewedSummary}
            </p>
          </div>
        )}
      </div>

      {/* Photographic Evidence + Add More Photos */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Photographic Evidence</h2>
            <p className="text-xs text-slate-500">
              Upload timestamps reflect server receipt; file modified metadata is shown separately.
            </p>
          </div>
        </div>

        {/* Upload Bar */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 mb-6 space-y-3">
          {uploadError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {uploadError}
            </div>
          )}
          <div className="grid sm:grid-cols-3 gap-3">
            <select
              value={effectiveRoom}
              onChange={(e) => setUploadRoom(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {inspection.roomDetails.map((r) => (
                <option key={r.roomName} value={r.roomName}>
                  {r.roomName}
                </option>
              ))}
            </select>
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as InspectionCategory)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {INSPECTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={uploadDesc}
              onChange={(e) => setUploadDesc(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.MAX_PHOTO_DESC}
              placeholder="Photo description"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? `Uploading ${uploadPct}%...` : 'Upload Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              Camera Capture
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                disabled={uploading}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {inspectionPhotos.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No photos attached to this inspection yet.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {inspectionPhotos.map((ph) => (
              <div
                key={ph.photoId}
                className="border border-slate-200 rounded-xl overflow-hidden bg-white"
              >
                <div className="aspect-[4/3] bg-slate-100 relative">
                  <EvidenceImage
                    src={ph.downloadUrl}
                    alt={`${ph.roomName} ${ph.category}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoToDelete(ph)}
                    className="absolute top-2 right-2 p-1.5 bg-white/95 text-red-600 rounded-lg shadow-xs hover:bg-red-50"
                    aria-label="Delete photo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3.5 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    {ph.roomName} · {ph.category}
                  </p>
                  <p className="text-slate-600">{ph.description || 'No description provided.'}</p>
                  <p className="text-slate-400 font-mono tabular-nums">
                    Uploaded: {formatFirestoreTimestamp(ph.uploadedAt)}
                  </p>
                  {ph.captureTimestamp && (
                    <p className="text-slate-400 font-mono tabular-nums">
                      File modified: {formatFirestoreTimestamp(ph.captureTimestamp)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(photoToDelete)}
        title="Delete Photo Evidence?"
        description="This will remove the photograph from Firebase Storage and unlink it from this inspection."
        confirmLabel="Delete Photo"
        destructive
        loading={deleting}
        onConfirm={handleDeletePhoto}
        onCancel={() => setPhotoToDelete(null)}
      />

      <ConfirmDialog
        open={confirmDeleteInsp}
        title="Delete Inspection Record?"
        description="This will permanently delete this inspection checklist and its attached photographs."
        confirmLabel="Delete Inspection"
        destructive
        loading={deleting}
        onConfirm={handleDeleteInspection}
        onCancel={() => setConfirmDeleteInsp(false)}
      />
    </AppLayout>
  );
}
