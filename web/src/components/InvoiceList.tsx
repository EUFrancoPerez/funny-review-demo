import { formatCents, type Invoice } from '../api';

const STATUS_LABELS: Record<Invoice['status'], string> = { open: 'Processing', paid: 'Paid', failed: 'Payment failed', void: 'Void' };

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function InvoiceList({ invoices }: { invoices: Invoice[] }) {
  if (invoices.length === 0) {
    return <p className="muted">No invoices yet. Your first delivery is billed within a few minutes of subscribing.</p>;
  }

  return (
    <table className="invoice-list">
      <thead>
        <tr>
          <th>Period</th>
          <th>Status</th>
          <th className="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => (
          <tr key={invoice.id}>
            <td>{`${formatDate(invoice.periodStart)} – ${formatDate(invoice.periodEnd)}`}</td>
            <td><span className={`badge badge--${invoice.status}`}>{STATUS_LABELS[invoice.status]}</span></td>
            <td className="num">{formatCents(invoice.totalCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
