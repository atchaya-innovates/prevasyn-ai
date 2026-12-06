import { AppError } from '@/lib/errors';
import type { UserProfile } from '@/types/domain';

export function hasFacilityAccess(user: UserProfile, facilityId: string): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  if (user.facilityId === null) return true;
  return user.facilityId === facilityId;
}

export function canModifyInventory(user: UserProfile, facilityId: string): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  if (user.role === 'inventory_manager') {
    return hasFacilityAccess(user, facilityId);
  }
  return false;
}

export function canManageCatalog(user: UserProfile): boolean {
  if (!user.isActive) return false;
  return user.role === 'administrator' || user.role === 'inventory_manager';
}

export function canCreateRedistribution(
  user: UserProfile,
  sourceFacilityId: string,
  destinationFacilityId: string
): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  if (user.role === 'inventory_manager') {
    return hasFacilityAccess(user, sourceFacilityId) || hasFacilityAccess(user, destinationFacilityId);
  }
  return false;
}

export function canApproveRedistribution(
  user: UserProfile,
  sourceFacilityId: string
): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  // Must have authority over the source facility releasing inventory
  if (user.role === 'inventory_manager') {
    return hasFacilityAccess(user, sourceFacilityId);
  }
  return false;
}

export function canCreateProcurement(user: UserProfile, facilityId: string): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  if (user.role === 'procurement_officer' || user.role === 'inventory_manager') {
    return hasFacilityAccess(user, facilityId);
  }
  return false;
}

export function canApproveProcurement(user: UserProfile, facilityId: string): boolean {
  if (!user.isActive) return false;
  if (user.role === 'administrator') return true;
  if (user.role === 'procurement_officer') {
    return hasFacilityAccess(user, facilityId);
  }
  return false;
}

export function canManageFacilities(user: UserProfile): boolean {
  return user.isActive && user.role === 'administrator';
}

export function canManageUsers(user: UserProfile): boolean {
  return user.isActive && user.role === 'administrator';
}

export function canRunAnalysis(user: UserProfile): boolean {
  return user.isActive && user.role !== 'viewer';
}

export function canViewAuditLogs(user: UserProfile): boolean {
  return (
    user.isActive &&
    (user.role === 'administrator' ||
      user.role === 'inventory_manager' ||
      user.role === 'procurement_officer')
  );
}

export function assertAuthorized(condition: boolean, message = 'Forbidden: insufficient permissions.'): void {
  if (!condition) {
    throw new AppError(message, 403, 'FORBIDDEN');
  }
}
