import { PageHeader } from '../../components';
import { SpecialRewards } from '../../components/special-rewards';

export default function RewardsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Rewards"
        subtitle="Manage signup rewards, selected rider awards and raffles."
      />
      <SpecialRewards />
    </div>
  );
}
