import { NextRequest, NextResponse } from 'next/server';
import { AppError, toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getSupplyChainAnalysisForUser } from '@/lib/services/supply-chain-service';

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const type = req.nextUrl.searchParams.get('type') || 'stockout';
    const facilityId = req.nextUrl.searchParams.get('facilityId') || null;
    const medicineId = req.nextUrl.searchParams.get('medicineId') || null;

    const data = await getSupplyChainAnalysisForUser(user, { facilityId, medicineId });

    let headers: string[] = [];
    let rows: Array<Array<unknown>> = [];

    if (type === 'stockout') {
      headers = [
        'Facility',
        'Medicine',
        'SKU',
        'Usable Stock',
        'Incoming',
        'Weighted Daily Demand',
        'Days of Cover',
        'Safety Stock',
        'Reorder Point',
        'Risk Level',
        'Recommended Procurement Qty',
      ];
      rows = data.predictions.map((p) => [
        p.facilityName,
        p.medicineName,
        p.medicineSku,
        p.currentUsableStock,
        p.incomingStock,
        p.weightedDailyDemand,
        p.daysOfCover,
        p.safetyStock,
        p.reorderPoint,
        p.riskLevel,
        p.recommendedProcurementQty,
      ]);
    } else if (type === 'expiry') {
      headers = [
        'Facility',
        'Medicine',
        'Batch Number',
        'Quantity On Hand',
        'Expiry Date',
        'Days Until Expiry',
        'Bucket',
        'At Risk Value ($)',
        'FEFO Rank',
        'Eligible For Redistribution',
      ];
      rows = data.expiry.batches.map((b) => [
        b.facilityName,
        b.medicineName,
        b.batchNumber,
        b.quantityOnHand,
        b.expiryDate,
        b.daysUntilExpiry,
        b.bucket,
        b.atRiskValue,
        b.fefoRank,
        b.eligibleForRedistribution,
      ]);
    } else if (type === 'redistribution') {
      headers = [
        'Medicine',
        'Source Facility',
        'Destination Facility',
        'Batch',
        'Recommended Qty',
        'Priority Score',
        'Cold-Chain Verified',
        'Estimated Savings ($)',
      ];
      rows = data.redistributions.map((r) => [
        r.medicineName,
        r.sourceFacilityName,
        r.destinationFacilityName,
        r.sourceBatchNumber,
        r.recommendedTransferQty,
        r.priorityScore,
        r.coldChainCompatible,
        r.estimatedSavingsValue,
      ]);
    } else if (type === 'procurement') {
      headers = [
        'Facility',
        'Medicine',
        'Supplier',
        'Usable Stock',
        'Days of Cover',
        'Recommended Qty',
        'Estimated Cost ($)',
        'Priority',
        'Expected Delivery',
      ];
      rows = data.procurements.map((p) => [
        p.facilityName,
        p.medicineName,
        p.supplierName,
        p.currentUsableStock,
        p.daysOfCover,
        p.recommendedOrderQty,
        p.estimatedCost,
        p.priority,
        p.expectedDeliveryDate,
      ]);
    } else if (type === 'transactions') {
      headers = [
        'Timestamp',
        'Facility ID',
        'Medicine ID',
        'Type',
        'Quantity Delta',
        'Balance After',
        'Reason',
      ];
      rows = data.transactions.map((t) => [
        t.createdAt,
        t.facilityId,
        t.medicineId,
        t.transactionType,
        t.quantityDelta,
        t.balanceAfter,
        t.reason,
      ]);
    } else {
      throw new AppError(`Unsupported report type "${type}".`, 400, 'INVALID_REPORT_TYPE');
    }

    const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="prevasyn-${type}-report.csv"`,
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
