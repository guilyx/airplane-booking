import type { Price } from '../domain/fares';
import { money } from '../domain/format';

export function PriceTable({ price, refund }: { price: Price; refund?: number | undefined }) {
  return (
    <table className="table price">
      <caption className="sr-only">Price breakdown in euros</caption>
      <tbody>
        {price.lines.map((l, i) => (
          <tr key={i}>
            <th scope="row">{l.label}</th>
            <td className="num tabular">{money(l.amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td className="num tabular">{money(price.total)}</td>
        </tr>
        {refund !== undefined && (
          <tr className="refund">
            <th scope="row">Refunded</th>
            <td className="num tabular">{money(refund)}</td>
          </tr>
        )}
      </tfoot>
    </table>
  );
}
