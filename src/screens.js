// Which optional screens a restaurant sees. A solo counter starts without staff, kitchen and branches;
// the owner turns them on by changing the business type in Settings. Hiding is UX only, the server still checks.
export function showsScreen(key, session) {
  const type = session?.settings?.business_type;
  if (!type) return true; // sessions from before settings existed keep every screen
  if (key === 'branches') return type === 'multi';
  if (key === 'kds') return type !== 'solo';
  if (key === 'staff') return type !== 'solo' || session?.entitlements?.accountType === 'team';
  return true;
}
