import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, GitCompareArrows, Info, Save } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { EvidenceImage } from '../components/EvidenceImage';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { buildInspectionComparison } from '../lib/comparisonUtils';
import { getComparisonNote, saveComparisonNote } from '../lib/firestoreService';
import type { ComparisonLabel } from '../types/rentsafe';

function labelStyles(label: ComparisonLabel): string {
  switch (label) {
    case 'No reported change':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'Condition improved':
      return 'text-blue-700 bg-blue-50 border-blue-200';
    case 'New damage reported':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'Requires manual review':
    default:
      return 'text-amber-800 bg-amber-50 border-amber-200';
  }
}

export default function CompareInspectionsPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { properties, inspections, photos, loading } = useRentSafeData();

  const [selectedPropertyId, setSelectedPropertyId] = useState(
    searchParams.get('propertyId') || ''
  );
  const [moveInId, setMoveInId] = useState('');
  const [moveOutId, setMoveOutId] = useState('');

  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [overallExplanation, setOverallExplanation] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedPropertyId && properties.length > 0) {
      setSelectedPropertyId(properties[0].propertyId);
    }
  }, [properties, selectedPropertyId]);

  const propertyInspections = useMemo(
    () => inspections.filter((i) => i.propertyId === selectedPropertyId),
    [inspections, selectedPropertyId]
  );

  const moveInOptions = useMemo(
    () => propertyInspections.filter((i) => i.inspectionType === 'move_in'),
    [propertyInspections]
  );
  const moveOutOptions = useMemo(
    () => propertyInspections.filter((i) => i.inspectionType === 'move_out'),
    [propertyInspections]
  );

  useEffect(() => {
    if (moveInOptions.length > 0 && !moveInOptions.some((i) => i.inspectionId === moveInId)) {
      setMoveInId(moveInOptions[0].inspectionId);
    } else if (moveInOptions.length === 0) {
      setMoveInId('');
    }
  }, [moveInOptions, moveInId]);

  useEffect(() => {
    if (moveOutOptions.length > 0 && !moveOutOptions.some((i) => i.inspectionId === moveOutId)) {
      setMoveOutId(moveOutOptions[0].inspectionId);
    } else if (moveOutOptions.length === 0) {
      setMoveOutId('');
    }
  }, [moveOutOptions, moveOutId]);

  const moveInInspection = moveInOptions.find((i) => i.inspectionId === moveInId);
  const moveOutInspection = moveOutOptions.find((i) => i.inspectionId === moveOutId);

  useEffect(() => {
    if (!user || !selectedPropertyId || !moveInId || !moveOutId) {
      setExplanations({});
      setOverallExplanation('');
      return;
    }
    let active = true;
    void (async () => {
      try {
        const existing = await getComparisonNote(
          user.uid,
          selectedPropertyId,
          moveInId,
          moveOutId
        );
        if (!active) return;
        if (existing) {
          setExplanations(existing.explanations || {});
          setOverallExplanation(existing.overallExplanation || '');
        } else {
          setExplanations({});
          setOverallExplanation('');
        }
      } catch {
        // Ignore initial load error if record doesn't exist yet
      }
    })();
    return () => {
      active = false;
    };
  }, [user, selectedPropertyId, moveInId, moveOutId]);

  const comparison = useMemo(() => {
    if (!moveInInspection || !moveOutInspection) return null;
    return buildInspectionComparison(moveInInspection, moveOutInspection);
  }, [moveInInspection, moveOutInspection]);

  const handleSaveExplanations = async () => {
    if (!user || !selectedPropertyId || !moveInId || !moveOutId) return;
    setSavingNotes(true);
    setSavedMsg(null);
    setSaveErr(null);
    try {
      await saveComparisonNote({
        userId: user.uid,
        propertyId: selectedPropertyId,
        moveInInspectionId: moveInId,
        moveOutInspectionId: moveOutId,
        explanations,
        overallExplanation,
      });
      setSavedMsg('Comparison explanations saved to your property record.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Failed to save explanations.');
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <AppLayout
      title="Move-In vs Move-Out Comparison"
      subtitle="Side-by-side comparison of initial and final conditions with room for tenant explanations."
    >
      {/* Selector Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Property</label>
            <select
              value={selectedPropertyId}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {properties.map((p) => (
                <option key={p.propertyId} value={p.propertyId}>
                  {p.propertyName} (Room {p.roomNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Initial Move-In Inspection
            </label>
            <select
              value={moveInId}
              onChange={(e) => setMoveInId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {moveInOptions.length === 0 ? (
                <option value="">No Move-In inspection found</option>
              ) : (
                moveInOptions.map((i) => (
                  <option key={i.inspectionId} value={i.inspectionId}>
                    {i.inspectionDate} ({i.status})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Final Move-Out Inspection
            </label>
            <select
              value={moveOutId}
              onChange={(e) => setMoveOutId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {moveOutOptions.length === 0 ? (
                <option value="">No Move-Out inspection found</option>
              ) : (
                moveOutOptions.map((i) => (
                  <option key={i.inspectionId} value={i.inspectionId}>
                    {i.inspectionDate} ({i.status})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Non-Liability Notice */}
      <div className="mb-6 p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex items-start gap-3 text-xs text-slate-700 leading-relaxed">
        <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <p>
          Comparison labels summarize differences between user-submitted move-in and move-out
          entries. Visual or checklist differences do not establish causation or liability. Use the
          explanation fields below to record normal wear, pre-existing issues, or landlord-agreed
          repairs.
        </p>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse h-52" />
      ) : !comparison || !moveInInspection || !moveOutInspection ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto">
          <GitCompareArrows className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900 mb-1">
            Both Move-In and Move-Out inspections are needed
          </h2>
          <p className="text-sm text-slate-600 mb-5">
            {!moveInInspection && !moveOutInspection
              ? 'Create a Move-In inspection and a Move-Out inspection for this property to compare conditions.'
              : !moveInInspection
                ? 'This property is missing a Move-In inspection record.'
                : 'Create a Move-Out inspection for this property to compare against your Move-In baseline.'}
          </p>
          {selectedPropertyId && (
            <Link
              to={`/inspections/new?propertyId=${selectedPropertyId}&type=${
                !moveInInspection ? 'move_in' : 'move_out'
              }`}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Create {!moveInInspection ? 'Move-In' : 'Move-Out'} Inspection
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500 mb-1">No Reported Change</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {comparison.stats.noReportedChange}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500 mb-1">Condition Improved</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-700">
                {comparison.stats.conditionImproved}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500 mb-1">New Damage Reported</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-red-700">
                {comparison.stats.newDamageReported}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500 mb-1">Requires Manual Review</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700">
                {comparison.stats.requiresManualReview}
              </p>
            </div>
          </div>

          {/* Room-by-Room Side-by-Side Comparison */}
          {comparison.rooms.map((roomName) => {
            const roomRows = comparison.rows.filter((r) => r.roomName === roomName);
            const roomMoveInPhotos = photos.filter(
              (p) => p.inspectionId === moveInInspection.inspectionId && p.roomName === roomName
            );
            const roomMoveOutPhotos = photos.filter(
              (p) => p.inspectionId === moveOutInspection.inspectionId && p.roomName === roomName
            );

            return (
              <div
                key={roomName}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">{roomName}</h2>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {roomMoveInPhotos.length} move-in photo(s) · {roomMoveOutPhotos.length} move-out
                    photo(s)
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {roomRows.map((row) => (
                    <div key={row.key} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{row.category}</h3>
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-md border w-fit ${labelStyles(
                            row.label
                          )}`}
                        >
                          {row.label}
                        </span>
                      </div>

                      <div className="grid md:grid-cols-2 gap-4 text-xs">
                        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-semibold text-slate-700">
                              Move-In ({moveInInspection.inspectionDate})
                            </span>
                            <span className="font-semibold text-slate-900">
                              {row.moveInItem?.condition || 'Not recorded'}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            {row.moveInItem?.notes?.trim() || 'No notes recorded.'}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-semibold text-slate-700">
                              Move-Out ({moveOutInspection.inspectionDate})
                            </span>
                            <span className="font-semibold text-slate-900">
                              {row.moveOutItem?.condition || 'Not recorded'}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            {row.moveOutItem?.notes?.trim() || 'No notes recorded.'}
                          </p>
                        </div>
                      </div>

                      <div>
                        <input
                          type="text"
                          value={explanations[row.key] || ''}
                          onChange={(e) =>
                            setExplanations((prev) => ({
                              ...prev,
                              [row.key]: e.target.value,
                            }))
                          }
                          maxLength={500}
                          placeholder="Add tenant explanation or manual review note (optional)"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Side-by-side Room Photos */}
                {(roomMoveInPhotos.length > 0 || roomMoveOutPhotos.length > 0) && (
                  <div className="p-5 bg-slate-50/60 border-t border-slate-200 grid md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">
                        Move-In Photos ({roomName})
                      </p>
                      {roomMoveInPhotos.length === 0 ? (
                        <p className="text-xs text-slate-500">No move-in photos for this room.</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          {roomMoveInPhotos.map((ph) => (
                            <div
                              key={ph.photoId}
                              className="rounded-lg overflow-hidden border border-slate-200 bg-white"
                            >
                              <EvidenceImage
                                src={ph.downloadUrl}
                                alt={ph.description || ph.category}
                                className="w-full h-24 object-cover"
                              />
                              <p className="p-2 text-[11px] text-slate-600 truncate">
                                {ph.category}
                                {ph.description ? `: ${ph.description}` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">
                        Move-Out Photos ({roomName})
                      </p>
                      {roomMoveOutPhotos.length === 0 ? (
                        <p className="text-xs text-slate-500">No move-out photos for this room.</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          {roomMoveOutPhotos.map((ph) => (
                            <div
                              key={ph.photoId}
                              className="rounded-lg overflow-hidden border border-slate-200 bg-white"
                            >
                              <EvidenceImage
                                src={ph.downloadUrl}
                                alt={ph.description || ph.category}
                                className="w-full h-24 object-cover"
                              />
                              <p className="p-2 text-[11px] text-slate-600 truncate">
                                {ph.category}
                                {ph.description ? `: ${ph.description}` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Overall Comparison Summary + Save Explanations */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              Overall Manual Review &amp; Tenant Explanation
            </h2>
            <textarea
              rows={3}
              value={overallExplanation}
              onChange={(e) => setOverallExplanation(e.target.value)}
              placeholder="Record general context about normal wear and tear, repainting agreement, or handover notes..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {savedMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {savedMsg}
              </div>
            )}
            {saveErr && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {saveErr}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveExplanations}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingNotes ? 'Saving Explanations...' : 'Save Review Notes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
