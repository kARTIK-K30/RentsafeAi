import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Camera,
  ClipboardCheck,
  FileText,
  GitCompareArrows,
  Plus,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatFirestoreTimestamp, timestampToMillis } from '../lib/firebase';
import { formatINR } from '../lib/firestoreService';

export default function DashboardPage() {
  const { userProfile } = useAuth();
  const { properties, inspections, photos, reports, loading, dataError } = useRentSafeData();

  const moveInCount = inspections.filter((i) => i.inspectionType === 'move_in').length;
  const moveOutCount = inspections.filter((i) => i.inspectionType === 'move_out').length;
  const pendingDraftCount = inspections.filter((i) => i.status === 'draft').length;

  const recentActivities = [
    ...inspections.map((insp) => {
      const prop = properties.find((p) => p.propertyId === insp.propertyId);
      return {
        id: insp.inspectionId,
        kind: 'Inspection',
        title: `${insp.inspectionType === 'move_in' ? 'Move-in' : 'Move-out'} inspection · ${
          prop?.propertyName || 'Property'
        }`,
        status: insp.status === 'completed' ? 'Completed' : 'Draft',
        timeMillis: timestampToMillis(insp.updatedAt || insp.createdAt),
        timeText: formatFirestoreTimestamp(insp.updatedAt || insp.createdAt),
        href: `/inspections/${insp.inspectionId}`,
      };
    }),
    ...photos.map((photo) => {
      const prop = properties.find((p) => p.propertyId === photo.propertyId);
      return {
        id: photo.photoId,
        kind: 'Photo',
        title: `Photo added (${photo.roomName} · ${photo.category}) · ${
          prop?.propertyName || 'Property'
        }`,
        status: 'Uploaded',
        timeMillis: timestampToMillis(photo.uploadedAt),
        timeText: formatFirestoreTimestamp(photo.uploadedAt),
        href: `/inspections/${photo.inspectionId}`,
      };
    }),
    ...reports.map((rep) => {
      const prop = properties.find((p) => p.propertyId === rep.propertyId);
      return {
        id: rep.reportId,
        kind: 'Report',
        title: `PDF report ${rep.reportStatus} · ${prop?.propertyName || 'Property'}`,
        status: 'Ready',
        timeMillis: timestampToMillis(rep.generatedAt),
        timeText: formatFirestoreTimestamp(rep.generatedAt),
        href: `/reports/${rep.inspectionId}`,
      };
    }),
  ]
    .sort((a, b) => b.timeMillis - a.timeMillis)
    .slice(0, 6);

  return (
    <AppLayout
      title={`Welcome back${userProfile?.fullName ? `, ${userProfile.fullName.split(' ')[0]}` : ''}`}
      subtitle="Overview of your registered rental accommodations, inspections, and photographic records."
      action={
        <div className="flex items-center gap-2.5">
          <Link
            to="/properties/new"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </Link>
          <Link
            to="/inspections/new"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="w-4 h-4" />
            Start Inspection
          </Link>
        </div>
      }
    >
      {dataError && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          Could not load some Firebase records: {dataError}
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {[
          { label: 'Registered Properties', value: properties.length },
          { label: 'Total Inspections', value: inspections.length },
          { label: 'Move-In Inspections', value: moveInCount },
          { label: 'Move-Out Inspections', value: moveOutCount },
          { label: 'Drafts Pending', value: pendingDraftCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
          >
            <p className="text-xs font-medium text-slate-500 mb-2">{stat.label}</p>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {loading ? '—' : stat.value}
            </p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-52 bg-white border border-slate-200 rounded-xl p-6 animate-pulse"
            >
              <div className="h-5 w-48 bg-slate-200 rounded mb-3" />
              <div className="h-4 w-72 bg-slate-100 rounded mb-6" />
              <div className="h-20 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : properties.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 mb-2">
            Register your first rental property
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-6 max-w-md mx-auto">
            Add your PG, hostel room, shared flat, or apartment to start recording room-wise
            move-in checklists, photographs, and downloadable PDF reports.
          </p>
          <Link
            to="/properties/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add New Property
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-8">
          {/* Properties Column */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Your Registered Properties</h2>
              <Link
                to="/compare"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                <GitCompareArrows className="w-3.5 h-3.5" />
                Compare Reports
              </Link>
            </div>

            <div className="space-y-4">
              {properties.map((prop) => {
                const propInspections = inspections.filter(
                  (i) => i.propertyId === prop.propertyId
                );
                const latestInspection = propInspections[0];
                const completedCount = propInspections.filter(
                  (i) => i.status === 'completed'
                ).length;
                const draftCount = propInspections.filter((i) => i.status === 'draft').length;
                const propPhotosCount = photos.filter(
                  (ph) => ph.propertyId === prop.propertyId
                ).length;

                let statusText = 'No inspections yet';
                let statusColor = 'text-slate-600';
                if (completedCount > 0 && draftCount === 0) {
                  statusText = `${completedCount} Completed`;
                  statusColor = 'text-emerald-700';
                } else if (draftCount > 0) {
                  statusText = `${draftCount} Draft in progress`;
                  statusColor = 'text-amber-700';
                }

                return (
                  <div
                    key={prop.propertyId}
                    className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-1">
                          <span>{prop.propertyType}</span>
                          <span aria-hidden="true">·</span>
                          <span>Room {prop.roomNumber}</span>
                          {prop.roommates && prop.roommates.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {prop.roommates.length} roommate
                                {prop.roommates.length > 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                        </div>
                        <Link
                          to={`/properties/${prop.propertyId}`}
                          className="text-lg font-bold text-slate-900 hover:text-blue-700 transition-colors block truncate"
                        >
                          {prop.propertyName}
                        </Link>
                        <p className="text-sm text-slate-600 mt-0.5">
                          {prop.address}, {prop.city}, {prop.state} - {prop.pinCode}
                        </p>
                      </div>
                      <Link
                        to={`/properties/${prop.propertyId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-blue-700 whitespace-nowrap shrink-0"
                      >
                        Property History
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-100 text-xs mb-4">
                      <div>
                        <span className="text-slate-500 block">Move-In Date</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {prop.moveInDate}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Last Inspection</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {latestInspection ? latestInspection.inspectionDate : 'None'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Deposit</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {formatINR(prop.securityDeposit)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Photos Attached</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {propPhotosCount}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/inspections/new?propertyId=${prop.propertyId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Start Inspection
                      </Link>
                      {latestInspection && (
                        <Link
                          to={`/inspections/${latestInspection.inspectionId}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View Latest Inspection
                        </Link>
                      )}
                      {propInspections.length >= 2 && (
                        <Link
                          to={`/compare?propertyId=${prop.propertyId}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          <GitCompareArrows className="w-3.5 h-3.5" />
                          Compare Reports
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Activity Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
              <Link to="/photos" className="text-xs font-medium text-blue-700 hover:text-blue-800">
                View Gallery
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {recentActivities.length === 0 ? (
                <div className="p-6 text-center">
                  <Camera className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-800 mb-1">No inspection activity yet</p>
                  <p className="text-xs text-slate-500">
                    Start your first move-in inspection to record condition ratings and photos.
                  </p>
                </div>
              ) : (
                recentActivities.map((act) => (
                  <Link
                    key={`${act.kind}_${act.id}`}
                    to={act.href}
                    className="block p-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span>{act.kind}</span>
                      <span
                        className={`font-medium ${
                          act.status === 'Completed' || act.status === 'Ready'
                            ? 'text-emerald-700'
                            : act.status === 'Draft'
                              ? 'text-amber-700'
                              : 'text-blue-700'
                        }`}
                      >
                        {act.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 leading-snug mb-1">
                      {act.title}
                    </p>
                    <p className="text-xs font-mono text-slate-400 tabular-nums">{act.timeText}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
