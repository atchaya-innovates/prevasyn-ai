import { NextResponse } from 'next/server';
import { AppError, toSafeErrorResponse } from '@/lib/errors';
import { requireAuthenticatedUser } from '@/lib/security/session';
import { findDemoUserById } from '@/lib/services/store';
import { getAuditLogsForUser } from '@/lib/services/supply-chain-service';

export async function GET() {
  try {
    const user = await requireAuthenticatedUser(findDemoUserById);
    const auditLogs = await getAuditLogsForUser(user);
    return NextResponse.json({ auditLogs });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function PATCH() {
  return toSafeErrorResponse(
    new AppError('Audit logs are immutable and cannot be modified.', 405, 'IMMUTABLE_AUDIT_LOG')
  );
}

export async function DELETE() {
  return toSafeErrorResponse(
    new AppError('Audit logs are immutable and cannot be deleted.', 405, 'IMMUTABLE_AUDIT_LOG')
  );
}
