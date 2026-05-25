import { Dashboard } from '@/components/Dashboard/Dashboard';
import { listRuns } from '@/lib/agents/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function Home() {
  const initialRuns = listRuns(20);
  return <Dashboard initialRuns={initialRuns} />;
}
