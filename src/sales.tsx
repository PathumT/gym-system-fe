import { Guide, NoMatches } from './components/guide';
import { useWriteMutation } from './use-write-mutation';
import { RecordUnavailable } from './components/record-unavailable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from './config';
import type { Product } from './inventory';
import { price, requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';
import { PrivateImage } from './media';
import { Textarea } from './components/ui/textarea';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { NativeSelect } from './components/ui/native-select';
import { Input } from './components/ui/input';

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
  const complete = useWriteMutation({
    successMessage: 'Sale completed successfully.',
    mutationFn: async () => {
      const body = {
        items: cart.map(({ product, quantity }) => ({ productId: product.id, quantity })),
        memberId: customer?.id ?? null, discountMinor: discount, receivedMinor: paid, paymentMethod: method,
      };
      const signature = JSON.stringify(body);
      if (transaction.current?.signature !== signature) transaction.current = { signature, key: crypto.randomUUID() };
      return (await api.post<{ data: Sale }>('/sales', body, { headers: { 'Idempotency-Key': transaction.current.key } })).data.data;
    },
    onSuccess: () => {
      setCart([]);
      for (const key of ['/products', '/sales', '/inventory/stock-movements']) void cache.invalidateQueries({ queryKey: [key] });
      navigate('/sales', { replace: true });
    },
  });
  const products = inventory.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <h1>New Sale</h1>
    <div className="pos-layout">
      <section>
        <form key={search} className="finance-filters" onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get('search')).trim());
        }}>
          <label>Product name<Input name="search" defaultValue={search} type="search" maxLength={120} /></label>
          <label>Category<NativeSelect value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">All categories</option>
            {categories.data?.pages.flatMap((page) => page.data).filter(({ isActive }) => isActive)
              .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </NativeSelect></label>
          <Button variant="outline" type="submit">Search</Button>
        </form>
        {categories.hasNextPage && <Button variant="outline" disabled={categories.isFetchingNextPage} onClick={() => void categories.fetchNextPage()}>Load more categories</Button>}
        <form className="finance-filters" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          barcode.mutate(String(new FormData(form).get('barcode')).trim(), { onSuccess: () => form.reset() });
        }}>
          <label>Barcode<Input name="barcode" maxLength={80} required /></label>
          <Button variant="outline" type="submit" disabled={barcode.isPending || complete.isPending}>Add barcode</Button>
        </form>
        {barcode.isError && <p role="alert">{barcode.error.message}</p>}
        {inventory.isError && <p role="alert">{inventoryError(inventory.error)}</p>}
        {inventory.isPending && <p role="status">Loading products…</p>}
        {inventory.isSuccess && !products.length && (search || categoryId ? <NoMatches subject="products" reset={() => { setSearch(''); setCategoryId(''); }} /> :
          <Guide title="Prepare products for checkout" link={['/inventory/stock', 'Manage stock']}
            actions={<Button asChild><Link to="/products">Open products</Link></Button>}>
            Add an active product and record its opening stock. Items available for sale will appear here.
          </Guide>)}
        {products.length > 0 && products.every((product) => !product.quantity) && <p>These products are out of stock. <Link to="/inventory/stock">Record stock</Link></p>}
        <div className="program-list">{products.map((product) => <Card as="article" key={product.id}>
          <PrivateImage route={`/products/${product.id}/image`} alt={product.name} enabled={Boolean(product.hasImage)} className="product-image" />
          <h2>{product.name}</h2><p>{product.sku} · {product.quantity} in stock</p><p>{price(product.priceMinor, currency)}</p>
          <Button variant="outline" disabled={!product.quantity || complete.isPending || cart.length >= 30}
            onClick={() => add(product)}>Add to cart</Button>
        </Card>)}</div>
        {inventory.hasNextPage && <Button variant="outline" className="pagination" disabled={inventory.isFetchingNextPage} onClick={() => void inventory.fetchNextPage()}>Load more products</Button>}
      </section>
      <Card as="section">
        <h2>Cart</h2>
        <form onSubmit={(event) => {
          event.preventDefault();
          lookup.mutate(String(new FormData(event.currentTarget).get('member')).trim());
        }}>
          <label>Optional member ID<Input name="member" placeholder="GYM-M000001" /></label>
          <Button variant="outline" type="submit" disabled={lookup.isPending || complete.isPending}>Find member</Button>
        </form>
        <p>{customer ? `${customer.name} · ${customer.reference}` : 'Walk-in customer'}</p>
        {customer && <Button variant="outline" disabled={complete.isPending} onClick={() => setCustomer(undefined)}>Use walk-in customer</Button>}
        {lookup.isError && <p role="alert">{inventoryError(lookup.error)}</p>}
        {!cart.length && <p>Choose Add to cart on a product or scan its barcode to begin.</p>}
        <form className="pagination" onSubmit={(event) => { event.preventDefault(); if (!complete.isPending) complete.mutate(); }}>
          <fieldset disabled={complete.isPending}>
            <legend>Checkout</legend>
            {cart.map(({ product, quantity }) => <div key={product.id} className="cart-item">
              <label>{product.name}<Input type="number" min={1} max={Math.min(1000, product.quantity)} required
                value={quantity || ''} onChange={(event) => setCart((lines) => lines.map((line) =>
                  line.product.id === product.id ? { ...line, quantity: Number(event.target.value) } : line))} /></label>
              <Button variant="outline" type="button" onClick={() => setCart((lines) => lines.filter((line) => line.product.id !== product.id))}>Remove</Button>
            </div>)}
            <label>Discount (minor units)<Input type="number" min={0} max={cartSubtotal} value={discount}
              onChange={(event) => setDiscount(Number(event.target.value))} /></label>
            <label>Payment method<NativeSelect value={method} onChange={(event) => { setMethod(event.target.value); setReceived(''); }}>
              {methods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect></label>
            <label>Received (minor units)<Input type="number" min={total} max={method === 'cash' ? undefined : total}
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
            <Button type="submit" disabled={!cart.length || !options.isSuccess || complete.isPending}>
              {complete.isPending ? 'Completing sale…' : 'Complete sale'}
            </Button>
          </fieldset>
        </form>
      </Card>
    </div>
  </main>;
}

export function SalesHistory() {
  const filtersForm = useRef<HTMLFormElement>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const sales = usePages<Sale>('/sales', filters);
  const rows = sales.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>Sales History</h1><Button asChild><Link to="/sales/new">New sale</Link></Button></div>
    <form ref={filtersForm} className="finance-filters" onSubmit={(event) => {
      event.preventDefault();
      setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value).map(([key, value]) => [key, String(value).trim()])));
    }}>
      <label>Invoice number<Input name="invoice" placeholder="GYM-INV-000001" /></label>
      <label>From<Input name="from" type="date" /></label><label>To<Input name="to" type="date" /></label><Button variant="outline" type="submit">Apply filters</Button>
    </form>
    {sales.isError && <p role="alert">{inventoryError(sales.error)}</p>}
    {sales.isPending && <p role="status">Loading sales…</p>}
    {sales.isSuccess && !rows.length && (Object.keys(filters).length ?
      <NoMatches subject="sales" reset={() => { setFilters({}); filtersForm.current?.reset(); }} /> :
      <Guide title="Find invoices and manage returns" link={['/products', 'Check products']}>Choose New sale to sell products. Completed sales appear here. Open an invoice to print it, return items or cancel the sale.</Guide>)}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Completed sales and reversals</TableCaption>
      <TableHeader><TableRow><TableHead>Invoice</TableHead><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Total</TableHead><TableHead>Refunds</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((sale) => <TableRow key={sale.id}><TableCell><Link to={`/sales/${sale.id}`}>{sale.invoiceNumber}</Link></TableCell>
        <TableCell>{sale.saleDate}</TableCell><TableCell>{sale.customerName}</TableCell><TableCell>{price(sale.totalMinor, sale.currency)}</TableCell>
        <TableCell>{price(sale.refundedMinor, sale.currency)}</TableCell><TableCell>{sale.status}</TableCell></TableRow>)}</TableBody>
    </Table></TableContainer>}
    {sales.hasNextPage && <Button variant="outline" className="pagination" disabled={sales.isFetchingNextPage} onClick={() => void sales.fetchNextPage()}>Load more</Button>}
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
  const adjust = useWriteMutation({
    successMessage: mode === 'cancel' ? 'Sale cancelled.' : 'Return recorded.',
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
  if (sales.isError) return <RecordUnavailable title="Sale" error={sales.error} returnTo="/sales"
    returnLabel="Back to sales" retry={() => void sales.refetch()} />;
  const sale = sales.data;
  const eligible = !['cancelled', 'returned'].includes(sale.status);
  return <main className="content">
    <div className="page-heading"><h1>{sale.invoiceNumber}</h1><Button asChild variant="outline"><Link to="/sales">Sales history</Link></Button></div>
    <Card as="section" className="staff-form">
      <h2>{sale.customerName}</h2><p>{sale.saleDate} · {sale.status}</p>
      <ul>{sale.items.map((item) => <li key={item.productId}>{item.quantity} × {item.name} · {price(item.totalMinor, sale.currency)}</li>)}</ul>
      <p>Total {price(sale.totalMinor, sale.currency)} · Change {price(sale.changeMinor, sale.currency)} · Refunded {price(sale.refundedMinor, sale.currency)}</p>
      <label>Invoice layout<NativeSelect value={layout} onChange={(event) => setLayout(event.target.value)}>
        <option value="a4">A4</option><option value="thermal">80 mm thermal</option>
      </NativeSelect></label>
      <div className="actions pagination"><Button variant="outline" disabled={invoice.isPending} onClick={() => invoice.mutate(false)}>Download PDF</Button>
        <Button variant="outline" disabled={invoice.isPending} onClick={() => invoice.mutate(true)}>Open for printing</Button></div>
      {invoice.isError && <p role="alert">{invoice.error.message}</p>}
    </Card>
    {eligible && <Card as="section" className="staff-form">
      <h2>Returns and cancellation</h2>
      {!mode && <div className="actions"><Button variant="outline" onClick={() => setMode('return')}>Return products</Button>
        {admin && <Button variant="outline" onClick={() => setMode('cancel')}>Cancel sale</Button>}</div>}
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
            <label>Return quantity<Input name={`quantity-${item.productId}`} type="number" min={0} max={available} defaultValue={0} /></label>
            <label className="check"><Input type="checkbox" name={`restock-${item.productId}`} defaultChecked /> Restock eligible items</label>
          </fieldset>;
        })}
        {mode === 'cancel' && <p>Cancellation reverses any remaining balance and restocks eligible batches.</p>}
        <label>Reason *<Textarea name="reason" required minLength={3} maxLength={300} /></label>
        {adjust.isError && <p role="alert">{inventoryError(adjust.error)}</p>}
        <div className="actions">
          <Button type="submit" disabled={adjust.isPending}>{mode === 'cancel' ? 'Confirm cancellation' : 'Confirm return'}</Button>
          <Button variant="outline" type="button" disabled={adjust.isPending} onClick={() => { adjust.reset(); setMode(undefined); }}>Back</Button>
        </div>
      </form>}
    </Card>}
  </main>;
}
