import { describe, expect, it, vi } from 'vitest';
import api from './api';
import {
  canDeleteCreationDraft,
  canSaveCreationDraft,
  creationDraftDeleteError,
  deleteCreationDraft,
} from './creation-drafts-api';
import type { User } from './types';

describe('deleteCreationDraft', () => {
  it('calls api.delete with the correct path', async () => {
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({ data: {} });

    await deleteCreationDraft('promotion', 'promo-123');

    expect(deleteSpy).toHaveBeenCalledWith('/admin/creation-drafts/promotion/promo-123');
    deleteSpy.mockRestore();
  });

  it('encodes the draft id in the URL', async () => {
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({ data: {} });

    await deleteCreationDraft('analytics', 'report/with spaces&special');

    expect(deleteSpy).toHaveBeenCalledWith(
      '/admin/creation-drafts/analytics/report%2Fwith%20spaces%26special',
    );
    deleteSpy.mockRestore();
  });

  it('treats a 404 response as already deleted without throwing', async () => {
    const deleteSpy = vi.spyOn(api, 'delete').mockRejectedValueOnce({
      response: { status: 404, data: { error: 'Draft not found.' } },
    });

    await expect(deleteCreationDraft('driver', 'missing-id')).resolves.toBeUndefined();
    deleteSpy.mockRestore();
  });

  it('rethrows when the response status is not 404', async () => {
    const forbiddenError = {
      response: { status: 403, data: { error: 'Forbidden' } },
    };
    const deleteSpy = vi.spyOn(api, 'delete').mockRejectedValueOnce(forbiddenError);

    await expect(deleteCreationDraft('reward', 'draft-1')).rejects.toEqual(forbiddenError);
    deleteSpy.mockRestore();
  });

  it('rethrows 409 conflict errors when an export is running', async () => {
    const conflictError = {
      response: {
        status: 409,
        data: { error: 'An export of this report is currently running.' },
      },
    };
    const deleteSpy = vi.spyOn(api, 'delete').mockRejectedValueOnce(conflictError);

    await expect(deleteCreationDraft('analytics', 'draft-2')).rejects.toEqual(conflictError);
    deleteSpy.mockRestore();
  });
});

describe('canSaveCreationDraft and canDeleteCreationDraft permission helpers', () => {
  const superAdminUser: Partial<User> = {
    role: 'admin',
    accountContext: 'admin',
    adminRole: 'super_admin',
    adminRoles: ['super_admin'],
  };

  const adminUser: Partial<User> = {
    role: 'admin',
    accountContext: 'admin',
    adminRole: 'admin',
    adminRoles: ['admin'],
  };

  const fleetManagerUser: Partial<User> = {
    role: 'admin',
    accountContext: 'admin',
    adminRole: 'fleet_manager',
    adminRoles: ['fleet_manager'],
  };

  const corporateAdminUser: Partial<User> = {
    role: 'admin',
    accountContext: 'admin',
    adminRole: 'corporate_admin',
    adminRoles: ['corporate_admin'],
  };

  it('returns false when no user is provided', () => {
    expect(canSaveCreationDraft('promotion', null)).toBe(false);
    expect(canSaveCreationDraft('reward', undefined)).toBe(false);
    expect(canDeleteCreationDraft('analytics', null)).toBe(false);
    expect(canDeleteCreationDraft('driver', undefined)).toBe(false);
  });

  describe('reward drafts (requires execute rights = super_admin)', () => {
    it('allows super_admin', () => {
      expect(canSaveCreationDraft('reward', superAdminUser)).toBe(true);
      expect(canDeleteCreationDraft('reward', superAdminUser)).toBe(true);
    });

    it('denies standard admin', () => {
      expect(canSaveCreationDraft('reward', adminUser)).toBe(false);
      expect(canDeleteCreationDraft('reward', adminUser)).toBe(false);
    });

    it('denies fleet_manager and corporate_admin', () => {
      expect(canSaveCreationDraft('reward', fleetManagerUser)).toBe(false);
      expect(canSaveCreationDraft('reward', corporateAdminUser)).toBe(false);
    });
  });

  describe('promotion drafts (allows admin and super_admin)', () => {
    it('allows super_admin and admin', () => {
      expect(canSaveCreationDraft('promotion', superAdminUser)).toBe(true);
      expect(canSaveCreationDraft('promotion', adminUser)).toBe(true);
      expect(canDeleteCreationDraft('promotion', adminUser)).toBe(true);
    });

    it('denies fleet_manager and corporate_admin', () => {
      expect(canSaveCreationDraft('promotion', fleetManagerUser)).toBe(false);
      expect(canSaveCreationDraft('promotion', corporateAdminUser)).toBe(false);
    });
  });

  describe('analytics drafts (allows admin and super_admin)', () => {
    it('allows super_admin and admin', () => {
      expect(canSaveCreationDraft('analytics', superAdminUser)).toBe(true);
      expect(canSaveCreationDraft('analytics', adminUser)).toBe(true);
      expect(canDeleteCreationDraft('analytics', adminUser)).toBe(true);
    });

    it('denies fleet_manager and corporate_admin', () => {
      expect(canSaveCreationDraft('analytics', fleetManagerUser)).toBe(false);
      expect(canSaveCreationDraft('analytics', corporateAdminUser)).toBe(false);
    });
  });

  describe('driver drafts (allows admin and super_admin)', () => {
    it('allows super_admin and admin', () => {
      expect(canSaveCreationDraft('driver', superAdminUser)).toBe(true);
      expect(canSaveCreationDraft('driver', adminUser)).toBe(true);
      expect(canDeleteCreationDraft('driver', adminUser)).toBe(true);
    });

    it('denies fleet_manager and corporate_admin', () => {
      expect(canSaveCreationDraft('driver', fleetManagerUser)).toBe(false);
      expect(canSaveCreationDraft('driver', corporateAdminUser)).toBe(false);
    });
  });

  it('canDeleteCreationDraft is identical to canSaveCreationDraft', () => {
    expect(canDeleteCreationDraft).toBe(canSaveCreationDraft);
  });
});

describe('creationDraftDeleteError', () => {
  it('returns backend error string on 409 conflict', () => {
    const error = {
      response: {
        status: 409,
        data: { error: 'An export of this report is currently queued or running.' },
      },
    };
    expect(creationDraftDeleteError(error)).toBe(
      'An export of this report is currently queued or running.',
    );
  });

  it('returns backend error string on 400 or 403', () => {
    const badRequest = {
      response: { status: 400, data: { error: 'Invalid draft parameters.' } },
    };
    const forbidden = {
      response: { status: 403, data: { error: 'Admin permission required.' } },
    };
    expect(creationDraftDeleteError(badRequest)).toBe('Invalid draft parameters.');
    expect(creationDraftDeleteError(forbidden)).toBe('Admin permission required.');
  });

  it('returns fallback message on 500 or unknown errors without exposing raw message', () => {
    const serverError = {
      response: { status: 500, data: { message: 'Internal SQL syntax error at line 42' } },
    };
    const networkError = new Error('Network timeout connecting to database socket');

    expect(creationDraftDeleteError(serverError)).toBe(
      'The draft could not be deleted. Please try again.',
    );
    expect(creationDraftDeleteError(networkError)).toBe(
      'The draft could not be deleted. Please try again.',
    );
  });
});
