import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, FileText, Mail, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import { formatINR, updatePropertyRecord } from '../lib/firestoreService';
import {
  collectPropertyRecipients,
  sendPropertyNotificationsViaGmail,
  type EmailAttachment,
  type RecipientSendResult,
} from '../lib/gmailNotificationService';
import {
  generateInspectionPdf,
  generatePropertyBaselinePdf,
  pdfDocToBase64,
} from '../lib/pdfGenerator';
import type { PropertyRecord } from '../types/rentsafe';

interface PropertyNotificationModalProps {
  open: boolean;
  property: PropertyRecord;
  onClose: () => void;
}

const BASELINE_PDF_OPTION = '__BASELINE__';

export function PropertyNotificationModal({
  open,
  property,
  onClose,
}: PropertyNotificationModalProps) {
  const navigate = useNavigate();
  const {
    user,
    userProfile,
    gmailConnected,
    connectGmailSender,
    getGmailAccessToken,
    clearGmailAccessToken,
  } = useAuth();
  const { inspections, photos } = useRentSafeData();

  const propertyInspections = useMemo(
    () => inspections.filter((i) => i.propertyId === property.propertyId),
    [inspections, property.propertyId]
  );

  const { recipients, missingEmailMembers } = collectPropertyRecipients(property);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [attachPdf, setAttachPdf] = useState(true);
  const [selectedPdfSource, setSelectedPdfSource] = useState<string>(BASELINE_PDF_OPTION);
  const [connecting, setConnecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedResults, setFailedResults] = useState<RecipientSendResult[] | null>(null);

  useEffect(() => {
    if (open) {
      const { recipients: currentRecipients } = collectPropertyRecipients(property);
      setSelectedIds(currentRecipients.map((r) => r.id));
      setAttachPdf(true);
      setSelectedPdfSource(
        propertyInspections.length > 0 ? propertyInspections[0].inspectionId : BASELINE_PDF_OPTION
      );
      setError(null);
      setFailedResults(null);
    }
  }, [open, property, propertyInspections]);

  if (!open) return null;

  const selectedRecipients = recipients.filter((r) => selectedIds.includes(r.id));
  const tenantName = userProfile?.fullName || user?.displayName || 'Tenant';
  const tenantEmail = userProfile?.email || user?.email || '';

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConnectGmail = async () => {
    setError(null);
    setConnecting(true);
    try {
      await connectGmailSender();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect Gmail.');
    } finally {
      setConnecting(false);
    }
  };

  const handleConfirmSend = async () => {
    if (selectedRecipients.length === 0) {
      setError('Select at least one recipient with a valid email address.');
      return;
    }

    const token = getGmailAccessToken();
    if (!token) {
      setError('Please connect your Gmail account first.');
      return;
    }

    setError(null);
    setFailedResults(null);
    setSending(true);
    try {
      let attachment: EmailAttachment | undefined;
      if (attachPdf) {
        const chosenInspection =
          selectedPdfSource !== BASELINE_PDF_OPTION
            ? propertyInspections.find((i) => i.inspectionId === selectedPdfSource)
            : undefined;

        if (chosenInspection) {
          const inspPhotos = photos.filter(
            (p) => p.inspectionId === chosenInspection.inspectionId
          );
          const generated = await generateInspectionPdf({
            reportId: `EMAIL_${chosenInspection.inspectionId.slice(-8).toUpperCase()}`,
            tenant: userProfile,
            fallbackTenantName: tenantName,
            property,
            inspection: chosenInspection,
            photos: inspPhotos,
          });
          URL.revokeObjectURL(generated.blobUrl);
          attachment = {
            filename: generated.filename,
            mimeType: 'application/pdf',
            base64Data: pdfDocToBase64(generated.doc),
          };
        } else {
          const generated = generatePropertyBaselinePdf({
            tenant: userProfile,
            fallbackTenantName: tenantName,
            property,
          });
          attachment = {
            filename: generated.filename,
            mimeType: 'application/pdf',
            base64Data: pdfDocToBase64(generated.doc),
          };
        }

        if (attachment.base64Data.length > 22 * 1024 * 1024) {
          setError(
            'The generated inspection PDF exceeds Gmail attachment limits (~16 MB). Please uncheck the attachment or reduce photo sizes and try again.'
          );
          setSending(false);
          return;
        }
      }

      const sendResults = await sendPropertyNotificationsViaGmail({
        accessToken: token,
        property,
        recipients: selectedRecipients,
        tenantName,
        tenantEmail,
        appUrl: window.location.origin,
        attachment,
      });

      const hadUnauthorized = sendResults.some((r) => r.unauthorized);
      if (hadUnauthorized) {
        clearGmailAccessToken();
      }

      const succeededEmails = sendResults
        .filter((r) => r.ok)
        .map((r) => r.recipient.email);

      if (succeededEmails.length > 0) {
        const nowLabel = new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        await updatePropertyRecord(property.propertyId, {
          lastNotifiedAt: nowLabel,
          lastNotifiedRecipients: succeededEmails,
        });

        onClose();
        navigate(`/properties/${property.propertyId}/email-sent`, {
          state: {
            propertyName: property.propertyName,
            propertyType: property.propertyType,
            roomNumber: property.roomNumber,
            sentAt: nowLabel,
            senderEmail: tenantEmail,
            attachmentFilename: attachment?.filename || null,
            results: sendResults,
          },
        });
        return;
      }

      setFailedResults(sendResults);
      setError('Could not deliver the notification email. See details below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email notifications.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notify-modal-title"
    >
      <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-blue-700" />
            <h2 id="notify-modal-title" className="text-base font-bold text-slate-900">
              Send Property Notification Emails
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending || connecting}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md disabled:opacity-40"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {failedResults && (
            <div className="space-y-2">
              {failedResults.map((item) => (
                <div
                  key={item.recipient.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50/50 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {item.recipient.name} · {item.recipient.role}
                    </p>
                    <p className="text-slate-600 truncate">{item.recipient.email}</p>
                    {item.error && <p className="text-red-700 mt-0.5">{item.error}</p>}
                  </div>
                  <span className="font-semibold text-red-700 whitespace-nowrap">Failed</span>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Confirm sending an email via your Gmail account with the registered property details
            and PDF report to the selected owner and roommate email addresses below.
          </p>

          {/* Recipient Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-900">
                Recipients ({selectedRecipients.length} of {recipients.length} selected)
              </span>
            </div>

            {recipients.length === 0 ? (
              <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600">
                No email addresses are saved for the owner or roommates on this property yet. Add an
                owner email or roommate email first to send notifications.
              </div>
            ) : (
              <div className="space-y-2">
                {recipients.map((rec) => {
                  const checked = selectedIds.includes(rec.id);
                  return (
                    <label
                      key={rec.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-blue-300 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRecipient(rec.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {rec.name}{' '}
                            <span className="font-normal text-slate-500">
                              · {rec.role}
                              {rec.roomOrBed ? ` (${rec.roomOrBed})` : ''}
                            </span>
                          </p>
                          <p className="text-slate-600 truncate">{rec.email}</p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {missingEmailMembers.length > 0 && (
              <p className="mt-2.5 text-xs text-slate-500">
                Skipped (no email saved):{' '}
                {missingEmailMembers.map((m) => `${m.name} (${m.role})`).join(', ')}.
              </p>
            )}
          </div>

          {/* Room Inspection PDF Attachment */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={attachPdf}
                onChange={(e) => setAttachPdf(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-700" />
                  Attach Room Inspection PDF Report
                </span>
                <p className="text-slate-600 mt-0.5">
                  {propertyInspections.length > 0
                    ? 'Includes property details, room-wise checklist ratings, notes, and uploaded photos.'
                    : 'No inspection saved yet — attaches a Property & Room Baseline PDF with owner, roommates, and rooms.'}
                </p>
              </div>
            </label>

            {attachPdf && propertyInspections.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select Inspection Report to Attach
                </label>
                <select
                  value={selectedPdfSource}
                  onChange={(e) => setSelectedPdfSource(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {propertyInspections.map((insp) => (
                    <option key={insp.inspectionId} value={insp.inspectionId}>
                      {insp.inspectionType === 'move_in' ? 'Move-In' : 'Move-Out'} Inspection (
                      {insp.inspectionDate}) · {insp.status === 'completed' ? 'Finalized' : 'Draft'}
                    </option>
                  ))}
                  <option value={BASELINE_PDF_OPTION}>
                    Property &amp; Room Baseline Summary Only
                  </option>
                </select>
              </div>
            )}
          </div>

          {/* Data Included Preview */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
            <p className="font-semibold text-slate-900">Data Included in Email</p>
            <p className="text-slate-700">
              <span className="font-medium text-slate-600">Subject:</span> RentSafe Property
              Notification: {property.propertyName} (Room {property.roomNumber})
            </p>
            <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-600 pt-1 border-t border-slate-200/80">
              <div>
                Property: <span className="text-slate-900">{property.propertyName}</span>
              </div>
              <div>
                Move-In:{' '}
                <span className="font-mono tabular-nums text-slate-900">
                  {property.moveInDate}
                </span>
              </div>
              <div>
                Rent / Deposit:{' '}
                <span className="font-mono tabular-nums text-slate-900">
                  {formatINR(property.monthlyRent)} / {formatINR(property.securityDeposit)}
                </span>
              </div>
              <div>
                Members:{' '}
                <span className="text-slate-900">
                  Owner + {property.roommates?.length || 0} roommate(s)
                </span>
              </div>
            </div>
          </div>

          {/* Gmail Authorization Step if not connected in current session */}
          {!gmailConnected && recipients.length > 0 && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4 space-y-3">
              <p className="text-xs text-slate-700 leading-relaxed">
                Connect your Google / Gmail account for this session so RentSafe can send these
                notifications with your permission.
              </p>
              <button
                type="button"
                disabled={connecting}
                onClick={handleConnectGmail}
                className="inline-flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-xs disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                {connecting ? 'Connecting Gmail...' : 'Connect Gmail Account'}
              </button>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={sending || connecting}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              sending ||
              connecting ||
              !gmailConnected ||
              selectedRecipients.length === 0
            }
            onClick={handleConfirmSend}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            {sending
              ? 'Generating PDF & Sending...'
              : `Confirm & Send (${selectedRecipients.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
