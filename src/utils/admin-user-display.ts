import type { AdminUserSummary } from '../types';

export function getAdminRoleLabel(
  role: AdminUserSummary['adminRole'],
) {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'fleet_manager':
      return 'Fleet Manager';
    case 'corporate_admin':
      return 'Corporate Admin';
    default:
      return 'Admin';
  }
}

export function getScopeLabel(user: AdminUserSummary) {
  if (user.adminRole === 'fleet_manager') {
    return user.fleetName
      ? `Fleet: ${user.fleetName}`
      : 'Fleet not assigned';
  }

  if (user.adminRole === 'corporate_admin') {
    return user.companyName
      ? `Company: ${user.companyName}`
      : 'Company not assigned';
  }

  return 'Platform-wide access';
}

export function getApprovalPrivilegeLabels(
  user: AdminUserSummary,
) {
  const privileges = user.approvalPrivileges;
  const labels = [
    privileges?.canApproveDriverRequests
      ? 'Driver approvals'
      : null,
    privileges?.canApproveVehicleRequests
      ? 'Vehicle requests'
      : null,
    privileges?.canApproveDocumentRequests
      ? 'Document requests'
      : null,
  ].filter(Boolean);

  return labels.length > 0
    ? labels
    : ['No delegated approvals'];
}
