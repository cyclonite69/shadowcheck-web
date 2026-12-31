import type { NetworkRow, SortState } from '../../../types/network';

export function normalizeBssid(value: unknown): string {
  return String(value || '')
    .trim()
    .toUpperCase();
}

export function addUndirectedEdge(
  adjacency: Map<string, Set<string>>,
  aRaw: unknown,
  bRaw: unknown
): void {
  const a = normalizeBssid(aRaw);
  const b = normalizeBssid(bRaw);
  if (!a || !b || a === b) {
    return;
  }
  if (!adjacency.has(a)) {
    adjacency.set(a, new Set());
  }
  if (!adjacency.has(b)) {
    adjacency.set(b, new Set());
  }
  adjacency.get(a)?.add(b);
  adjacency.get(b)?.add(a);
}

/**
 * Connected components (size >= 2) seeded from visible BSSIDs.
 * Off-list nodes are included when reachable via adjacency edges.
 */
export function buildSiblingGroupMap(
  visibleSet: Set<string>,
  adjacency: Map<string, Set<string>>
): Map<string, string> {
  const groupMap = new Map<string, string>();
  const visited = new Set<string>();
  let groupCounter = 1;

  const sortedVisible = Array.from(visibleSet).sort();
  for (const start of sortedVisible) {
    if (visited.has(start)) {
      continue;
    }
    const neighbors = adjacency.get(start);
    if (!neighbors || neighbors.size === 0) {
      continue;
    }

    const stack = [start];
    const component: string[] = [];
    while (stack.length > 0) {
      const current = stack.pop() as string;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      component.push(current);
      for (const next of adjacency.get(current) || []) {
        if (!visited.has(next)) {
          stack.push(next);
        }
      }
    }

    if (component.length < 2) {
      continue;
    }
    const groupId = `S${groupCounter}`;
    groupCounter += 1;
    for (const bssid of component) {
      groupMap.set(bssid, groupId);
    }
  }

  return groupMap;
}

export function serializeGroupMap(groupMap: Map<string, string>): string {
  return [...groupMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bssid, gid]) => `${bssid}:${gid}`)
    .join('|');
}

export interface PatternGroupsResult {
  groupMap: Map<string, string>;
  groupMembers: Map<string, string[]>;
}

function lastOctet(bssid: string): number {
  const parts = bssid.split(':');
  return parseInt(parts[parts.length - 1] ?? '00', 16);
}

/**
 * Display grouping from canonical siblingGroupMap only — no intersection with visible rows.
 */
/**
 * Merge one or more DB component BSSID lists into a single group map (union overlapping components).
 */
export function mergeSiblingComponentsIntoGroupMap(components: string[][]): Map<string, string> {
  const groupMap = new Map<string, string>();
  let groupCounter = 1;

  const assignGroup = (members: string[], preferredGid?: string) => {
    const gid = preferredGid ?? `S${groupCounter++}`;
    for (const bssid of members) {
      groupMap.set(bssid, gid);
    }
    return gid;
  };

  for (const raw of components) {
    const members = raw.map((b) => normalizeBssid(b)).filter(Boolean);
    if (members.length < 2) {
      continue;
    }

    const existingGids = new Set(
      members.map((b) => groupMap.get(b)).filter((g): g is string => Boolean(g))
    );

    if (existingGids.size === 0) {
      assignGroup(members);
      continue;
    }

    const gid = [...existingGids][0];
    assignGroup(members, gid);
    for (const otherGid of existingGids) {
      if (otherGid === gid) {
        continue;
      }
      for (const [bssid, mapped] of groupMap) {
        if (mapped === otherGid) {
          groupMap.set(bssid, gid);
        }
      }
    }
  }

  return groupMap;
}

export function buildPatternGroupsFromCanonicalMap(
  siblingGroupMap: Map<string, string>
): PatternGroupsResult {
  const groupMap = new Map<string, string>();
  const groupMembers = new Map<string, string[]>();

  if (siblingGroupMap.size === 0) {
    return { groupMap, groupMembers };
  }

  for (const [bssid, groupId] of siblingGroupMap) {
    const bssidUpper = normalizeBssid(bssid);
    if (!bssidUpper) {
      continue;
    }
    groupMap.set(bssidUpper, groupId);
    const arr = groupMembers.get(groupId) ?? [];
    arr.push(bssidUpper);
    groupMembers.set(groupId, arr);
  }

  for (const [groupId, members] of groupMembers) {
    if (members.length >= 2) {
      members.sort((a, b) => lastOctet(a) - lastOctet(b));
    } else {
      for (const m of members) {
        groupMap.delete(m);
      }
      groupMembers.delete(groupId);
    }
  }

  return { groupMap, groupMembers };
}

export interface ExpandSiblingSearchResult {
  networks: NetworkRow[];
  unresolvedBssids: string[];
}

/**
 * When a quick-search is active, include every member of a sibling group if any member
 * matched the API filter (present in `searchResultNetworks`).
 */
const DEFAULT_EXPLORER_SORT: SortState[] = [{ column: 'lastSeen', direction: 'desc' }];

const THREAT_LEVEL_RANK: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  MED: 3,
  LOW: 2,
  NONE: 1,
};

function securityFamilyRank(security: string | null | undefined): number | null {
  const value = String(security || '').toUpperCase();
  if (['WPA3-E', 'WPA3-P', 'WPA3', 'OWE'].includes(value)) {
    return 6;
  }
  if (['WPA2-E', 'WPA2-P', 'WPA2'].includes(value)) {
    return 5;
  }
  if (value === 'WPA') {
    return 4;
  }
  if (value === 'WEP') {
    return 3;
  }
  if (value === 'WPS') {
    return 2;
  }
  if (value === 'OPEN') {
    return 1;
  }
  return null;
}

function displayedFrequency(row: NetworkRow): number | null {
  if (row.type === 'W' && typeof row.frequency === 'number' && row.frequency !== 0) {
    return row.frequency;
  }
  return null;
}

function displayedChannel(row: NetworkRow): number | null {
  if (row.type === 'W' && typeof row.channel === 'number' && row.channel !== 0) {
    return row.channel;
  }
  return null;
}

function timestampValue(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function textValue(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const text = String(value).trim().toLowerCase();
  return text.length > 0 ? text : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function booleanValue(value: unknown): number | null {
  if (value === true) {
    return 1;
  }
  if (value === false) {
    return 0;
  }
  return null;
}

function explorerSortValue(row: NetworkRow, column: keyof NetworkRow): string | number | null {
  switch (column) {
    case 'threat': {
      const level = String(row.threat?.level || row.threat_level || 'NONE').toUpperCase();
      return THREAT_LEVEL_RANK[level] ?? 0;
    }
    case 'security':
      return securityFamilyRank(row.security);
    case 'frequency':
      return displayedFrequency(row);
    case 'channel':
      return displayedChannel(row);
    case 'firstSeen':
      return timestampValue(row.firstSeen ?? row.first_seen);
    case 'lastSeen':
      return timestampValue(row.lastSeen ?? row.last_seen);
    case 'wigle_v3_last_import_at':
      return timestampValue(row.wigle_v3_last_import_at);
    case 'sibling_bssids':
      return textValue(
        Array.isArray(row.sibling_bssids) ? row.sibling_bssids.join(',') : row.sibling_bssids
      );
    case 'is_ignored':
    case 'is_sentinel':
    case 'has_siblings':
    case 'has_strong_sibling':
      return booleanValue(row[column]);
    case 'ssid':
    case 'bssid':
    case 'type':
    case 'manufacturer':
    case 'device_class':
    case 'geocoded_address':
    case 'geocoded_city':
    case 'geocoded_state':
    case 'geocoded_postal_code':
    case 'geocoded_country':
    case 'geocoded_poi_name':
    case 'geocoded_poi_category':
    case 'geocoded_feature_type':
    case 'geocoded_provider':
    case 'threat_tag':
    case 'all_tags':
      return textValue(row[column]);
    default:
      return numberValue(row[column]);
  }
}

function compareExplorerValues(
  left: string | number | null,
  right: string | number | null,
  direction: 'asc' | 'desc'
): number {
  const leftBlank = left === null || left === '';
  const rightBlank = right === null || right === '';
  if (leftBlank && rightBlank) {
    return 0;
  }
  if (leftBlank) {
    return 1;
  }
  if (rightBlank) {
    return -1;
  }
  const cmp =
    typeof left === 'number' && typeof right === 'number'
      ? left === right
        ? 0
        : left < right
          ? -1
          : 1
      : String(left).localeCompare(String(right));
  return direction === 'desc' ? -cmp : cmp;
}

/**
 * Order explorer rows by the active sort, with blanks last and BSSID as the tiebreaker.
 * Used after sibling hydration so supplemented rows are not left at the end of the page.
 */
export function sortExplorerNetworks(
  networks: NetworkRow[],
  sort: SortState[] = DEFAULT_EXPLORER_SORT
): NetworkRow[] {
  const sortKeys = sort.length > 0 ? sort : DEFAULT_EXPLORER_SORT;
  return [...networks].sort((left, right) => {
    for (const entry of sortKeys) {
      const cmp = compareExplorerValues(
        explorerSortValue(left, entry.column),
        explorerSortValue(right, entry.column),
        entry.direction
      );
      if (cmp !== 0) {
        return cmp;
      }
    }
    return normalizeBssid(left.bssid).localeCompare(normalizeBssid(right.bssid));
  });
}

/**
 * Collapse sibling groups without changing the incoming row order.
 * The kept parent is the first member of the group in that order.
 */
export function collapseSiblingNetworksPreservingOrder(
  networks: NetworkRow[],
  groupMap: Map<string, string>,
  isCollapsed: (groupId: string) => boolean
): NetworkRow[] {
  if (groupMap.size === 0) {
    return networks;
  }

  const parentByGroup = new Map<string, string>();
  for (const net of networks) {
    const bssid = normalizeBssid(net.bssid);
    const groupId = bssid ? groupMap.get(bssid) : undefined;
    if (groupId && !parentByGroup.has(groupId)) {
      parentByGroup.set(groupId, bssid);
    }
  }

  return networks.filter((net) => {
    const bssid = normalizeBssid(net.bssid);
    const groupId = bssid ? groupMap.get(bssid) : undefined;
    if (!groupId || !isCollapsed(groupId)) {
      return true;
    }
    return parentByGroup.get(groupId) === bssid;
  });
}

export function expandNetworksForSiblingSearch(
  searchResultNetworks: NetworkRow[],
  missingSiblingNetworks: NetworkRow[],
  visibleSiblingGroupMap: Map<string, string>,
  quickSearch: string,
  sort: SortState[] = DEFAULT_EXPLORER_SORT
): ExpandSiblingSearchResult {
  const searchHits = new Set(
    searchResultNetworks.map((n) => normalizeBssid(n.bssid)).filter(Boolean)
  );

  const includeBssids = new Set(searchHits);
  const hasSearch = quickSearch.trim().length > 0;

  if (hasSearch && visibleSiblingGroupMap.size > 0 && searchHits.size > 0) {
    const groupsWithHit = new Set<string>();
    for (const bssid of searchHits) {
      const gid = visibleSiblingGroupMap.get(bssid);
      if (gid) {
        groupsWithHit.add(gid);
      }
    }
    for (const [bssid, gid] of visibleSiblingGroupMap) {
      if (groupsWithHit.has(gid)) {
        includeBssids.add(bssid);
      }
    }
  } else if (!hasSearch) {
    for (const bssid of visibleSiblingGroupMap.keys()) {
      includeBssids.add(bssid);
    }
  }

  const byBssid = new Map<string, NetworkRow>();
  for (const net of searchResultNetworks) {
    const bssid = normalizeBssid(net.bssid);
    if (!bssid) {
      continue;
    }
    if (!hasSearch || includeBssids.has(bssid)) {
      byBssid.set(bssid, net);
    }
  }

  for (const net of missingSiblingNetworks) {
    const bssid = normalizeBssid(net.bssid);
    if (!bssid || byBssid.has(bssid)) {
      continue;
    }
    if (!hasSearch || includeBssids.has(bssid)) {
      byBssid.set(bssid, net);
    }
  }

  const unresolvedBssids: string[] = [];
  for (const bssid of includeBssids) {
    if (!byBssid.has(bssid)) {
      unresolvedBssids.push(bssid);
    }
  }

  const merged: NetworkRow[] = [];
  const seen = new Set<string>();
  const pushIfIncluded = (net: NetworkRow): boolean => {
    const bssid = normalizeBssid(net.bssid);
    if (!bssid || seen.has(bssid)) {
      return false;
    }
    if (hasSearch && !includeBssids.has(bssid)) {
      return false;
    }
    seen.add(bssid);
    merged.push(net);
    return true;
  };

  for (const net of searchResultNetworks) {
    pushIfIncluded(net);
  }
  let addedSupplementalRows = false;
  for (const net of missingSiblingNetworks) {
    addedSupplementalRows = pushIfIncluded(net) || addedSupplementalRows;
  }

  return {
    networks: addedSupplementalRows ? sortExplorerNetworks(merged, sort) : merged,
    unresolvedBssids,
  };
}

export function regroupSiblingNetworks(
  networks: NetworkRow[],
  visibleSiblingGroupMap: Map<string, string>
): NetworkRow[] {
  void visibleSiblingGroupMap;
  return networks;
}

export interface ParsedSearch {
  matchField: 'ssid' | 'bssid' | 'manufacturer';
  matchStr: string;
}

export function parseQuickSearch(quickSearch: string): ParsedSearch {
  const searchStr = quickSearch.trim().toLowerCase();
  const prefixMatch = quickSearch.trim().match(/^([sbm]):\s*(.+)$/i);
  let matchField: 'ssid' | 'bssid' | 'manufacturer' = 'ssid';
  let matchStr = searchStr;

  if (prefixMatch) {
    const prefix = prefixMatch[1].toLowerCase();
    matchStr = prefixMatch[2].trim().toLowerCase();
    if (prefix === 'm') {
      matchField = 'manufacturer';
    } else if (prefix === 'b') {
      matchField = 'bssid';
    }
  }

  return { matchField, matchStr };
}

export function filterNetworksBySearch(networks: NetworkRow[], quickSearch: string): NetworkRow[] {
  const searchStr = quickSearch.trim();
  if (searchStr.length === 0) {
    return networks;
  }

  const { matchField, matchStr } = parseQuickSearch(quickSearch);

  return networks.filter((n) => {
    switch (matchField) {
      case 'manufacturer':
        return n.manufacturer?.toLowerCase().includes(matchStr);
      case 'bssid':
        return n.bssid.toLowerCase().includes(matchStr);
      default:
        return n.ssid?.toLowerCase().includes(matchStr) || n.bssid.toLowerCase().includes(matchStr);
    }
  });
}

export interface HydrationResults {
  hydrated: NetworkRow[];
  failed: string[];
  nonRenderable: string[];
  missingDb: string[];
}

export function processHydrationSettledResults(
  results: PromiseSettledResult<{ data: any[]; unresolved?: Record<string, string> }>[],
  chunks: string[][],
  existingHydratedCount: number,
  mapApiRowToNetwork: (row: any, fallbackId: number) => NetworkRow
): HydrationResults {
  const hydrated: NetworkRow[] = [];
  const failed: string[] = [];
  const nonRenderable: string[] = [];
  const missingDb: string[] = [];

  results.forEach((res, idx) => {
    const chunkBssids = chunks[idx];
    if (res.status === 'fulfilled' && res.value) {
      const { data, unresolved } = res.value;
      const returnedBssids = new Set((data || []).map((row: any) => normalizeBssid(row.bssid)));

      if (Array.isArray(data)) {
        for (const row of data) {
          if (row) {
            hydrated.push(mapApiRowToNetwork(row, 50000 + existingHydratedCount + hydrated.length));
          }
        }
      }

      for (const bssid of chunkBssids) {
        const norm = normalizeBssid(bssid);
        if (!norm) {
          continue;
        }
        if (!returnedBssids.has(norm)) {
          const type = unresolved ? unresolved[norm] : undefined;
          if (type === 'non_renderable') {
            nonRenderable.push(norm);
          } else if (type === 'missing') {
            missingDb.push(norm);
          } else {
            missingDb.push(norm);
          }
        }
      }
    } else {
      for (const bssid of chunkBssids) {
        const norm = normalizeBssid(bssid);
        if (norm) {
          failed.push(norm);
        }
      }
    }
  });

  return { hydrated, failed, nonRenderable, missingDb };
}

export function hasPrecomputedSiblings(networks: NetworkRow[]): boolean {
  return networks.some((n) => Array.isArray(n.sibling_bssids) && n.sibling_bssids.length > 0);
}

export function buildAdjacencyFromPrecomputed(
  visibleSet: Set<string>,
  targetNetworks: NetworkRow[]
): Map<string, Set<string>> {
  const adjacency = new Map<string, Set<string>>();
  for (const bssid of visibleSet) {
    adjacency.set(bssid, new Set());
  }

  for (const network of targetNetworks) {
    const anchor = normalizeBssid(network.bssid);
    if (!anchor) {
      continue;
    }

    const siblings = Array.isArray(network.sibling_bssids) ? network.sibling_bssids : [];
    for (const sibling of siblings) {
      const normalizedSibling = normalizeBssid(sibling);
      if (!normalizedSibling) {
        continue;
      }

      addUndirectedEdge(adjacency, anchor, normalizedSibling);
    }
  }

  return adjacency;
}

export function generateHydrationKey(groupMap: Map<string, string>, missing: string[]): string {
  const sortedMissing = [...missing].sort().join(',');
  return `${serializeGroupMap(groupMap)}::${sortedMissing}`;
}

export function getUnresolvedSearchBssids(
  unresolvedBssids: string[],
  hydrationFailed: string[],
  nonRenderable: string[],
  missingDb: string[]
): string[] {
  const classified = new Set<string>([
    ...(hydrationFailed || []),
    ...(nonRenderable || []),
    ...(missingDb || []),
  ]);
  return unresolvedBssids.filter((bssid) => !classified.has(bssid));
}

export function buildAdjacencyFromApiLinks(
  visibleSet: Set<string>,
  batchLinks: unknown,
  anchorLinks: { anchor: string; links: unknown }[]
): Map<string, Set<string>> {
  const adjacency = new Map<string, Set<string>>();
  for (const bssid of visibleSet) {
    adjacency.set(bssid, new Set());
  }

  const batchEdges = Array.isArray(batchLinks) ? batchLinks : [];
  for (const edge of batchEdges) {
    addUndirectedEdge(adjacency, edge?.bssid_a, edge?.bssid_b);
  }

  for (const item of anchorLinks) {
    const anchor = normalizeBssid(item.anchor);
    if (!anchor) {
      continue;
    }
    const links = Array.isArray(item.links) ? item.links : [];
    for (const row of links) {
      addUndirectedEdge(adjacency, anchor, row?.sibling_bssid);
    }
  }

  return adjacency;
}

export function getMissingSiblingBssids(
  groupMap: Map<string, string>,
  visibleSet: Set<string>
): string[] {
  return [...groupMap.keys()].filter((bssid) => !visibleSet.has(bssid)).sort();
}

export function chunkBssids(bssids: string[], chunkSize = 100): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < bssids.length; i += chunkSize) {
    chunks.push(bssids.slice(i, i + chunkSize));
  }
  return chunks;
}
