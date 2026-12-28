import AdminApp, { AdminLogin, AdminSetup } from './AdminApp';
import { currentAdmin } from '../lib/admin-auth';
import { getSite, storeMode } from '../lib/site-store';

export const metadata = { title: 'Admin | Remevia', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  if (storeMode === 'none') return <AdminSetup />;
  const user = await currentAdmin();
  if (!user) return <AdminLogin />;
  return <AdminApp user={user} site={await getSite()} local={storeMode === 'local'} />;
}
