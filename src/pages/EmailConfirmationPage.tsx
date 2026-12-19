import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Home,
  Mail,
  XCircle,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { useRentSafeData } from '../context/DataContext';
import type { RecipientSendResult } from '../lib/gmailNotificationService';

interface EmailConfirmationLocationState {
  propertyName?: string;
  propertyType?: string;
  roomNumber?: string;
  sentAt?: string;
  senderEmail?: string;
  attachmentFilename?: string | null;
  results?: RecipientSendResult[];
}

export default function EmailConfirmationPage() {
  const { propertyId } = useParams<{ propertyId: string }>();
  const location = useLocation();
  const { properties } = useRentSafeData();

  const state = (location.state as EmailConfirmationLocationState | null) || null;
  const property = properties.find((p) => p.propertyId === propertyId);

  const propertyName = state?.propertyName || property?.propertyName || 'Rental Property';
  const propertyType = state?.propertyType || property?.propertyType || '';
  const roomNumber = state?.roomNumber || property?.roomNumber || '';
  const sentAt = state?.sentAt || property?.lastNotifiedAt || 'Just now';
  const senderEmail = state?.senderEmail || '';
  const attachmentFilename = state?.attachmentFilename || null;

  const results: RecipientSendResult[] =
    state?.results ||
    (property?.lastNotifiedRecipients || []).map((email, idx) => ({
      recipient: {
        id: `saved_${idx}`,
        role:
          property?.ownerEmail?.trim().toLowerCase() === email.trim().toLowerCase()
            ? 'Owner'
            : 'Roommate',
        name: email,
        email,
      },
      ok: true,
    }));

  const sentCount = results.filter((r) => r.ok).length;

  return (
    <AppLayout
      title="Email Notification Confirmation"
      subtitle={`${propertyName}${propertyType ? ` · ${propertyType}` : ''}${roomNumber ? ` · Room ${roomNumber}` : ''}`}
    >
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <Link
            to={propertyId ? `/properties/${propertyId}` : '/dashboard'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Property Details
          </Link>
        </div>

        {/* Success Confirmation Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 pb-6 border-b border-slate-200">
            <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Email Notifications Sent Successfully
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                RentSafe delivered <span className="font-mono font-semibold tabular-nums">{sentCount}</span>{' '}
                of <span className="font-mono font-semibold tabular-nums">{results.length}</span>{' '}
                notification email{results.length === 1 ? '' : 's'} with your property, owner, and
                roommate details{senderEmail ? ` from ${senderEmail}` : ''}.
              </p>
              <p className="text-xs font-mono text-slate-500 tabular-nums mt-2">
                Sent on {sentAt}
              </p>
            </div>
          </div>

          {/* Attached PDF Info */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex items-start gap-3">
            <FileText className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">PDF Attachment Included</p>
              <p className="text-slate-600 mt-0.5 font-mono break-all">
                {attachmentFilename || 'Property & room inspection summary included in email body'}
              </p>
            </div>
          </div>

          {/* Recipient Delivery Breakdown */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
              Delivery Summary ({results.length})
            </h3>
            {results.length === 0 ? (
              <p className="text-xs text-slate-600">
                Notification record saved. View your property details to send or review recipients.
              </p>
            ) : (
              <div className="space-y-2.5">
                {results.map((item) => (
                  <div
                    key={item.recipient.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {item.recipient.name}{' '}
                          <span className="font-normal text-slate-500">
                            · {item.recipient.role}
                          </span>
                        </p>
                        <p className="text-slate-600 truncate">{item.recipient.email}</p>
                        {item.error && <p className="text-red-700 mt-0.5">{item.error}</p>}
                      </div>
                    </div>
                    {item.ok ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Sent via Gmail
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-700 whitespace-nowrap">
                        <XCircle className="w-3.5 h-3.5" />
                        Failed
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Next Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Home className="w-3.5 h-3.5" />
              Dashboard
            </Link>
            {propertyId && (
              <Link
                to={`/inspections/new?propertyId=${propertyId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Start Room Inspection
              </Link>
            )}
            <Link
              to={propertyId ? `/properties/${propertyId}` : '/dashboard'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              View Property Details
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
