import {
  type ChecklistItem,
  type ComparisonLabel,
  type ConditionRating,
  type InspectionCategory,
  type InspectionRecord,
  INSPECTION_CATEGORIES,
} from '../types/rentsafe';

const CONDITION_SEVERITY: Record<ConditionRating, number> = {
  Good: 0,
  'Minor Damage': 1,
  'Major Damage': 2,
  'Not Applicable': -1,
};

export interface CategoryComparisonRow {
  key: string;
  roomName: string;
  category: InspectionCategory;
  moveInItem: ChecklistItem | null;
  moveOutItem: ChecklistItem | null;
  label: ComparisonLabel;
}

export interface ComparisonSummaryStats {
  totalCategoriesCompared: number;
  noReportedChange: number;
  conditionImproved: number;
  newDamageReported: number;
  requiresManualReview: number;
}

export function determineComparisonLabel(
  moveIn: ChecklistItem | null,
  moveOut: ChecklistItem | null
): ComparisonLabel {
  if (!moveIn || !moveOut) {
    return 'Requires manual review';
  }

  const inSev = CONDITION_SEVERITY[moveIn.condition];
  const outSev = CONDITION_SEVERITY[moveOut.condition];

  if (inSev === -1 && outSev === -1) {
    return 'No reported change';
  }
  if (inSev === -1 || outSev === -1) {
    return 'Requires manual review';
  }
  if (outSev > inSev) {
    return 'New damage reported';
  }
  if (outSev < inSev) {
    return 'Condition improved';
  }

  const inNotes = moveIn.notes.trim().toLowerCase();
  const outNotes = moveOut.notes.trim().toLowerCase();
  if (outNotes && outNotes !== inNotes && outSev > 0) {
    return 'Requires manual review';
  }

  return 'No reported change';
}

export function buildInspectionComparison(
  moveIn: InspectionRecord,
  moveOut: InspectionRecord
): { rows: CategoryComparisonRow[]; stats: ComparisonSummaryStats; rooms: string[] } {
  const roomSet = new Set<string>();
  moveIn.roomDetails.forEach((r) => roomSet.add(r.roomName));
  moveOut.roomDetails.forEach((r) => roomSet.add(r.roomName));
  const rooms = Array.from(roomSet);

  const rows: CategoryComparisonRow[] = [];
  const stats: ComparisonSummaryStats = {
    totalCategoriesCompared: 0,
    noReportedChange: 0,
    conditionImproved: 0,
    newDamageReported: 0,
    requiresManualReview: 0,
  };

  for (const roomName of rooms) {
    const inRoom = moveIn.roomDetails.find((r) => r.roomName === roomName);
    const outRoom = moveOut.roomDetails.find((r) => r.roomName === roomName);

    for (const category of INSPECTION_CATEGORIES) {
      const moveInItem = inRoom?.items.find((i) => i.category === category) ?? null;
      const moveOutItem = outRoom?.items.find((i) => i.category === category) ?? null;
      if (!moveInItem && !moveOutItem) continue;

      const label = determineComparisonLabel(moveInItem, moveOutItem);
      rows.push({
        key: `${roomName}::${category}`,
        roomName,
        category,
        moveInItem,
        moveOutItem,
        label,
      });

      stats.totalCategoriesCompared += 1;
      if (label === 'No reported change') stats.noReportedChange += 1;
      else if (label === 'Condition improved') stats.conditionImproved += 1;
      else if (label === 'New damage reported') stats.newDamageReported += 1;
      else stats.requiresManualReview += 1;
    }
  }

  return { rows, stats, rooms };
}
