// Which optional screens a restaurant sees. A solo counter starts without staff, kitchen and branches;
// the owner turns them on by changing the business type in Settings. Hiding is UX only, the server still checks.
export function showsScreen(key, session) {
  if (key === 'reports') return ['OWNER', 'ADMIN', 'MANAGER'].includes(session?.role);
  const type = session?.settings?.business_type;
  if (!type) return true; // sessions from before settings existed keep every screen
  if (key === 'branches') return type === 'multi';
  if (key === 'kds') return type !== 'solo';
  if (key === 'staff') return type !== 'solo' || session?.entitlements?.accountType === 'team';
  return true;
}

// Owners and admins on a plan with several locations pick which one they work in; the server checks it again.
export function managesLocations(session) {
  return ['OWNER', 'ADMIN'].includes(session?.role) && (session?.entitlements?.limits?.branches ?? 1) > 1;
}

export const branchKey = branch => branch.branch_id || branch.id || branch.$id;

// One display name per plan, as merchantgo.store names them; the codes stay internal.
export const PLAN_NAMES = { FREE: 'Free Solo Starter', PRO: 'MerchantGo Pro', ENTERPRISE: 'MerchantGo Overlord' };
export const planName = code => PLAN_NAMES[code] || code || '';

// Names the server stores in English until someone renames them (the express table, the first location),
// shown in the app's language. Stored values stay as they are, so older registers and reports still match.
export const shownName = (name, t) => ({ 'Express Counter': t.kds.counter, Main: t.branches.main }[name] || name);
