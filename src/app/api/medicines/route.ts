import { NextRequest, NextResponse } from 'next/server';
import { toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById, getDemoStore } from '@/lib/services/store';
import { createMedicineRecord } from '@/lib/services/supply-chain-service';

export async function GET(req: NextRequest) {
  try {
    await requireAuthenticatedUser(findDemoUserById);
    const store = getDemoStore();
    const search = req.nextUrl.searchParams.get('search')?.trim().toLowerCase() || '';
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';

    const items = store.medicines.filter((m) => {
      if (!includeArchived && m.isArchived) return false;
      if (!search) return true;
      return (
        m.name.toLowerCase().includes(search) ||
        m.genericName.toLowerCase().includes(search) ||
        m.sku.toLowerCase().includes(search) ||
        m.category.toLowerCase().includes(search)
      );
    });

    return NextResponse.json({ medicines: items, suppliers: store.suppliers });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const body = await req.json();
    const medicine = await createMedicineRecord(user, body);
    return NextResponse.json({ medicine }, { status: 201 });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
