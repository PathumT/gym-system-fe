import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from './config';
import type { Product } from './inventory';
import { price, requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';
import { PrivateImage } from './media';

type Customer = { id: string; name: string; reference: string };
type CartLine = { product: Product; quantity: number };
type SaleItem = { productId: string; name: string; quantity: number; totalMinor: number };
type Sale = {
  id: string; invoiceNumber: string; customerName: string; saleDate: string; totalMinor: number; subtotalMinor: number;
  taxMinor: number; discountMinor: number; receivedMinor: number; changeMinor: number; refundedMinor: number; currency: string;
  status: string; items: SaleItem[]; returnedQuantities: Record<string, number>;
};
const methods = [
  ['cash', 'Cash'], ['bankTransfer', 'Bank transfer'], ['card', 'Card'], ['online', 'Online payment'], ['other', 'Other'],
];

export function PointOfSale() {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<Customer>();
  const [discount, setDiscount] = useState(0);
  const [received, setReceived] = useState('');
  const [method, setMethod] = useState('cash');
  const cache = useQueryClient();
  const navigate = useNavigate();
  const transaction = useRef<{ signature: string; key: string } | undefined>(undefined);
  const inventory = usePages<Product>('/products', { search, sellable: true, ...(categoryId ? { categoryId } : {}) });
  const categories = usePages<{ id: string; name: string; isActive: boolean }>('/product-categories');
  const options = useQuery({
    queryKey: ['sales-config'],
    queryFn: async () => (await api.get<{ data: { currency: string; taxBasisPoints: number } }>('/sales/config')).data.data,
  });
  const currency = options.data?.currency;
  const cartSubtotal = cart.reduce((sum, line) => sum + line.product.priceMinor * line.quantity, 0);
  const taxable = Math.max(0, cartSubtotal - discount);
  const tax = Math.round(taxable * (options.data?.taxBasisPoints ?? 0) / 10000);
  const total = taxable + tax;
  const paid = received === '' ? total : Number(received);
  const add = (product: Product) => setCart((lines) => {
    const existing = lines.find((line) => line.product.id === product.id);
    return existing ? lines.map((line) => line.product.id === product.id
      ? { product, quantity: Math.min(line.quantity + 1, product.quantity, 1000) } : line)
      : [...lines, { product, quantity: 1 }];
  });
  const barcode = useMutation({
    mutationFn: async (code: string) => {
      const result = (await api.get<{ data: Product[] }>('/products', { params: { barcode: code, sellable: true } })).data.data;
      if (result.length !== 1 || !result[0].quantity) throw new Error('No unique in-stock product matches that barcode.');
      return result[0];
    },
    onSuccess: add,
  });
  const lookup = useMutation({
    mutationFn: async (reference: string) => (await api.get<{ data: Customer }>('/sales/customers', { params: { reference } })).data.data,
    onSuccess: setCustomer,
  });
  const complete = useMutation({
    mutationFn: async () => {
      const body = {
        items: cart.map(({ product, quantity }) => ({ productId: product.id, quantity })),
        memberId: customer?.id ?? null, discountMinor: discount, receivedMinor: paid, paymentMethod: method,
      };
      const signature = JSON.stringify(body);
      if (transaction.current?.signature !== signature) transaction.current = { signature, key: crypto.randomUUID() };
      return (await api.post<{ data: Sale }>('/sales', body, { headers: { 'Idempotency-Key': transaction.current.key } })).data.data;
    },
    onSuccess: (sale) => {
      setCart([]);
      for (const key of ['/products', '/sales', '/inventory/stock-movements']) void cache.invalidateQueries({ queryKey: [key] });
      navigate(`/sales/${sale.id}`);
    },
  });
  const products = inventory.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <h1>New Sale</h1>
    <div className="pos-layout">
      <section>
        <form className="finance-filters" onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get('search')).trim());
        }}>
          <label>Product name<input name="search" type="search" maxLength={120} /></label>
          <label>Category<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">All categories</option>
            {categories.data?.pages.flatMap((page) => page.data).filter(({ isActive }) => isActive)
              .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button>Search</button>
        </form>
        {categories.hasNextPage && <button disabled={categories.isFetchingNextPage} onClick={() => void categories.fetchNextPage()}>Load more categories</button>}
        <form className="finance-filters" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          barcode.mutate(String(new FormData(form).get('barcode')).trim(), { onSuccess: () => form.reset() });
        }}>
          <label>Barcode<input name="barcode" maxLength={80} required /></label>
          <button disabled={barcode.isPending || complete.isPending}>Add barcode</button>
        </form>
        {barcode.isError && <p role="alert">{barcode.error.message}</p>}
        {inventory.isError && <p role="alert">{inventoryError(inventory.error)}</p>}
        {inventory.isPending && <p role="status">Loading products…</p>}
        {inventory.isSuccess && !products.length && <p>No products match this search.</p>}
        <div className="program-list">{products.map((product) => <article key={product.id} className="panel">
          <PrivateImage route={`/products/${product.id}/image`} alt={product.name} enabled={Boolean(product.hasImage)} className="product-image" />
          <h2>{product.name}</h2><p>{product.sku} · {product.quantity} in stock</p><p>{price(product.priceMinor, currency)}</p>
          <button disabled={!product.quantity || complete.isPending || cart.length >= 30}
            onClick={() => add(product)}>Add to cart</button>
        </article>)}</div>
        {inventory.hasNextPage && <button className="pagination" disabled={inventory.isFetchingNextPage} onClick={() => void inventory.fetchNextPage()}>Load more products</button>}
      </section>
      <section className="panel">
        <h2>Cart</h2>
        <form onSubmit={(event) => {
          event.preventDefault();
          lookup.mutate(String(new FormData(event.currentTarget).get('member')).trim());
        }}>
          <label>Optional member ID<input name="member" placeholder="GYM-M000001" /></label>
          <button disabled={lookup.isPending || complete.isPending}>Find member</button>
        </form>
        <p>{customer ? `${customer.name} · ${customer.reference}` : 'Walk-in customer'}</p>
        {customer && <button disabled={complete.isPending} onClick={() => setCustomer(undefined)}>Use walk-in customer</button>}
        {lookup.isError && <p role="alert">{inventoryError(lookup.error)}</p>}
        {!cart.length && <p>Your cart is empty.</p>}
        <form className="pagination" onSubmit={(event) => { event.preventDefault(); if (!complete.isPending) complete.mutate(); }}>
          <fieldset disabled={complete.isPending}>
            <legend>Checkout</legend>
            {cart.map(({ product, quantity }) => <div key={product.id} className="cart-item">
              <label>{product.name}<input type="number" min={1} max={Math.min(1000, product.quantity)} required
                value={quantity || ''} onChange={(event) => setCart((lines) => lines.map((line) =>
                  line.product.id === product.id ? { ...line, quantity: Number(event.target.value) } : line))} /></label>
              <button type="button" onClick={() => setCart((lines) => lines.filter((line) => line.product.id !== product.id))}>Remove</button>
            </div>)}
            <label>Discount (minor units)<input type="number" min={0} max={cartSubtotal} value={discount}
              onChange={(event) => setDiscount(Number(event.target.value))} /></label>
            <label>Payment method<select value={method} onChange={(event) => { setMethod(event.target.value); setReceived(''); }}>
              {methods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Received (minor units)<input type="number" min={total} max={method === 'cash' ? undefined : total}
              value={received} placeholder={String(total)} onChange={(event) => setReceived(event.target.value)} /></label>
            <dl className="member-details">
              <div><dt>Subtotal</dt><dd>{price(cartSubtotal, currency)}</dd></div>
              <div><dt>Discount</dt><dd>{price(discount, currency)}</dd></div>
              <div><dt>Tax</dt><dd>{price(tax, currency)}</dd></div>
              <div><dt>Total</dt><dd>{price(total, currency)}</dd></div>
              <div><dt>Change</dt><dd>{price(Math.max(0, paid - total), currency)}</dd></div>
            </dl>
            {complete.isError && <p role="alert">{inventoryError(complete.error)}</p>}
            {options.isError && <p role="alert">{inventoryError(options.error)}</p>}
            <button className="primary" disabled={!cart.length || !options.isSuccess || complete.isPending}>
              {complete.isPending ? 'Completing sale…' : 'Complete sale'}
            </button>
          </fieldset>
        </form>
      </section>
    </div>
  </main>;
}

export function SalesHistory() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const sales = usePages<Sale>('/sales', filters);
  const rows = sales.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Sales History</h1><Link className="button primary" to="/sales/new">New sale</Link></div>
    <form className="finance-filters" onSubmit={(event) => {
      event.preventDefault();
      setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value).map(([key, value]) => [key, String(value).trim()])));
    }}>
      <label>Invoice number<input name="invoice" placeholder="GYM-INV-000001" /></label>
      <label>From<input name="from" type="date" /></label><label>To<input name="to" type="date" /></label><button>Apply filters</button>
    </form>
    {sales.isError && <p role="alert">{inventoryError(sales.error)}</p>}
    {sales.isPending && <p role="status">Loading sales…</p>}
    {sales.isSuccess && !rows.length && <p>No sales match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Completed sales and reversals</caption>
      <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Total</th><th>Refunds</th><th>Status</th></tr></thead>
      <tbody>{rows.map((sale) => <tr key={sale.id}><td><Link to={`/sales/${sale.id}`}>{sale.invoiceNumber}</Link></td>
        <td>{sale.saleDate}</td><td>{sale.customerName}</td><td>{price(sale.totalMinor, sale.currency)}</td>
        <td>{price(sale.refundedMinor, sale.currency)}</td><td>{sale.status}</td></tr>)}</tbody>
    </table></div>}
    {sales.hasNextPage && <button className="pagination" disabled={sales.isFetchingNextPage} onClick={() => void sales.fetchNextPage()}>Load more</button>}
  </main>;
}

export function SaleDetail({ admin }: { admin: boolean }) {
  const { id } = useParams();
  const cache = useQueryClient();
  const [mode, setMode] = useState<'return' | 'cancel'>();
  const [selectedLayout, setLayout] = useState('');
  const { receiptLayout } = useBusinessDefaults();
  const layout = selectedLayout || receiptLayout;
  const transaction = useRef<{ signature: string; key: string } | undefined>(undefined);
  const sales = useQuery({ queryKey: ['sale', id], queryFn: async () => (await api.get<{ data: Sale }>(`/sales/${id}`)).data.data });
  const adjust = useMutation({
    mutationFn: (body: Record<string, unknown>) => {
      const signature = JSON.stringify([mode, body]);
      if (transaction.current?.signature !== signature) transaction.current = { signature, key: crypto.randomUUID() };
      return api.post(`/sales/${id}/${mode}`, body, { headers: { 'Idempotency-Key': transaction.current.key } });
    },
    onSuccess: () => {
      setMode(undefined);
      for (const key of ['/sales', '/products', '/inventory/stock-movements', 'sale']) void cache.invalidateQueries({ queryKey: [key] });
    },
  });
  const invoice = useMutation({
    mutationFn: async (open: boolean) => {
      const windowRef = open ? window.open('', '_blank') : null;
      if (open && !windowRef) throw new Error('Allow popups to print the invoice.');
      if (windowRef) windowRef.opener = null;
      try {
        const { data } = await api.get<Blob>(`/sales/${id}/invoice`, { params: { layout }, responseType: 'blob' });
        const url = URL.createObjectURL(data);
        if (windowRef) windowRef.location.href = url;
        else {
          const link = document.createElement('a');
          link.href = url;
          link.download = `${sales.data?.invoiceNumber ?? 'invoice'}.pdf`;
          link.click();
        }
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (error) {
        windowRef?.close();
        throw error;
      }
    },
  });
  if (sales.isPending) return <main className="content"><p role="status">Loading sale…</p></main>;
  if (sales.isError) return <main className="content"><p role="alert">{inventoryError(sales.error)}</p></main>;
  const sale = sales.data;
  const eligible = !['cancelled', 'returned'].includes(sale.status);
  return <main className="content">
    <div className="page-heading"><h1>{sale.invoiceNumber}</h1><Link className="button" to="/sales">Sales history</Link></div>
    <section className="panel staff-form">
      <h2>{sale.customerName}</h2><p>{sale.saleDate} · {sale.status}</p>
      <ul>{sale.items.map((item) => <li key={item.productId}>{item.quantity} × {item.name} · {price(item.totalMinor, sale.currency)}</li>)}</ul>
      <p>Total {price(sale.totalMinor, sale.currency)} · Change {price(sale.changeMinor, sale.currency)} · Refunded {price(sale.refundedMinor, sale.currency)}</p>
      <label>Invoice layout<select value={layout} onChange={(event) => setLayout(event.target.value)}>
        <option value="a4">A4</option><option value="thermal">80 mm thermal</option>
      </select></label>
      <div className="actions pagination"><button disabled={invoice.isPending} onClick={() => invoice.mutate(false)}>Download PDF</button>
        <button disabled={invoice.isPending} onClick={() => invoice.mutate(true)}>Open for printing</button></div>
      {invoice.isError && <p role="alert">{invoice.error.message}</p>}
    </section>
    {eligible && <section className="panel staff-form">
      <h2>Returns and cancellation</h2>
      {!mode && <div className="actions"><button onClick={() => setMode('return')}>Return products</button>
        {admin && <button onClick={() => setMode('cancel')}>Cancel sale</button>}</div>}
      {mode && <form key={mode} onSubmit={(event) => {
        event.preventDefault();
        if (adjust.isPending) return;
        const values = new FormData(event.currentTarget);
        const reason = String(values.get('reason')).trim();
        const items = sale.items.map(({ productId }) => ({
          productId, quantity: Number(values.get(`quantity-${productId}`)), restock: values.has(`restock-${productId}`),
        })).filter(({ quantity }) => quantity > 0);
        adjust.mutate({ reason, ...(mode === 'return' ? { items } : {}) });
      }}>
        {mode === 'return' && sale.items.map((item) => {
          const available = item.quantity - (sale.returnedQuantities[item.productId] ?? 0);
          return available > 0 && <fieldset key={item.productId}><legend>{item.name}</legend>
            <label>Return quantity<input name={`quantity-${item.productId}`} type="number" min={0} max={available} defaultValue={0} /></label>
            <label className="check"><input type="checkbox" name={`restock-${item.productId}`} defaultChecked /> Restock eligible items</label>
          </fieldset>;
        })}
        {mode === 'cancel' && <p>Cancellation reverses any remaining balance and restocks eligible batches.</p>}
        <label>Reason *<textarea name="reason" required minLength={3} maxLength={300} /></label>
        {adjust.isError && <p role="alert">{inventoryError(adjust.error)}</p>}
        <div className="actions">
          <button className="primary" disabled={adjust.isPending}>{mode === 'cancel' ? 'Confirm cancellation' : 'Confirm return'}</button>
          <button type="button" disabled={adjust.isPending} onClick={() => { adjust.reset(); setMode(undefined); }}>Back</button>
        </div>
      </form>}
    </section>}
  </main>;
}
