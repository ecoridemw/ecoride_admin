import { phoneCountries, phoneDigits } from './phone-countries';

export function emailLink(value?: string | null) {
  const email = value?.trim();
  if (!email || email.length > 254) return null;
  const [local, domain, ...extra] = email.split('@');
  if (!local || !domain || extra.length || local.length > 64) return null;
  if (!/^[\w+-]+(?:\.[\w+-]+)*$/.test(local) || /^x{3,}$/i.test(local))
    return null;
  const labels = domain.split('.');
  if (labels.length < 2 || !/^[a-z]{2,}$/i.test(labels[labels.length - 1]))
    return null;
  if (
    !labels.every((label) =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label),
    )
  )
    return null;
  return `mailto:${email}`;
}

export function contactPhone(value?: string | null) {
  const phone = value?.trim();
  // Reject masks and extensions before extracting digits.
  if (
    !phone ||
    phone.length > 35 ||
    !/^\+?\d+(?:[ .-](?:\(\d+\) )?\d+)*$/.test(phone)
  )
    return null;
  let digits = phoneDigits(phone);
  if (phone.startsWith('00')) digits = digits.slice(2);
  else if (!phone.startsWith('+') && /^0?[89]\d{8}$/.test(digits)) {
    digits = '265' + digits.slice(-9);
  } else if (!phone.startsWith('+') && !digits.startsWith('265')) return null;
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  if (digits.startsWith('265') && !/^265[1-9]\d{8}$/.test(digits)) return null;
  if (
    !phoneCountries.some(({ dialCode }) => ('+' + digits).startsWith(dialCode))
  )
    return null;
  return digits;
}
