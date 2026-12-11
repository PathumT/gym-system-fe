import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api } from './config';
import { price, requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';
import { ImageUploader, PrivateImage } from './media';

export type Product = {
  id: string; name: string; sku: string; reference: string; priceMinor: number; unitCostMinor: number;
  quantity: number; unit: string; isActive: boolean; isLowStock: boolean; categoryId: string;
  description?: string; barcode?: string; brand: string; minimumStock: number; trackExpiry: boolean; supplierId?: string;
  hasImage?: boolean;
};

type CatalogKind = 'products' | 'product-categories' | 'suppliers';
type Item = { id: string; name: string; isActive: boolean; [key: string]: string | number | boolean | undefined };
type Field = { key: string; label: string; type?: 'number' | 'checkbox' | 'email' | 'category' | 'supplier' | 'textarea'; required?: boolean; max?: number };
const labels = { products: 'Products', 'product-categories': 'Product Categories', suppliers: 'Suppliers' };
const catalogFields: Record<CatalogKind, Field[]> = {
  products: [
    { key: 'name', label: 'Product name', required: true, max: 120 },
    { key: 'sku', label: 'SKU', required: true, max: 64 },
    { key: 'barcode', label: 'Barcode', max: 80 },
    { key: 'categoryId', label: 'Category', type: 'category', required: true },
    { key: 'brand', label: 'Brand', required: true, max: 100 },
    { key: 'supplierId', label: 'Supplier', type: 'supplier' },
    { key: 'unitCostMinor', label: 'Purchase cost (minor units)', required: true, type: 'number' },
    { key: 'priceMinor', label: 'Selling price (minor units)', required: true, type: 'number' },
    { key: 'unit', label: 'Unit of measurement', required: true, max: 30 },
    { key: 'minimumStock', label: 'Minimum stock', required: true, type: 'number' },
    { key: 'trackExpiry', label: 'Track expiration dates', type: 'checkbox' },
    { key: 'description', label: 'Description', type: 'textarea', max: 1500 },
  ],
  'product-categories': [
    { key: 'name', label: 'Category name', required: true, max: 100 },
    { key: 'description', label: 'Description', type: 'textarea', max: 500 },
  ],
  suppliers: [
    { key: 'name', label: 'Company name', required: true, max: 150 },
    { key: 'contactName', label: 'Contact name', required: true, max: 100 },
    { key: 'phone', label: 'Phone', required: true, max: 24 },
    { key: 'email', label: 'Email', type: 'email', max: 254 },
    { key: 'address', label: 'Address', required: true, max: 300 },
    { key: 'notes', label: 'Notes', type: 'textarea', max: 1000 },
  ],
};

function CatalogReference({ field, selected }: { field: Field; selected?: string }) {
  const route = field.type === 'category' ? '/product-categories' : '/suppliers';
  const data = usePages<Item>(route);
  const options = data.data?.pages.flatMap((page) => page.data).filter(({ id, isActive }) => isActive || id === selected) ?? [];
  return <div>
    <label>{field.label}{field.required ? ' *' : ''}<select key={String(data.isSuccess)} name={field.key} defaultValue={selected ?? ''} required={field.required}>
      <option value="">Select {field.label.toLowerCase()}</option>
      {selected && !options.some(({ id }) => id === selected) && <option value={selected}>Previously selected {field.label.toLowerCase()}</option>}
      {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.hasNextPage && <button type="button" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more {field.label.toLowerCase()} options</button>}
  </div>;
}

function CatalogEditor({ kind, item, close }: { kind: CatalogKind; item?: Item; close: () => void }) {
  const cache = useQueryClient();
  const defaults = useBusinessDefaults();
  const fields = catalogFields[kind];
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => item ? api.patch(`/${kind}/${item.id}`, body) : api.post(`/${kind}`, body),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: [`/${kind}`] }); close(); },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {};
    for (const field of fields) {
      const value = String(data.get(field.key) ?? '').trim();
      if (field.type === 'checkbox') body[field.key] = data.has(field.key);
      else if (field.type === 'number') body[field.key] = Number(value);
      else if (value || field.required) body[field.key] = value;
      else if (item) body[field.key] = null;
    }
    save.mutate(body);
  }
  return <section className="panel staff-form">
    <h2>{item ? 'Edit record' : 'Add record'}</h2>
    <form onSubmit={submit}>
      {fields.map((field) => {
        const value = item?.[field.key] ?? (field.key === 'minimumStock' ? defaults.lowStockThreshold : undefined);
        if (field.type === 'category' || field.type === 'supplier') return <CatalogReference key={field.key} field={field} selected={typeof value === 'string' ? value : undefined} />;
        if (field.type === 'checkbox') return <label className="check" key={field.key}><input name={field.key} type="checkbox" defaultChecked={value === true} /> {field.label}</label>;
        return <label key={field.key}>{field.label}{field.required ? ' *' : ''}
          {field.type === 'textarea' ? <textarea name={field.key} defaultValue={String(value ?? '')} maxLength={field.max} />
            : <input name={field.key} type={field.type || 'text'} defaultValue={String(value ?? '')} required={field.required}
              maxLength={field.max} min={field.type === 'number' ? (field.key === 'priceMinor' ? 1 : 0) : undefined} />}
        </label>;
      })}
      {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
      <div className="actions"><button className="primary" disabled={save.isPending}>Save</button><button type="button" disabled={save.isPending} onClick={close}>Cancel</button></div>
    </form>
    {kind === 'products' && item?.isActive && <div className="pagination">
      <PrivateImage route={`/products/${item.id}/image`} alt={item.name} enabled={item.hasImage === true} />
      <ImageUploader route={`/products/${item.id}/image`} label="Product image"
        onUploaded={() => { void cache.invalidateQueries({ queryKey: [`/${kind}`] }); close(); }} />
    </div>}
  </section>;
}

export function Catalog({ kind, editable }: { kind: CatalogKind; editable: boolean }) {
  const { currency } = useBusinessDefaults();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [selection, setSelection] = useState<Item | 'new'>();
  const path = `/${kind}`;
  const data = usePages<Item>(path, kind === 'product-categories' ? undefined : kind === 'products' ? { search, status } : { search });
  const cache = useQueryClient();
  const mutate = useMutation({
    mutationFn: (item: Item) => item.isActive ? api.delete(`${path}/${item.id}`) : api.post(`${path}/${item.id}/restore`),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: [path] }); },
  });
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>{labels[kind]}</h1>{editable && <button className="primary" onClick={() => setSelection('new')}>Add record</button>}</div>
    {selection && <CatalogEditor key={selection === 'new' ? 'new' : selection.id} kind={kind}
      item={selection === 'new' ? undefined : selection} close={() => setSelection(undefined)} />}
    {kind !== 'product-categories' && <form className="finance-filters" onSubmit={(event) => {
      event.preventDefault(); setSearch(String(new FormData(event.currentTarget).get('search')).trim());
    }}>
      <label>Search by name<input name="search" type="search" maxLength={120} /></label>
      {kind === 'products' && <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="active">Active</option><option value="archived">Archived</option><option value="all">All</option>
      </select></label>}<button>Search</button>
    </form>}
    {(data.isError || mutate.isError) && <p role="alert">{inventoryError(data.error || mutate.error)}</p>}
    {data.isPending && <p role="status">Loading inventory records…</p>}
    {data.isSuccess && !rows.length && <p>No records match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">{labels[kind]}</caption>
      <thead><tr><th>Name</th>{kind === 'products' && <><th>SKU</th><th>Stock</th><th>Selling price</th></>}
        {kind === 'suppliers' && <><th>Contact</th><th>Phone</th></>}<th>Status</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((item) => <tr key={item.id}>
        <td>{item.name}</td>{kind === 'products' && <><td>{item.sku}</td><td>{item.quantity} {item.unit}</td><td>{price(Number(item.priceMinor), currency)}</td></>}
        {kind === 'suppliers' && <><td>{item.contactName}</td><td>{item.phone}</td></>}
        <td>{item.isActive ? 'Active' : 'Archived'}{item.isActive && item.isLowStock ? ' · Low stock' : ''}</td>
        <td><div className="actions">
          {kind === 'products' && <Link className="button" to={`/inventory/stock?product=${item.id}`}>Stock</Link>}
          {kind === 'suppliers' && <Link className="button" to={`/suppliers/${item.id}/purchases`}>Purchases</Link>}
          {editable && <button onClick={() => setSelection(item)}>Edit</button>}
          {editable && <button disabled={mutate.isPending} onClick={() => {
            if (!item.isActive || window.confirm(`Archive ${item.name}?`)) mutate.mutate(item);
          }}>{item.isActive ? 'Archive' : 'Restore'}</button>}
        </div></td>
      </tr>)}</tbody>
    </table></div>}
    {data.hasNextPage && <button className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</button>}
  </main>;
}

type StockRow = { id: string; productName: string; productId: string; type: string; businessDate: string; delta: number; previous: number; quantity: number; reason: string };
type Batch = { id: string; batchNumber: string; expiryDate: string | null; remaining: number; unitCostMinor: number };
type Purchase = { id: string; productName: string; invoiceNumber: string | null; purchaseDate: string; quantity: number; unitCostMinor: number };

export function StockPage() {
  const initial = new URLSearchParams(window.location.search).get('product') ?? '';
  const [productId, setProductId] = useState(initial);
  const [type, setType] = useState('stockAddition');
  const [message, setMessage] = useState('');
  const decrease = ['supplierReturn', 'damagedStock', 'expiredStock', 'manualAdjustment'].includes(type);
  const products = usePages<Product>('/products', { status: 'all' });
  const options = products.data?.pages.flatMap((page) => page.data) ?? [];
  const selected = options.find(({ id }) => id === productId);
  const batches = usePages<Batch>('/inventory/batches', productId ? { productId } : undefined);
  const movements = usePages<StockRow>('/inventory/stock-movements', productId ? { productId } : undefined);
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      if (type === 'manualIncrease' || type === 'manualAdjustment') {
        const body = { ...values };
        delete body.type;
        await api.post('/inventory/stock-adjustment', { ...body, direction: type === 'manualIncrease' ? 'increase' : 'decrease' });
        return;
      }
      await api.post(decrease ? '/inventory/stock-out' : '/inventory/stock-in', values);
    },
    onSuccess: () => {
      setMessage('Stock movement recorded.');
      for (const key of ['/products', '/inventory/stock-movements', '/inventory/batches']) void cache.invalidateQueries({ queryKey: [key] });
    },
  });
  const rows = movements.data?.pages.flatMap((page) => page.data) ?? [];
  const { today } = useBusinessDefaults();
  return <main className="content">
    <h1>Stock Management</h1>
    <section className="panel staff-form">
      <h2>Record stock movement</h2>
      {message && <p role="status">{message}</p>}
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!productId || save.isPending) return;
        const form = new FormData(event.currentTarget);
        const { quantity, unitCostMinor, ...other } = Object.fromEntries([...form].filter(([, value]) => value !== ''));
        save.mutate({ ...other, productId, type, quantity: Number(quantity), ...(decrease ? {} : { unitCostMinor: Number(unitCostMinor) }) });
      }}>
        <label>Product *<select value={productId} onChange={(event) => setProductId(event.target.value)} required>
          <option value="">Select product</option>
          {productId && !selected && <option value={productId}>Selected product</option>}
          {options.map(({ id, name, quantity }) => <option key={id} value={id}>{name} · {quantity} in stock</option>)}
        </select></label>
        {products.hasNextPage && <button type="button" disabled={products.isFetchingNextPage} onClick={() => void products.fetchNextPage()}>Load more products</button>}
        <label>Movement<select value={type} onChange={(event) => setType(event.target.value)}>
          <option value="stockAddition">Stock addition</option><option value="stockPurchase">Stock purchase</option>
          <option value="openingStock">Opening stock</option><option value="supplierReturn">Supplier return</option>
          <option value="damagedStock">Damaged stock</option><option value="expiredStock">Expired stock</option>
          <option value="manualIncrease">Manual increase</option><option value="manualAdjustment">Manual decrease</option>
        </select></label>
        <label>Quantity *<input type="number" name="quantity" min={1} max={100000} required /></label>
        {decrease ? <label>Batch<select name="batchId"><option value="">Use stock allocation order</option>
          {batches.data?.pages.flatMap((page) => page.data).filter((batch) => batch.remaining > 0).map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.remaining}</option>)}
        </select></label> : <>
          <label>Unit cost (minor units) *<input key={productId} name="unitCostMinor" type="number" min={0} max={100000000} defaultValue={selected?.unitCostMinor ?? 0} required /></label>
          <label>Purchase date *<input name="purchaseDate" type="date" defaultValue={today} max={today} required /></label>
          <label>Batch number<input name="batchNumber" maxLength={120} required={selected?.trackExpiry} /></label>
          <label>Manufacturing date<input name="manufacturedDate" type="date" max={today} /></label>
          {selected?.trackExpiry && <label>Expiration date *<input name="expiryDate" type="date" required /></label>}
          {type === 'stockPurchase' && <>
            <CatalogReference field={{ key: 'supplierId', label: 'Supplier', type: 'supplier', required: true }} selected={selected?.supplierId} />
            <label>Supplier invoice number<input name="invoiceNumber" maxLength={120} /></label>
          </>}
        </>}
        <label>Reason *<textarea name="reason" required minLength={3} maxLength={300} /></label>
        {save.isError && <p role="alert">{inventoryError(save.error)}</p>}
        <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Record movement'}</button>
      </form>
    </section>
    <h2>Stock History</h2>
    {movements.isError && <p role="alert">{inventoryError(movements.error)}</p>}
    {movements.isPending && <p role="status">Loading stock history…</p>}
    {movements.isSuccess && !rows.length && <p>No stock movements match this view.</p>}
    {rows.length > 0 && <div className="table-wrap"><table>
      <caption className="sr-only">Stock movement history</caption>
      <thead><tr><th>Product</th><th>Date</th><th>Movement</th><th>Change</th><th>Stock after</th><th>Reason</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.productName}</td><td>{row.businessDate}</td><td>{row.type}</td>
        <td>{row.delta}</td><td>{row.quantity}</td><td>{row.reason}</td></tr>)}</tbody>
    </table></div>}
    {movements.hasNextPage && <button className="pagination" disabled={movements.isFetchingNextPage} onClick={() => void movements.fetchNextPage()}>Load more movements</button>}
  </main>;
}

export function SupplierPurchases() {
  const { currency } = useBusinessDefaults();
  const { id } = useParams();
  const data = usePages<Purchase>(`/suppliers/${id}/purchases`);
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content"><h1>Supplier Purchases</h1><Link to="/suppliers">Return to suppliers</Link>
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.isPending && <p role="status">Loading purchases…</p>}
    {data.isSuccess && !rows.length && <p>No purchases recorded.</p>}
    {rows.length > 0 && <div className="table-wrap pagination"><table>
      <caption className="sr-only">Supplier purchase history</caption>
      <thead><tr><th>Product</th><th>Date</th><th>Invoice</th><th>Quantity</th><th>Unit cost</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.productName}</td><td>{row.purchaseDate}</td><td>{row.invoiceNumber ?? 'Unavailable'}</td>
        <td>{row.quantity}</td><td>{price(row.unitCostMinor, currency)}</td></tr>)}</tbody>
    </table></div>}
    {data.hasNextPage && <button className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</button>}
  </main>;
}
