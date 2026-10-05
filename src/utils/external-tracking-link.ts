export async function openExternalTrackingLink(
  requestLink: () => Promise<{ trackingUrl: string }>,
): Promise<void> {
  const tab = window.open('about:blank', '_blank');
  if (!tab)
    throw new Error(
      'Allow pop-ups for this site, then try live tracking again.',
    );
  tab.opener = null;
  try {
    const { trackingUrl } = await requestLink();
    const url = new URL(trackingUrl);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    )
      throw new Error('Invalid tracking URL');
    if (!tab.closed) tab.location.replace(url.href);
  } catch {
    tab.close();
    throw new Error(
      'Could not open live tracking. Check that the ride is still active and try again.',
    );
  }
}
