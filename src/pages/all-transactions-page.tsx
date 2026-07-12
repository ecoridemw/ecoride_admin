import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getAdminTransactions } from '../api';
import { DataCard, PageHeader, StandardHeadCell, StandardTable, StandardTableHead, TableSurface } from '../components';
import { formatMoney } from '../utils/formatters';

const intents = ['all', 'ride_fare', 'wallet_topup', 'wallet_refund', 'ride_refund', 'wallet_withdrawal', 'driver_settlement', 'driver_registration_fee'];

export default function AllTransactionsPage() {
  const [intent, setIntent] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['admin', 'finances', 'all-transactions', intent, status, page],
    queryFn: () => getAdminTransactions({ intent, status, page, pageSize: 50 }),
  });

  return <div className="space-y-3">
    <PageHeader title="All Transactions" subtitle="Every financial intent and money movement, whether or not a ride was completed." right={<Link className="btn btn-secondary" to="/finances">Finance overview</Link>} />
    <DataCard>
      <div className="flex flex-wrap gap-2">
        <select className="input max-w-xs" value={intent} onChange={(e) => { setIntent(e.target.value); setPage(1); }}>
          {intents.map(value => <option key={value} value={value}>{value === 'all' ? 'All intents' : value.split('_').join(' ')}</option>)}
        </select>
        <select className="input max-w-xs" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          {['all', 'pending', 'processing', 'completed', 'succeeded', 'failed', 'cancelled', 'unknown'].map(value => <option key={value} value={value}>{value.split('_').join(' ')}</option>)}
        </select>
      </div>
      {query.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading transactions…</p> : query.error ? <p className="p-6 text-sm text-red-600">{(query.error as Error).message}</p> :
        <TableSurface><StandardTable className="w-full min-w-[1180px] text-sm"><StandardTableHead><tr>
          <StandardHeadCell>Time</StandardHeadCell><StandardHeadCell>Intent</StandardHeadCell><StandardHeadCell>Customer</StandardHeadCell>
          <StandardHeadCell>Amount</StandardHeadCell><StandardHeadCell>Status</StandardHeadCell><StandardHeadCell>Fulfilment</StandardHeadCell>
          <StandardHeadCell>Provider / reference</StandardHeadCell><StandardHeadCell>Case</StandardHeadCell>
        </tr></StandardTableHead><tbody>
          {query.data?.items.map(item => <tr key={item.id} className="border-t border-border align-top">
            <td className="px-4 py-3 text-xs">{new Date(item.occurredAt).toLocaleString()}</td>
            <td className="px-4 py-3"><div className="font-medium capitalize">{item.intent.split('_').join(' ')}</div><div className="text-xs text-muted-foreground">{item.direction} · {item.sourceType}</div></td>
            <td className="px-4 py-3"><div>{item.userName || item.userEmail || 'Unknown'}</div><div className="text-xs text-muted-foreground">{item.maskedPhone}</div></td>
            <td className="px-4 py-3 font-semibold">{formatMoney(item.amount, item.currency)}{item.feeAmount != null ? <div className="text-xs font-normal text-muted-foreground">Fee {formatMoney(item.feeAmount, item.currency)} · net {formatMoney(item.netAmount ?? 0, item.currency)}</div> : null}</td>
            <td className="px-4 py-3 capitalize">{item.status.split('_').join(' ')}</td><td className="px-4 py-3 capitalize">{item.fulfilmentStatus.split('_').join(' ')}</td>
            <td className="px-4 py-3 text-xs"><div>{item.providerCode || '—'}</div><div className="max-w-56 truncate text-muted-foreground" title={item.reference ?? undefined}>{item.reference || '—'}</div></td>
            <td className="px-4 py-3">{item.criticalityCaseId ? <Link className="text-primary underline" to={`/criticality?case=${item.criticalityCaseId}`}>Open case</Link> : '—'}</td>
          </tr>)}
        </tbody></StandardTable></TableSurface>}
      <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{query.data?.totalCount ?? 0} records</span><div className="flex gap-2"><button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><button className="btn btn-secondary" disabled={(query.data?.items.length ?? 0) < 50} onClick={() => setPage(p => p + 1)}>Next</button></div></div>
    </DataCard>
  </div>;
}
