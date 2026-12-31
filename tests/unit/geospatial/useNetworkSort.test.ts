import { useNetworkSort } from '../../../client/src/components/geospatial/hooks/useNetworkSort';
import { API_SORT_MAP, NETWORK_COLUMNS } from '../../../client/src/constants/network';
import type { SortState } from '../../../client/src/types/network';

type SortUpdater = SortState[] | ((prev: SortState[]) => SortState[]);

function createHarness(initialSort: SortState[] = []) {
  let sort = initialSort;
  const setError = jest.fn();
  const setSort = jest.fn((update: SortUpdater) => {
    sort = typeof update === 'function' ? update(sort) : update;
  });

  const { handleColumnSort } = useNetworkSort({
    setSort: setSort as unknown as React.Dispatch<React.SetStateAction<SortState[]>>,
    setError,
    sortMap: {
      ssid: 'ssid',
      bssid: 'bssid',
      observations: 'observations',
    },
    columnConfig: {
      ssid: { sortable: true },
      bssid: { sortable: true },
      observations: { sortable: true },
      manufacturer: { sortable: true },
      signal: { sortable: false },
    },
  });

  return {
    handleColumnSort,
    setSort,
    setError,
    getSort: () => sort,
  };
}

describe('useNetworkSort', () => {
  it('maps every sortable table column to a server sort key', () => {
    const sortableColumns = Object.entries(NETWORK_COLUMNS)
      .filter(([, config]) => config.sortable)
      .map(([column]) => column);

    for (const column of sortableColumns) {
      expect(API_SORT_MAP[column as keyof typeof API_SORT_MAP]).toBeTruthy();
    }
  });

  it('starts a plain click on a mapped sortable column at ascending', () => {
    const harness = createHarness();

    harness.handleColumnSort('ssid', false);

    expect(harness.getSort()).toEqual([{ column: 'ssid', direction: 'asc' }]);
    expect(harness.setError).not.toHaveBeenCalled();
  });

  it('toggles the same column from ascending to descending on a second plain click', () => {
    const harness = createHarness([{ column: 'ssid', direction: 'asc' }]);

    harness.handleColumnSort('ssid', false);

    expect(harness.getSort()).toEqual([{ column: 'ssid', direction: 'desc' }]);
  });

  it('replaces the current sort when a different column is clicked without shift', () => {
    const harness = createHarness([{ column: 'ssid', direction: 'desc' }]);

    harness.handleColumnSort('bssid', false);

    expect(harness.getSort()).toEqual([{ column: 'bssid', direction: 'asc' }]);
  });

  it('appends a new column as ascending on shift-click', () => {
    const harness = createHarness([{ column: 'ssid', direction: 'desc' }]);

    harness.handleColumnSort('observations', true);

    expect(harness.getSort()).toEqual([
      { column: 'ssid', direction: 'desc' },
      { column: 'observations', direction: 'asc' },
    ]);
  });

  it('toggles an existing multi-sort column in place on shift-click', () => {
    const harness = createHarness([
      { column: 'ssid', direction: 'asc' },
      { column: 'bssid', direction: 'asc' },
    ]);

    harness.handleColumnSort('ssid', true);

    expect(harness.getSort()).toEqual([
      { column: 'ssid', direction: 'desc' },
      { column: 'bssid', direction: 'asc' },
    ]);
  });

  it('ignores columns that are missing or not sortable', () => {
    const harness = createHarness([{ column: 'ssid', direction: 'asc' }]);

    harness.handleColumnSort('signal', false);
    harness.handleColumnSort('threat_score', false);

    expect(harness.setSort).not.toHaveBeenCalled();
    expect(harness.setError).not.toHaveBeenCalled();
    expect(harness.getSort()).toEqual([{ column: 'ssid', direction: 'asc' }]);
  });

  it('sets an error when a sortable column is missing from the sort map', () => {
    const harness = createHarness();

    harness.handleColumnSort('manufacturer', false);

    expect(harness.setError).toHaveBeenCalledWith('Sort not supported for manufacturer');
    expect(harness.setSort).not.toHaveBeenCalled();
    expect(harness.getSort()).toEqual([]);
  });
});
