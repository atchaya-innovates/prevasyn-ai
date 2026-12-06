import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { hasFacilityAccess } from '@/lib/security/rbac';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById, getDemoStore } from '@/lib/services/store';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const store = getDemoStore();
    const facilityId = req.nextUrl.searchParams.get('facilityId');
    const medicineId = req.nextUrl.searchParams.get('medicineId');

    const logs = store.consumptionLogs.filter(
      (l) =>
        hasFacilityAccess(user, l.facilityId) &&
        (!facilityId || l.facilityId === facilityId) &&
        (!medicineId || l.medicineId === medicineId)
    );

    // Aggregate daily totals across filtered logs for trend visualization
    const byDate = new Map<string, number>();
    for (const l of logs) {
      byDate.set(l.logDate, (byDate.get(l.logDate) ?? 0) + l.quantityConsumed);
    }

    const series = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([date, consumed]) => ({ date, consumed }));

    return NextResponse.json({ series });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
