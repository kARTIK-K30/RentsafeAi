import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Search, Trash2, Upload, X } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EvidenceImage } from '../components/EvidenceImage';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatFirestoreTimestamp } from '../lib/firebase';
import {
  deletePhotoEvidence,
  resolveImageMimeType,
  uploadInspectionPhoto,
} from '../lib/firestoreService';
import {
  BLUEPRINT_LIMITS,
  INSPECTION_CATEGORIES,
  type InspectionCategory,
  type PhotoEvidenceRecord,
} from '../types/rentsafe';

export default function PhotoGalleryPage() {
  const { user } = useAuth();
  const { properties, inspections, photos, loading } = useRentSafeData();

  const [filterPropertyId, setFilterPropertyId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload panel state
  const [showUpload, setShowUpload] = useState(false);
  const [targetPropertyId, setTargetPropertyId] = useState('');
  const [targetInspectionId, setTargetInspectionId] = useState('');
  const [targetRoom, setTargetRoom] = useState('');
  const [targetCategory, setTargetCategory] = useState<InspectionCategory>('Walls and Paint');
  const [targetDesc, setTargetDesc] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [selectedPhoto, setSelectedPhoto] = useState<PhotoEvidenceRecord | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<PhotoEvidenceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const availableInspections = useMemo(() => {
    const pid = targetPropertyId || properties[0]?.propertyId;
    return inspections.filter((i) => i.propertyId === pid);
  }, [inspections, properties, targetPropertyId]);

  const activeInspection = useMemo(() => {
    return (
      availableInspections.find((i) => i.inspectionId === targetInspectionId) ||
      availableInspections[0]
    );
  }, [availableInspections, targetInspectionId]);

  const filteredPhotos = useMemo(() => {
    return photos.filter((ph) => {
      if (filterPropertyId !== 'all' && ph.propertyId !== filterPropertyId) return false;
      if (filterCategory !== 'all' && ph.category !== filterCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          ph.roomName.toLowerCase().includes(q) ||
          ph.category.toLowerCase().includes(q) ||
          ph.description.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [photos, filterPropertyId, filterCategory, searchQuery]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!resolveImageMimeType(file)) {
      setUploadError('Only JPEG, PNG, and WebP formats are supported.');
      return;
    }
    if (file.size > BLUEPRINT_LIMITS.MAX_PHOTO_SIZE_BYTES) {
      setUploadError('Image exceeds the 10 MB maximum file size.');
      return;
    }

    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(file);
    setPendingPreview(URL.createObjectURL(file));
  };

  const clearPendingFile = () => {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(null);
    setPendingPreview(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !pendingFile || !activeInspection) {
      setUploadError('Select an inspection and an image file before uploading.');
      return;
    }

    const roomName = targetRoom || activeInspection.roomDetails[0]?.roomName || 'Main Room';
    setUploading(true);
    setUploadPct(0);
    setUploadError(null);

    try {
      await uploadInspectionPhoto({
        userId: user.uid,
        propertyId: activeInspection.propertyId,
        inspectionId: activeInspection.inspectionId,
        roomName,
        category: targetCategory,
        description: targetDesc,
        inspectionDate: activeInspection.inspectionDate,
        file: pendingFile,
        onProgress: (pct) => setUploadPct(pct),
      });
      clearPendingFile();
      setTargetDesc('');
      setShowUpload(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!photoToDelete) return;
    setDeleting(true);
    try {
      await deletePhotoEvidence(photoToDelete);
      if (selectedPhoto?.photoId === photoToDelete.photoId) {
        setSelectedPhoto(null);
      }
      setPhotoToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Photo Evidence Gallery"
      subtitle="Browse, tag, upload, and manage photographic condition evidence across your properties."
      action={
        inspections.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowUpload((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {showUpload ? 'Close Uploader' : 'Upload Photo'}
          </button>
        ) : undefined
      }
    >
      {/* Upload Drawer Card */}
      {showUpload && (
        <form
          onSubmit={handleUploadSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Upload Evidence Photograph</h2>
            <span className="text-xs text-slate-500">JPEG, PNG, WebP · Max 10 MB</span>
          </div>

          {uploadError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {uploadError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Property</label>
              <select
                value={targetPropertyId || properties[0]?.propertyId || ''}
                onChange={(e) => {
                  setTargetPropertyId(e.target.value);
                  setTargetInspectionId('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {properties.map((p) => (
                  <option key={p.propertyId} value={p.propertyId}>
                    {p.propertyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Inspection</label>
              <select
                value={activeInspection?.inspectionId || ''}
                onChange={(e) => setTargetInspectionId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {availableInspections.length === 0 ? (
                  <option value="">No inspections for property</option>
                ) : (
                  availableInspections.map((i) => (
                    <option key={i.inspectionId} value={i.inspectionId}>
                      {i.inspectionType === 'move_in' ? 'Move-In' : 'Move-Out'} ({i.inspectionDate})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room</label>
              <select
                value={targetRoom || activeInspection?.roomDetails[0]?.roomName || ''}
                onChange={(e) => setTargetRoom(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {(activeInspection?.roomDetails || []).map((r) => (
                  <option key={r.roomName} value={r.roomName}>
                    {r.roomName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value as InspectionCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {INSPECTION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Damage / Condition Description
              </label>
              <input
                type="text"
                value={targetDesc}
                onChange={(e) => setTargetDesc(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.MAX_PHOTO_DESC}
                placeholder="e.g., Scratch on wooden wardrobe door"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mb-3"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-blue-700" />
                  Select File
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-blue-700" />
                  Camera
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {pendingPreview && (
              <div className="flex items-center gap-4 p-3 border border-slate-200 rounded-xl bg-slate-50">
                <img
                  src={pendingPreview}
                  alt="Selected preview"
                  className="w-24 h-20 object-cover rounded-lg border border-slate-200"
                />
                <div className="flex-1 min-w-0 text-xs">
                  <p className="font-semibold text-slate-900 truncate">{pendingFile?.name}</p>
                  <p className="text-slate-500 mt-0.5 font-mono tabular-nums">
                    {pendingFile ? `${Math.round(pendingFile.size / 1024)} KB` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={clearPendingFile}
                    className="mt-1.5 text-red-600 font-medium hover:underline"
                  >
                    Remove before upload
                  </button>
                </div>
              </div>
            )}
          </div>

          {uploading && (
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div
                className="bg-blue-700 h-2 transition-all"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !pendingFile || !activeInspection}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
            >
              {uploading ? `Uploading (${uploadPct}%)...` : 'Save Evidence Photo'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room, category, or note..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={filterPropertyId}
          onChange={(e) => setFilterPropertyId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Properties</option>
          {properties.map((p) => (
            <option key={p.propertyId} value={p.propertyId}>
              {p.propertyName}
            </option>
          ))}
        </select>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Categories</option>
          {INSPECTION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Camera className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900 mb-1">No photographs found</h2>
          <p className="text-sm text-slate-600 mb-5">
            {inspections.length === 0
              ? 'Create a property and start an inspection to attach photographic evidence.'
              : 'Upload photographs from this gallery or directly inside an inspection checklist.'}
          </p>
          {inspections.length === 0 && (
            <Link
              to="/inspections/new"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg"
            >
              Start an Inspection
            </Link>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPhotos.map((ph) => {
            const prop = properties.find((p) => p.propertyId === ph.propertyId);
            const insp = inspections.find((i) => i.inspectionId === ph.inspectionId);
            return (
              <div
                key={ph.photoId}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="aspect-[4/3] bg-slate-100 relative cursor-pointer"
                  onClick={() => setSelectedPhoto(ph)}
                >
                  <EvidenceImage
                    src={ph.downloadUrl}
                    alt={`${ph.roomName} ${ph.category}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoToDelete(ph);
                    }}
                    className="absolute top-2 right-2 p-1.5 bg-white/95 text-red-600 rounded-lg shadow-xs hover:bg-red-50"
                    aria-label="Delete photo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>{prop?.propertyName || 'Property'}</span>
                    <span className="font-mono tabular-nums">
                      {insp?.inspectionType === 'move_out' ? 'Move-Out' : 'Move-In'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {ph.roomName} · {ph.category}
                  </p>
                  <p className="text-slate-600 line-clamp-2">
                    {ph.description || 'No description added.'}
                  </p>
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 font-mono tabular-nums space-y-0.5">
                    <p>Uploaded: {formatFirestoreTimestamp(ph.uploadedAt)}</p>
                    <p>
                      File Modified:{' '}
                      {ph.captureTimestamp
                        ? formatFirestoreTimestamp(ph.captureTimestamp)
                        : 'Unavailable'}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedPhoto.roomName} · {selectedPhoto.category}
                </h3>
                <p className="text-xs text-slate-500">
                  Inspection Date: {selectedPhoto.inspectionDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-950 max-h-[65vh] flex items-center justify-center">
              <EvidenceImage
                src={selectedPhoto.downloadUrl}
                alt={selectedPhoto.description || selectedPhoto.roomName}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div className="p-5 text-xs text-slate-600 space-y-1">
              <p className="text-sm font-medium text-slate-900">
                {selectedPhoto.description || 'No description provided.'}
              </p>
              <p className="font-mono tabular-nums">
                Server Upload Timestamp: {formatFirestoreTimestamp(selectedPhoto.uploadedAt)}
              </p>
              <p className="font-mono tabular-nums">
                File Last-Modified Metadata:{' '}
                {selectedPhoto.captureTimestamp
                  ? formatFirestoreTimestamp(selectedPhoto.captureTimestamp)
                  : 'Not provided by browser'}
              </p>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(photoToDelete)}
        title="Delete Photograph?"
        description="This permanently removes the photo from Firebase Storage and your inspection gallery."
        confirmLabel="Delete Photo"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPhotoToDelete(null)}
      />
    </AppLayout>
  );
}
