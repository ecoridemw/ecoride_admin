export const MAX_ADMIN_PROFILE_PICTURE_BYTES =
  2 * 1024 * 1024;
export const MAX_ADMIN_PROFILE_PICTURE_LABEL = '2MB';

export function validateAdminProfileImageFile(
  file: File,
): string | null {
  const isAllowedType =
    /^image\/(png|jpeg|jpg)$/i.test(file.type) ||
    /\.(png|jpe?g)$/i.test(file.name);

  if (!isAllowedType) {
    return 'Only PNG and JPEG profile pictures are allowed.';
  }

  if (file.size > MAX_ADMIN_PROFILE_PICTURE_BYTES) {
    return `Profile pictures must be ${MAX_ADMIN_PROFILE_PICTURE_LABEL} or smaller.`;
  }

  return null;
}
