import { jsPDF } from 'jspdf';
import { auth, formatFirestoreTimestamp } from './firebase';
import { formatINR } from './firestoreService';
import type {
  InspectionRecord,
  PhotoEvidenceRecord,
  PropertyRecord,
  UserProfile,
} from '../types/rentsafe';

export const REPORT_DISCLAIMER =
  'This report is a user-generated record of observed property conditions. It does not independently verify the accuracy of submitted information and is not a guarantee of legal or financial outcomes.';

async function loadImageAsDataUrl(
  url: string
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' | 'WEBP' } | null> {
  try {
    const headers: Record<string, string> = {};
    if (url.startsWith('/api/photos/')) {
      const token = await auth.currentUser?.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(url, { mode: 'cors', headers });
    if (!response.ok) return null;
    const blob = await response.blob();
    const format: 'JPEG' | 'PNG' | 'WEBP' = blob.type.includes('png')
      ? 'PNG'
      : blob.type.includes('webp')
        ? 'WEBP'
        : 'JPEG';

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, format };
  } catch {
    return null;
  }
}

export async function generateInspectionPdf(params: {
  reportId: string;
  tenant: UserProfile | null;
  fallbackTenantName: string;
  property: PropertyRecord;
  inspection: InspectionRecord;
  photos: PhotoEvidenceRecord[];
}): Promise<{ doc: jsPDF; blobUrl: string; filename: string }> {
  const { reportId, tenant, fallbackTenantName, property, inspection, photos } = params;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      pdf.addPage();
      y = 18;
    }
  };

  // Header Banner
  pdf.setFillColor(15, 23, 42); // Navy #0F172A
  pdf.rect(0, 0, pageWidth, 28, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('RentSafe', margin, 13);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(191, 219, 254);
  pdf.text('Document Today. Protect Tomorrow.', margin, 20);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(255, 255, 255);
  const typeLabel =
    inspection.inspectionType === 'move_in' ? 'MOVE-IN INSPECTION REPORT' : 'MOVE-OUT INSPECTION REPORT';
  pdf.text(typeLabel, pageWidth - margin, 13, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(203, 213, 225);
  pdf.text(`Report ID: ${reportId}`, pageWidth - margin, 20, { align: 'right' });

  y = 38;

  // Report Metadata & Tenant / Property Summary
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('1. Property & Tenancy Details', margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 6;

  const tenantName = tenant?.fullName || fallbackTenantName || 'Tenant';
  const generatedTimestamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const ownerDetailsParts = [
    property.landlordName?.trim() || 'Not specified',
    property.ownerPhone?.trim() ? `Phone: ${property.ownerPhone.trim()}` : '',
    property.ownerEmail?.trim() ? `Email: ${property.ownerEmail.trim()}` : '',
  ].filter(Boolean);

  const metaRows: [string, string][] = [
    ['Tenant Name', `${tenantName}${tenant?.userType ? ` (${tenant.userType})` : ''}`],
    ['Property Name', `${property.propertyName} — ${property.propertyType}`],
    ['Room / Unit', property.roomNumber],
    ['Address', `${property.address}, ${property.city}, ${property.state} - ${property.pinCode}`],
    ['Owner / Landlord', ownerDetailsParts.join(' · ')],
    ...(property.ownerAddress?.trim()
      ? ([['Owner Address', property.ownerAddress.trim()]] as [string, string][])
      : []),
    ...(property.ownerNotes?.trim()
      ? ([['Owner Notes', property.ownerNotes.trim()]] as [string, string][])
      : []),
    ['Move-In Date', property.moveInDate],
    ['Monthly Rent / Deposit', `${formatINR(property.monthlyRent)} / ${formatINR(property.securityDeposit)}`],
    ['Inspection Date', inspection.inspectionDate],
    ['Inspection Record Status', inspection.status === 'completed' ? 'Finalized Record' : 'Draft Record'],
    ['Inspection Saved Timestamp', formatFirestoreTimestamp(inspection.createdAt)],
    ['Report Generated Timestamp', generatedTimestamp],
  ];

  pdf.setFontSize(9.5);
  for (const [label, value] of metaRows) {
    ensureSpace(8);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(71, 85, 105);
    pdf.text(`${label}:`, margin, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(15, 23, 42);
    const wrapped = pdf.splitTextToSize(value, contentWidth - 52);
    pdf.text(wrapped, margin + 52, y);
    y += wrapped.length * 4.8 + 1.5;
  }

  if (property.roommates && property.roommates.length > 0) {
    ensureSpace(14);
    y += 2;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Roommates / Co-Tenants (${property.roommates.length}):`, margin, y);
    y += 5;

    for (const rm of property.roommates) {
      const rmMeta = [
        rm.roomOrBed?.trim(),
        rm.phone?.trim(),
        rm.email?.trim(),
        rm.occupation?.trim(),
        rm.moveInDate?.trim() ? `Move-in: ${rm.moveInDate.trim()}` : '',
        rm.emergencyContact?.trim() ? `Emergency: ${rm.emergencyContact.trim()}` : '',
      ].filter(Boolean);
      const lineText =
        rmMeta.length > 0 ? `${rm.fullName} (${rmMeta.join(' · ')})` : rm.fullName;
      const wrapped = pdf.splitTextToSize(`• ${lineText}`, contentWidth - 4);
      ensureSpace(wrapped.length * 4.6 + 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(wrapped, margin + 3, y);
      y += wrapped.length * 4.6 + 1.2;
    }
  }

  y += 4;

  // Room-Wise Checklist
  ensureSpace(16);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text('2. Room-Wise Condition Checklist', margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  for (const room of inspection.roomDetails) {
    ensureSpace(18);
    pdf.setFillColor(241, 245, 249);
    pdf.rect(margin, y - 4.5, contentWidth, 7.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(room.roomName, margin + 3, y + 0.5);
    y += 6.5;

    for (const item of room.items) {
      const noteText = item.notes?.trim() ? item.notes.trim() : 'No additional notes recorded.';
      const noteLines = pdf.splitTextToSize(noteText, contentWidth - 62);
      const rowHeight = Math.max(7, noteLines.length * 4.4 + 3.5);
      ensureSpace(rowHeight + 2);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(30, 41, 59);
      pdf.text(item.category, margin + 2, y);

      const condLabel = item.existingDamageMarked
        ? `${item.condition} (Existing Damage)`
        : item.condition;
      if (item.condition === 'Major Damage') {
        pdf.setTextColor(185, 28, 28);
      } else if (item.condition === 'Minor Damage') {
        pdf.setTextColor(180, 83, 9);
      } else if (item.condition === 'Good') {
        pdf.setTextColor(21, 128, 61);
      } else {
        pdf.setTextColor(100, 116, 139);
      }
      pdf.text(condLabel, margin + 62, y);

      y += 4.5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text(noteLines, margin + 4, y);
      y += noteLines.length * 4.2 + 2.5;

      pdf.setDrawColor(241, 245, 249);
      pdf.line(margin, y - 1, pageWidth - margin, y - 1);
    }
    y += 3;
  }

  // Overall Inspection Notes
  ensureSpace(22);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text('3. Overall Inspection Summary & Notes', margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 6;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(30, 41, 59);
  const overallText = inspection.overallNotes?.trim() || 'No overall notes recorded.';
  const overallLines = pdf.splitTextToSize(overallText, contentWidth);
  ensureSpace(overallLines.length * 4.8 + 4);
  pdf.text(overallLines, margin, y);
  y += overallLines.length * 4.8 + 4;

  if (inspection.reviewedSummary?.trim()) {
    ensureSpace(18);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(29, 78, 216);
    pdf.text('Tenant-Reviewed Inspection Summary:', margin, y);
    y += 5;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(30, 41, 59);
    const summaryLines = pdf.splitTextToSize(inspection.reviewedSummary.trim(), contentWidth);
    ensureSpace(summaryLines.length * 4.6 + 6);
    pdf.text(summaryLines, margin, y);
    y += summaryLines.length * 4.6 + 6;
  }

  // Photographic Evidence
  ensureSpace(20);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`4. Photographic Evidence (${photos.length})`, margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  if (photos.length === 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('No photographs were attached to this inspection record.', margin, y);
    y += 8;
  } else {
    for (let idx = 0; idx < photos.length; idx += 1) {
      const photo = photos[idx];
      ensureSpace(64);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(margin, y, contentWidth, 56, 2, 2);

      const loaded = await loadImageAsDataUrl(photo.downloadUrl);
      if (loaded) {
        try {
          pdf.addImage(loaded.dataUrl, loaded.format, margin + 3, y + 3, 60, 48, undefined, 'FAST');
        } catch {
          pdf.setFontSize(8);
          pdf.setTextColor(100, 116, 139);
          pdf.text('Image preview unavailable', margin + 8, y + 26);
        }
      } else {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin + 3, y + 3, 60, 48, 'F');
        pdf.setFontSize(8);
        pdf.setTextColor(100, 116, 139);
        pdf.text('Stored in Firebase Storage', margin + 10, y + 26);
      }

      const textX = margin + 68;
      const textWidth = contentWidth - 72;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`Photo ${idx + 1}: ${photo.roomName} — ${photo.category}`, textX, y + 8);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      const descLines = pdf.splitTextToSize(
        `Description: ${photo.description || 'No description provided.'}`,
        textWidth
      );
      pdf.text(descLines.slice(0, 3), textX, y + 14);

      pdf.setTextColor(100, 116, 139);
      pdf.text(`Inspection Date: ${photo.inspectionDate}`, textX, y + 30);
      pdf.text(`Upload Timestamp: ${formatFirestoreTimestamp(photo.uploadedAt)}`, textX, y + 35);
      pdf.text(
        `File Modified Metadata: ${photo.captureTimestamp ? formatFirestoreTimestamp(photo.captureTimestamp) : 'Not available'}`,
        textX,
        y + 40
      );
      pdf.text(`Storage Path: ${photo.imageStoragePath.slice(0, 56)}`, textX, y + 45);

      y += 61;
    }
  }

  // Disclaimer Box
  ensureSpace(28);
  y += 2;
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text('IMPORTANT DISCLAIMER', margin + 4, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  const discLines = pdf.splitTextToSize(REPORT_DISCLAIMER, contentWidth - 8);
  pdf.text(discLines, margin + 4, y + 11.5);

  const blob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const safeName = property.propertyName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const filename = `RentSafe_${safeName}_${inspection.inspectionType}_${inspection.inspectionDate}.pdf`;

  return { doc: pdf, blobUrl, filename };
}

export function pdfDocToBase64(doc: jsPDF): string {
  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function generatePropertyBaselinePdf(params: {
  tenant: UserProfile | null;
  fallbackTenantName: string;
  property: PropertyRecord;
}): { doc: jsPDF; filename: string } {
  const { tenant, fallbackTenantName, property } = params;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      pdf.addPage();
      y = 18;
    }
  };

  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pageWidth, 28, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('RentSafe', margin, 13);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(191, 219, 254);
  pdf.text('Document Today. Protect Tomorrow.', margin, 20);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(255, 255, 255);
  pdf.text('PROPERTY & ROOM RECORD', pageWidth - margin, 13, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(203, 213, 225);
  pdf.text(`Property ID: ${property.propertyId}`, pageWidth - margin, 20, { align: 'right' });

  y = 38;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('1. Property & Tenancy Details', margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 6;

  const tenantName = tenant?.fullName || fallbackTenantName || 'Tenant';
  const ownerDetailsParts = [
    property.landlordName?.trim() || 'Not specified',
    property.ownerPhone?.trim() ? `Phone: ${property.ownerPhone.trim()}` : '',
    property.ownerEmail?.trim() ? `Email: ${property.ownerEmail.trim()}` : '',
  ].filter(Boolean);

  const metaRows: [string, string][] = [
    ['Tenant Name', `${tenantName}${tenant?.userType ? ` (${tenant.userType})` : ''}`],
    ['Property Name', `${property.propertyName} — ${property.propertyType}`],
    ['Room / Unit', property.roomNumber],
    ['Address', `${property.address}, ${property.city}, ${property.state} - ${property.pinCode}`],
    ['Owner / Landlord', ownerDetailsParts.join(' · ')],
    ...(property.ownerAddress?.trim()
      ? ([['Owner Address', property.ownerAddress.trim()]] as [string, string][])
      : []),
    ...(property.ownerNotes?.trim()
      ? ([['Owner Notes', property.ownerNotes.trim()]] as [string, string][])
      : []),
    ['Move-In Date', property.moveInDate],
    ['Monthly Rent / Deposit', `${formatINR(property.monthlyRent)} / ${formatINR(property.securityDeposit)}`],
  ];

  pdf.setFontSize(9.5);
  for (const [label, value] of metaRows) {
    ensureSpace(8);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(71, 85, 105);
    pdf.text(`${label}:`, margin, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(15, 23, 42);
    const wrapped = pdf.splitTextToSize(value, contentWidth - 52);
    pdf.text(wrapped, margin + 52, y);
    y += wrapped.length * 4.8 + 1.5;
  }

  if (property.roommates && property.roommates.length > 0) {
    ensureSpace(14);
    y += 2;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Roommates / Co-Tenants (${property.roommates.length}):`, margin, y);
    y += 5;

    for (const rm of property.roommates) {
      const rmMeta = [
        rm.roomOrBed?.trim(),
        rm.phone?.trim(),
        rm.email?.trim(),
        rm.occupation?.trim(),
        rm.moveInDate?.trim() ? `Move-in: ${rm.moveInDate.trim()}` : '',
        rm.emergencyContact?.trim() ? `Emergency: ${rm.emergencyContact.trim()}` : '',
      ].filter(Boolean);
      const lineText =
        rmMeta.length > 0 ? `${rm.fullName} (${rmMeta.join(' · ')})` : rm.fullName;
      const wrapped = pdf.splitTextToSize(`• ${lineText}`, contentWidth - 4);
      ensureSpace(wrapped.length * 4.6 + 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(wrapped, margin + 3, y);
      y += wrapped.length * 4.6 + 1.2;
    }
  }

  y += 6;
  ensureSpace(18);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text('2. Configured Rooms & Inspection Areas', margin, y);
  y += 4;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(30, 41, 59);
  for (const room of property.rooms) {
    ensureSpace(7);
    pdf.text(`• ${room}`, margin + 3, y);
    y += 5.5;
  }

  y += 4;
  ensureSpace(28);
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text('IMPORTANT DISCLAIMER', margin + 4, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  const discLines = pdf.splitTextToSize(REPORT_DISCLAIMER, contentWidth - 8);
  pdf.text(discLines, margin + 4, y + 11.5);

  const safeName = property.propertyName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const filename = `RentSafe_${safeName}_Property_Record_${property.moveInDate}.pdf`;
  return { doc: pdf, filename };
}
