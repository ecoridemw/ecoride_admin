import { useState } from 'react';
import { PageHeader } from '../../components';
import { SpecialRewards } from '../../components/special-rewards';
import { useAuth } from '../../context/auth-context';
import { hasAdminTier } from '../../utils/admin-access';
import { EcorideAddIcon } from '@/icons-barrel';

export default function RewardsPage() {
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rewards"
        subtitle="Manage signup rewards, selected rider awards and raffles."
        right={
          hasAdminTier(user, 'super_admin') ? (
            <button
              type="button"
              className="btn-green flex items-center gap-2"
              onClick={() => setCreating(true)}
            >
              <EcorideAddIcon sx={{ fontSize: 16 }} />
              Create Special Reward
            </button>
          ) : undefined
        }
      />
      <SpecialRewards
        creating={creating}
        onCreatingChange={setCreating}
      />
    </div>
  );
}
