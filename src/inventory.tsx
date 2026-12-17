import { Guide, NoMatches } from './components/guide';
import { RowEdit, RowDelete } from './components/ui/row-actions';
import { useWriteMutation } from './use-write-mutation';
import { ArrowDownUp, Boxes, History } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { api } from './config';
import { displayDate, price, requestError as inventoryError, useBusinessDefaults, usePages } from './api-ui';
import { ImageUploader } from './media';
import { TableContainer, Table, TableCaption, TableHeader, TableRow, TableHead, TableBody, TableCell } from './components/ui/table';
import { Textarea } from './components/ui/textarea';
import { Input } from './components/ui/input';
import { Card } from './components/ui/card';
import { Button } from './components/ui/button';
import { Badge } from './components/ui/badge';
import { NativeSelect } from './components/ui/native-select';

export type Product = {
  id: string; name: string; sku: string; reference: string; priceMinor: number; unitCostMinor: number;
  quantity: number; unit: string; isActive: boolean; isLowStock: boolean; categoryId: string;
  description?: string; barcode?: string; brand: string; minimumStock: number; trackExpiry: boolean; supplierId?: string;
  hasImage?: boolean;
};

type CatalogKind = 'products' | 'product-categories' | 'suppliers';
type Item = { id: string; name: string; isActive: boolean; [key: string]: string | number | boolean | undefined };
type Field = { key: string; label: string; type?: 'number' | 'checkbox' | 'email' | 'category' | 'supplier' | 'textarea'; required?: boolean; max?: number };
const itemName = { products: 'Product', 'product-categories': 'Product category', suppliers: 'Supplier' };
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
    <label>{field.label}{field.required ? ' *' : ''}<NativeSelect key={String(data.isSuccess)} name={field.key} defaultValue={selected ?? ''} required={field.required}>
      <option value="">Select {field.label.toLowerCase()}</option>
      {selected && !options.some(({ id }) => id === selected) && <option value={selected}>Previously selected {field.label.toLowerCase()}</option>}
      {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </NativeSelect></label>
    {data.isSuccess && !options.length && !data.hasNextPage && field.required && <p>
      <Link to={route}>Add or restore a {field.label.toLowerCase()}</Link> before saving.
    </p>}
    {data.isError && <p role="alert">{inventoryError(data.error)}</p>}
    {data.hasNextPage && <Button variant="outline" type="button" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more {field.label.toLowerCase()} options</Button>}
  </div>;
}

function CatalogEditor({ kind, item, close }: { kind: CatalogKind; item?: Item; close: () => void }) {
  const cache = useQueryClient();
  const defaults = useBusinessDefaults();
  const fields = catalogFields[kind];
  const save = useWriteMutation({
    successMessage: item ? itemName[kind] + ' updated.' : itemName[kind] + ' created.',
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
  return <Card as="section" className="editor-section catalog-editor">
    <h2>{item ? 'Edit record' : 'Add record'}</h2>
    <form className="editor-fields" onSubmit={submit}>
      {fields.map((field) => {
        const value = item?.[field.key] ?? (field.key === 'minimumStock' ? defaults.lowStockThreshold : undefined);
        if (field.type === 'category' || field.type === 'supplier') return <CatalogReference key={field.key} field={field} selected={typeof value === 'string' ? value : undefined} />;
        if (field.type === 'checkbox') return <label className="check" key={field.key}><Input name={field.key} type="checkbox" defaultChecked={value === true} /> {field.label}</label>;
        return <label key={field.key} className={field.type === "textarea" ? "editor-wide" : undefined}>{field.label}{field.required ? ' *' : ''}
          {field.type === 'textarea' ? <Textarea name={field.key} defaultValue={String(value ?? '')} maxLength={field.max} />
            : <Input name={field.key} type={field.type || 'text'} defaultValue={String(value ?? '')} required={field.required}
              maxLength={field.max} min={field.type === 'number' ? (field.key === 'priceMinor' ? 1 : 0) : undefined} />}
        </label>;
      })}
      {save.isError && <p className="editor-error editor-wide" role="alert">{inventoryError(save.error)}</p>}
      <div className="actions editor-wide"><Button type="submit" disabled={save.isPending}>Save</Button><Button variant="outline" type="button" disabled={save.isPending} onClick={close}>Cancel</Button></div>
    </form>
    {kind === 'products' && item?.isActive && <div className="pagination">
      <ImageUploader route={`/products/${item.id}/image`} label="Product image" alt={item.name} hasImage={item.hasImage === true}
        onUploaded={() => void cache.invalidateQueries({ queryKey: [`/${kind}`] })} />
    </div>}
  </Card>;
}

export function Catalog({ kind, editable }: { kind: CatalogKind; editable: boolean }) {
  const { currency } = useBusinessDefaults();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [selection, setSelection] = useState<Item | 'new'>();
  const path = `/${kind}`;
  const data = usePages<Item>(path, kind === 'product-categories' ? undefined : kind === 'products' ? { search, status } : { search });
  const cache = useQueryClient();
  const mutate = useWriteMutation({
    successMessage: (row) => itemName[kind] + (row.isActive ? ' archived.' : ' restored.'),
    mutationFn: (item: Item) => item.isActive ? api.delete(`${path}/${item.id}`) : api.post(`${path}/${item.id}/restore`),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: [path] }); },
  });
  const rows = data.data?.pages.flatMap((page) => page.data) ?? [];
  return <main className="content">
    <div className="page-heading"><h1>{labels[kind]}</h1>{editable && <Button onClick={() => setSelection('new')}>Add {itemName[kind].toLowerCase()}</Button>}</div>
    {selection && <CatalogEditor key={selection === 'new' ? 'new' : selection.id} kind={kind}
      item={selection === 'new' ? undefined : selection} close={() => setSelection(undefined)} />}
    {kind !== 'product-categories' && <form key={search} className="finance-filters" onSubmit={(event) => {
      event.preventDefault(); setSearch(String(new FormData(event.currentTarget).get('search')).trim());
    }}>
      <label>Search by name<Input name="search" defaultValue={search} type="search" maxLength={120} /></label>
      {kind === 'products' && <label>Status<NativeSelect value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="active">Active</option><option value="archived">Archived</option><option value="all">All</option>
      </NativeSelect></label>}<Button variant="outline" type="submit">Search</Button>
    </form>}
    {(data.isError || mutate.isError) && <p role="alert">{inventoryError(data.error || mutate.error)}</p>}
    {data.isPending && <p role="status">Loading inventory records…</p>}
    {data.isSuccess && !rows.length && !selection && (search || status === 'archived' ?
      <NoMatches subject={labels[kind].toLowerCase()} reset={() => { setSearch(''); setStatus('all'); }} /> :
      kind === 'products' ? <Guide title="Set up products for sale" link={['/product-categories', 'Product categories']}
        steps={['Create a category, such as Drinks.', 'Add a product with its price and SKU.', 'Record opening stock before selling it.']}>
        Each product tracks a selling price, stock level and reorder point. Choose Add product if you already have a category.
      </Guide> : kind === 'suppliers' ? <Guide title="Track who supplies your gym">Add a supplier with contact details. Choose that supplier when recording a stock purchase to keep invoices and delivery history together.</Guide> :
      <Guide title="Group products for checkout">Choose Add product category to create groups such as Drinks or Equipment. Each product needs a category so staff can find it during a sale.</Guide>)}
    {kind === 'product-categories' && rows.length > 0 && !selection && <p>Use a category to <Link to="/products">add products</Link> for sale.</p>}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">{labels[kind]}</TableCaption>
      <TableHeader><TableRow><TableHead>Name</TableHead>{kind === 'products' && <><TableHead>SKU</TableHead><TableHead>Stock</TableHead><TableHead>Selling price</TableHead></>}
        {kind === 'suppliers' && <><TableHead>Contact</TableHead><TableHead>Phone</TableHead></>}<TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((item) => <TableRow key={item.id}>
        <TableCell>{item.name}</TableCell>{kind === 'products' && <><TableCell>{item.sku}</TableCell><TableCell>{item.quantity} {item.unit}</TableCell><TableCell>{price(Number(item.priceMinor), currency)}</TableCell></>}
        {kind === 'suppliers' && <><TableCell>{item.contactName}</TableCell><TableCell>{item.phone}</TableCell></>}
        <TableCell><div className="table-statuses">
          <Badge data-status={item.isActive ? 'active' : 'archived'}>{item.isActive ? 'Active' : 'Archived'}</Badge>
          {item.isActive && item.isLowStock && <Badge data-status="warning">Low stock</Badge>}
        </div></TableCell>
        <TableCell><div className="actions">
          {kind === 'products' && <Button asChild variant="outline"><Link to={`/inventory/stock?product=${item.id}`}>Stock</Link></Button>}
          {kind === 'suppliers' && <Button asChild variant="outline"><Link to={`/suppliers/${item.id}/purchases`}>Purchases</Link></Button>}
          {editable && <RowEdit name={item.name} onClick={() => setSelection(item)} />}
          {editable && (item.isActive
            ? <RowDelete name={item.name}
                description="This record will move to Archived. You can restore it later."
                disabled={mutate.isPending} onConfirm={() => mutate.mutate(item)} />
            : <Button variant="outline" disabled={mutate.isPending} onClick={() => mutate.mutate(item)}>Restore</Button>)}
        </div></TableCell>
      </TableRow>)}</TableBody>
    </Table></TableContainer>}
    {data.hasNextPage && <Button variant="outline" className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</Button>}
  </main>;
}

type StockRow = { id: string; productName: string; productId: string; type: string; businessDate: string; delta: number; previous: number; quantity: number; reason: string };
type Batch = { id: string; batchNumber: string; expiryDate: string | null; remaining: number; unitCostMinor: number };
type Purchase = { id: string; productName: string; invoiceNumber: string | null; purchaseDate: string; quantity: number; unitCostMinor: number };

const movementTypes = {
  stockAddition: 'Stock addition',
  stockPurchase: 'Stock purchase',
  openingStock: 'Opening stock',
  supplierReturn: 'Supplier return',
  damagedStock: 'Damaged stock',
  expiredStock: 'Expired stock',
  manualIncrease: 'Manual increase',
  manualAdjustment: 'Manual decrease',
};
type MovementType = keyof typeof movementTypes;
const historyLabels: Readonly<Record<string, string>> = {
  ...movementTypes,
  saleDeduction: 'Sale',
  customerReturn: 'Customer return',
};

export function StockPage() {
  const [params, setParams] = useSearchParams();
  const productId = params.get('product') ?? '';
  const [type, setType] = useState<MovementType>('stockAddition');
  const decrease = ['supplierReturn', 'damagedStock', 'expiredStock', 'manualAdjustment'].includes(type);
  const products = usePages<Product>('/products', { status: 'all' });
  const options = products.data?.pages.flatMap((page) => page.data) ?? [];
  const listedProduct = options.find(({ id }) => id === productId);
  const product = useQuery({
    queryKey: ['/products', 'by-id', productId],
    enabled: Boolean(productId) && !listedProduct,
    queryFn: async () => (await api.get<{ data: Product }>(`/products/${encodeURIComponent(productId)}`)).data.data,
  });
  const selected = listedProduct ?? product.data;
  const batches = usePages<Batch>('/inventory/batches', { productId }, Boolean(productId) && decrease);
  const movements = usePages<StockRow>('/inventory/stock-movements', productId ? { productId } : undefined);
  const cache = useQueryClient();
  const save = useWriteMutation({
    successMessage: 'Stock movement recorded.',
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
      for (const key of ['/products', '/inventory/stock-movements', '/inventory/batches']) void cache.invalidateQueries({ queryKey: [key] });
    },
  });
  const rows = movements.data?.pages.flatMap((page) => page.data) ?? [];
  const { today, dateFormat, lowStockThreshold } = useBusinessDefaults();
  return <main className="content">
    <div className="page-heading"><h1>Stock Management</h1><Button asChild variant="outline"><Link to="/products"><Boxes size={17} aria-hidden="true" />Products</Link></Button></div>
    {products.isSuccess && !options.length && !productId ?
      <Guide title="Add a product before recording stock" link={['/products', 'Open products']}>Record opening quantities, supplier purchases and stock adjustments here. Each movement updates the product quantity and saves a history entry.</Guide> :
    <div className="stock-layout">
    <Card as="section" className="editor-section">
      <h2><span className="editor-icon"><ArrowDownUp size={18} aria-hidden="true" /></span>Record stock movement</h2>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!selected || save.isPending) return;
        const form = new FormData(event.currentTarget);
        const { quantity, unitCostMinor, ...other } = Object.fromEntries([...form].filter(([, value]) => value !== ''));
        save.mutate({ ...other, productId, type, quantity: Number(quantity), ...(decrease ? {} : { unitCostMinor: Number(unitCostMinor) }) });
      }}>
        <fieldset className="editor-fields stock-fields" disabled={save.isPending} aria-label="Stock movement details">
        <div className="editor-field stock-product">
        <label>Product *<NativeSelect value={productId} onChange={(event) => {
          const next = new URLSearchParams(params);
          if (event.target.value) next.set('product', event.target.value);
          else next.delete('product');
          setParams(next, { replace: true });
          save.reset();
        }} required>
          <option value="">Select product</option>
          {productId && !listedProduct && <option value={productId}>{selected?.name ?? 'Selected product'}</option>}
          {options.map(({ id, name, quantity }) => <option key={id} value={id}>{name} · {quantity} in stock</option>)}
        </NativeSelect></label>
        {product.isError && !listedProduct && <p role="alert">{inventoryError(product.error)}</p>}
        {products.isError && <p role="alert">{inventoryError(products.error)}</p>}
        {products.hasNextPage && <Button variant="outline" type="button" disabled={products.isFetchingNextPage} onClick={() => void products.fetchNextPage()}>Load more products</Button>}
        </div>
        <label>Movement<NativeSelect value={type} onChange={(event) => {
          setType(event.target.value as MovementType);
          save.reset();
        }}>
          {Object.entries(movementTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </NativeSelect></label>
        <label>Quantity *<Input type="number" name="quantity" min={1} max={100000} required /></label>
        {decrease ? <div className="editor-field"><label>Batch<NativeSelect name="batchId"><option value="">Use stock allocation order</option>
          {batches.data?.pages.flatMap((page) => page.data).filter((batch) => batch.remaining > 0).map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.remaining}</option>)}
        </NativeSelect></label>
          {batches.hasNextPage && <Button variant="outline" type="button" disabled={batches.isFetchingNextPage} onClick={() => void batches.fetchNextPage()}>Load more batches</Button>}
          {batches.isError && <p className="field-warning" role="alert">{inventoryError(batches.error)}</p>}
        </div> : <>
          <label>Unit cost (minor units) *<Input key={selected?.id ?? 'pending'} name="unitCostMinor" type="number" min={0} max={100000000} defaultValue={selected?.unitCostMinor ?? 0} required /></label>
          <label>Purchase date *<Input name="purchaseDate" type="date" defaultValue={today} max={today} required /></label>
          <label>Batch number{selected?.trackExpiry ? ' *' : ''}<Input name="batchNumber" maxLength={120} required={selected?.trackExpiry} /></label>
          <label>Manufacturing date<Input name="manufacturedDate" type="date" max={today} /></label>
          {selected?.trackExpiry && <label>Expiration date *<Input name="expiryDate" type="date" required /></label>}
          {type === 'stockPurchase' && <>
            <CatalogReference field={{ key: 'supplierId', label: 'Supplier', type: 'supplier', required: true }} selected={selected?.supplierId} />
            <label>Supplier invoice number<Input name="invoiceNumber" maxLength={120} /></label>
          </>}
        </>}
        <label className="editor-wide">Reason *<Textarea name="reason" required minLength={3} maxLength={300} /></label>
        </fieldset>
        {save.isError && <p className="editor-error" role="alert">{inventoryError(save.error)}</p>}
        <div className="stock-actions"><Button type="submit" disabled={save.isPending || !selected || (!decrease && !selected.isActive)}>{save.isPending ? 'Saving…' : 'Record movement'}</Button></div>
      </form>
    </Card>
    <aside className="panel editor-section stock-summary">
      <h2><span className="editor-icon"><Boxes size={18} aria-hidden="true" /></span>Product stock</h2>
      {selected ? <>
        <strong>{selected.name}</strong>
        <p className="stock-sku">{selected.sku}</p>
        <dl className="stock-figures">
          <div><dt>On hand</dt><dd>{selected.quantity.toLocaleString()}</dd></div>
          <div><dt>Minimum stock</dt><dd>{(selected.minimumStock ?? lowStockThreshold).toLocaleString()}</dd></div>
        </dl>
        {!selected.isActive && <p>Archived product. Stock can only be reduced.</p>}
      </> : <p>Select a product to see its current stock.</p>}
    </aside>
    </div>}
    <Card as="section" className="editor-section stock-history">
    <h2><span className="editor-icon"><History size={18} aria-hidden="true" /></span>Stock history</h2>
    {movements.isError && <p role="alert">{inventoryError(movements.error)}</p>}
    {movements.isPending && <p role="status">Loading stock history…</p>}
    {movements.isSuccess && !rows.length && <p>No movements recorded. Choose Opening stock for the initial count or Stock purchase for a delivery.</p>}
    {rows.length > 0 && <TableContainer><Table>
      <TableCaption className="sr-only">Stock movement history</TableCaption>
      <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Date</TableHead><TableHead>Movement</TableHead><TableHead>Change</TableHead><TableHead>Stock after</TableHead><TableHead>Reason</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell>{row.productName}</TableCell><TableCell>{displayDate(row.businessDate, dateFormat)}</TableCell><TableCell>{row.type === 'manualAdjustment' && row.delta > 0
          ? movementTypes.manualIncrease : historyLabels[row.type] ?? row.type}</TableCell>
        <TableCell className="stock-number" data-positive={row.delta > 0}>{row.delta > 0 ? '+' : ''}{row.delta}</TableCell><TableCell className="stock-number">{row.quantity}</TableCell><TableCell>{row.reason}</TableCell></TableRow>)}</TableBody>
    </Table></TableContainer>}
    {movements.hasNextPage && <Button variant="outline" className="pagination" disabled={movements.isFetchingNextPage} onClick={() => void movements.fetchNextPage()}>Load more movements</Button>}
    </Card>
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
    {data.isSuccess && !rows.length && <Guide title="No purchases from this supplier" link={['/inventory/stock', 'Record a stock purchase']}>Select a product, choose Stock purchase and pick this supplier. The purchase date, quantity and invoice number will appear here.</Guide>}
    {rows.length > 0 && <TableContainer className="pagination"><Table>
      <TableCaption className="sr-only">Supplier purchase history</TableCaption>
      <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Date</TableHead><TableHead>Invoice</TableHead><TableHead>Quantity</TableHead><TableHead>Unit cost</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell>{row.productName}</TableCell><TableCell>{row.purchaseDate}</TableCell><TableCell>{row.invoiceNumber ?? 'Unavailable'}</TableCell>
        <TableCell>{row.quantity}</TableCell><TableCell>{price(row.unitCostMinor, currency)}</TableCell></TableRow>)}</TableBody>
    </Table></TableContainer>}
    {data.hasNextPage && <Button variant="outline" className="pagination" disabled={data.isFetchingNextPage} onClick={() => void data.fetchNextPage()}>Load more</Button>}
  </main>;
}
