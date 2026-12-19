import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText, RefreshCw } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatFirestoreTimestamp } from '../lib/firebase';
import { createReportAuditRecord, formatINR } from '../lib/firestoreService';
import { generateInspectionPdf, REPORT_DISCLAIMER } from '../lib/pdfGenerator';

export default function PdfReportPreviewPage() {
  const { inspectionId } = useParams<{ inspectionId: string }>();
  const { user, userProfile } = useAuth();
  const { properties, inspections, photos, reports, loading } = useRentSafeData();

  const [generating, setGenerating] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>('RentSafe_Report.pdf');
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const pdfDocRef = useRef<{ save: (name: string) => void } | null>(null);

  const inspection = inspectionId
    ? inspections.find((i) => i.inspectionId === inspectionId)
    : undefined;
  const property = inspection
    ? properties.find((p) => p.propertyId === inspection.propertyId)
    : undefined;
  const inspectionPhotos = inspection
    ? photos.filter((p) => p.inspectionId === inspection.inspectionId)
    : [];

  const buildPdf = async (isRegenerate: boolean) => {
    if (!user || !inspection || !property) return;
    setGenerating(true);
    setGenError(null);
    try {
      const reportId = await createReportAuditRecord({
        userId: user.uid,
        propertyId: property.propertyId,
        inspectionId: inspection.inspectionId,
        reportStatus: isRegenerate ? 'regenerated' : 'generated',
        photoCount: inspectionPhotos.length,
      });

      const result = await generateInspectionPdf({
        reportId,
        tenant: userProfile,
        fallbackTenantName: user.displayName || user.email || 'Tenant',
        property,
        inspection,
        photos: inspectionPhotos,
      });

      if (blobUrl) URL.revokeObjectURL(blobUrl);
      pdfDocRef.current = result.doc;
      setBlobUrl(result.blobUrl);
      setFilename(result.filename);
      setActiveReportId(reportId);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (inspection && property && user && !blobUrl && !generating && !activeReportId) {
      void buildPdf(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspection?.inspectionId, property?.propertyId, user?.uid]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  // Index view when visiting /reports without an inspectionId
  if (!inspectionId) {
    return (
      <AppLayout
        title="PDF Inspection Reports"
        subtitle="Preview, download, and regenerate formatted PDF reports for any inspection."
      >
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse h-48" />
        ) : inspections.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1">No inspection reports yet</h2>
            <p className="text-sm text-slate-600 mb-5">
              Complete a move-in or move-out inspection to generate a downloadable PDF report.
            </p>
            <Link
              to="/inspections/new"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg"
            >
              Start New Inspection
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {inspections.map((insp) => {
                const prop = properties.find((p) => p.propertyId === insp.propertyId);
                const inspPhotoCount = photos.filter(
                  (ph) => ph.inspectionId === insp.inspectionId
                ).length;
                const latestRep = reports.find((r) => r.inspectionId === insp.inspectionId);
                return (
                  <div
                    key={insp.inspectionId}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                        <span>{prop?.propertyName || 'Property'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{insp.inspectionDate}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{inspPhotoCount} photos</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {insp.inspectionType === 'move_in'
                          ? 'Move-In Inspection Report'
                          : 'Move-Out Inspection Report'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {latestRep
                          ? `Last generated ${formatFirestoreTimestamp(latestRep.generatedAt)}`
                          : 'Not exported yet'}
                      </p>
                    </div>
                    <Link
                      to={`/reports/${insp.inspectionId}`}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Preview &amp; Download PDF
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </AppLayout>
    );
  }

  if (!loading && (!inspection || !property)) {
    return (
      <AppLayout title="Report Unavailable">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <p className="text-sm text-slate-600 mb-4">
            The requested inspection record could not be loaded.
          </p>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
          >
            View All Reports
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="PDF Report Preview"
      subtitle={`${property?.propertyName || ''} · ${
        inspection?.inspectionType === 'move_in' ? 'Move-In' : 'Move-Out'
      } (${inspection?.inspectionDate || ''})`}
      action={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={generating}
            onClick={() => void buildPdf(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            Regenerate Report
          </button>
          <button
            type="button"
            disabled={generating || !pdfDocRef.current}
            onClick={() => pdfDocRef.current?.save(filename)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
        </div>
      }
    >
      <div className="mb-5 flex items-center justify-between">
        <Link
          to={inspection ? `/inspections/${inspection.inspectionId}` : '/reports'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Inspection Details
        </Link>
        {activeReportId && (
          <span className="text-xs font-mono text-slate-500">Report ID: {activeReportId}</span>
        )}
      </div>

      {genError && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {genError}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Live Embedded PDF Preview */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Generated PDF Document</span>
            {blobUrl && (
              <a
                href={blobUrl}
                download={filename}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Direct File Link
              </a>
            )}
          </div>
          {generating ? (
            <div className="h-[620px] flex flex-col items-center justify-center text-sm text-slate-500 gap-3">
              <div className="w-7 h-7 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
              Building PDF report and embedding photographs...
            </div>
          ) : blobUrl ? (
            <iframe
              src={blobUrl}
              title="RentSafe PDF Inspection Report Preview"
              className="w-full h-[640px] border-0"
            />
          ) : (
            <div className="h-[400px] flex items-center justify-center text-sm text-slate-500">
              Click Regenerate Report to build the PDF preview.
            </div>
          )}
        </div>

        {/* Structured Print Summary Fallback / Quick Audit */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 h-fit">
          <div>
            <p className="text-xs font-mono text-blue-700 mb-1">Report Contents Summary</p>
            <h2 className="text-base font-bold text-slate-900">{property?.propertyName}</h2>
            <p className="text-xs text-slate-600 mt-1">
              {property?.address}, {property?.city}, {property?.state} - {property?.pinCode}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 text-xs">
            <div>
              <span className="text-slate-500 block">Tenant</span>
              <span className="font-semibold text-slate-900">
                {userProfile?.fullName || user?.displayName || 'Tenant'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Rent / Deposit</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {formatINR(property?.monthlyRent)} / {formatINR(property?.securityDeposit)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Rooms Included</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {inspection?.roomDetails.length || 0}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Photos Attached</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {inspectionPhotos.length}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Owner / Landlord</span>
              <span className="font-medium text-slate-900">
                {property?.landlordName || 'Not specified'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Roommates Listed</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {property?.roommates?.length || 0}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-900">Flagged Conditions in Report</h3>
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {inspection?.roomDetails.flatMap((room) =>
                room.items
                  .filter((i) => i.condition === 'Minor Damage' || i.condition === 'Major Damage')
                  .map((i) => (
                    <div
                      key={`${room.roomName}_${i.category}`}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-slate-900">
                          {room.roomName} · {i.category}
                        </span>
                        <span
                          className={
                            i.condition === 'Major Damage' ? 'text-red-700' : 'text-amber-700'
                          }
                        >
                          {i.condition}
                        </span>
                      </div>
                      {i.notes && <p className="text-slate-600 mt-1">{i.notes}</p>}
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-800 mb-1">Report Disclaimer</p>
            <p>{REPORT_DISCLAIMER}</p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
