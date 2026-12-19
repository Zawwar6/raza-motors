import { useFetch } from '../../../hooks/useFetch.js';
import { getFilters, getPartners, getGodowns, getVendors } from '../services/inventoryService.js';

/** Reference data used by filters and forms (partners, vendors, godowns, brands, types, locations). */
export function useLookups() {
  const partners = useFetch(getPartners, []);
  const vendors = useFetch(() => getVendors(), []);
  const godowns = useFetch(getGodowns, []);
  const filters = useFetch(getFilters, []);
  return {
    partners: (partners.data || []).filter((p) => p.is_active),
    vendors: vendors.data || [], godowns: (godowns.data || []).filter((g) => g.is_active),
    brands: filters.data?.brands || [], types: filters.data?.types || [], locations: filters.data?.locations || [],
    reload: () => { partners.reload(); vendors.reload(); godowns.reload(); filters.reload(); },
  };
}
