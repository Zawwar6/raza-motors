/** Target fields, with the header spellings we recognise (compared after removing spaces/punctuation, upper-cased). */
export const FIELDS = [
  { key: 'item_code', label: 'Item code', required: true, aliases: ['ITEMCODE', 'CODE', 'ITEMNO', 'ITEMNUMBER'] },
  { key: 'partner', label: 'Partner', required: true, aliases: ['PARTNERS', 'PARTNER', 'PARTNERNAME'] },
  { key: 'description', label: 'Description', aliases: ['DESCRIPTION', 'DISCRIPTION', 'DESC', 'ITEMNAME'] },
  { key: 'brand', label: 'Brand', aliases: ['BRAND', 'MAKE'] },
  { key: 'gen_number', label: 'Genuine type and number', aliases: ['GENTYPEANDNUMBER', 'GENUINETYPEANDNUMBER', 'GENTYPEANDNO', 'GENNUMBER', 'GENUINENUMBER', 'GENUINE', 'GENTYPENUMBER'] },
  { key: 'type', label: 'Type', aliases: ['TYPE'] },
  { key: 'size_id', label: 'ID', aliases: ['ID', 'INNERDIAMETER'] },
  { key: 'size_od', label: 'OD', aliases: ['OD', 'OUTERDIAMETER'] },
  { key: 'size_wt', label: 'WT', aliases: ['WT', 'WIDTH'] },
  { key: 'size_th', label: 'TH', aliases: ['TH', 'THICKNESS'] },
  { key: 'part2', label: 'PART2', aliases: ['PART2', 'PARTTWO', 'PARTNO2'] },
  { key: 'rate', label: 'Selling rate', aliases: ['RATE', 'SELLINGRATE', 'PRICE', 'SALERATE'] },
  { key: 'quantity', label: 'Shop quantity', aliases: ['QTY', 'QUANTITY', 'SHOPQTY', 'SHOPQUANTITY'] },
  { key: 'shop_location', label: 'Shop location', aliases: ['LOCATION', 'SHOPLOCATION'] },
  { key: 'cost', label: 'Cost', aliases: ['COST', 'COSTPRICE', 'PURCHASERATE'] },
  { key: 'vendor', label: 'Vendor', aliases: ['VENDOR', 'SUPPLIER'] },
  { key: 'godown_qty', label: 'Godown quantity', aliases: ['GODOWNQTY', 'GODOWNQUANTITY', 'GODWONQTY'] },
  { key: 'godown_location', label: 'Godown location', aliases: ['GODOWNLOCATION', 'GODWONLOCATION', 'GODOWNLOC'] },
];

/** The exact column names the business expects (used for the downloadable template). */
export const TEMPLATE_HEADERS = ['ITEM CODE', 'PARTNERS', 'DESCRIPTION', 'BRAND', 'GEN TYPE AND NUMBER', 'TYPE', 'ID', 'OD', 'WT', 'TH',
  'PART2', 'RATE', 'QTY', 'LOCATION', 'COST', 'VENDOR', 'GODOWN QTY', 'GODOWN LOCATION'];

export const normHeader = (h) => String(h ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Auto-detect mapping field -> column index from header cells. */
export const detectMapping = (headers) => {
  const mapping = {};
  const used = new Set();
  for (const f of FIELDS) {
    const idx = headers.findIndex((h, i) => !used.has(i) && f.aliases.includes(normHeader(h)));
    if (idx >= 0) { mapping[f.key] = idx; used.add(idx); } else mapping[f.key] = null;
  }
  return mapping;
};
