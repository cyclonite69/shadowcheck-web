import { test, expect, type Page, type Response } from '@playwright/test';

// UI header-click coverage for Geospatial Explorer sorting.
// These tests assert the click → request → indicator path. They do not
// require seed_sorting_test_data_v2.sql and do not assert exact row order.

const SORT_HEADER_TITLE = 'Click to sort (Shift+click for multi-sort)';

function isFilteredNetworksResponse(response: Response): boolean {
  const url = response.url();
  return (
    url.includes('/v2/networks/filtered') &&
    !url.includes('/matched-media') &&
    !url.includes('/unmatched-media') &&
    response.status() === 200
  );
}

function filteredSortParams(response: Response): { sort: string | null; order: string | null } {
  const params = new URL(response.url()).searchParams;
  return {
    sort: params.get('sort'),
    order: params.get('order'),
  };
}

function sortableHeader(page: Page, label: string) {
  return page.locator(`div[title="${SORT_HEADER_TITLE}"]`).filter({
    has: page.getByText(label, { exact: true }),
  });
}

async function openGeospatialExplorer(page: Page): Promise<void> {
  await page.goto('/geospatial-explorer');
  await expect(page).toHaveTitle(/ShadowCheck/i);
  await page.waitForResponse(isFilteredNetworksResponse, { timeout: 15000 });
  await expect(page.locator('[role="row"]').first()).toBeVisible({ timeout: 10000 });
  await expect(sortableHeader(page, 'SSID')).toBeVisible({ timeout: 10000 });
}

async function clickHeaderAndWaitForSort(
  page: Page,
  label: string,
  expectedSort: string,
  expectedOrder: string,
  modifiers: Array<'Shift'> = []
): Promise<void> {
  const responsePromise = page.waitForResponse(
    (response) => {
      if (!isFilteredNetworksResponse(response)) {
        return false;
      }
      const { sort, order } = filteredSortParams(response);
      return sort === expectedSort && order === expectedOrder;
    },
    { timeout: 15000 }
  );

  await sortableHeader(page, label).click({ modifiers });
  await responsePromise;
}

test.describe('Geospatial Explorer UI header sorting', () => {
  test.beforeEach(async ({ page }) => {
    await openGeospatialExplorer(page);
  });

  test('plain SSID header click sorts ascending and shows the ascending indicator', async ({
    page,
  }) => {
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'ASC');

    const ssidHeader = sortableHeader(page, 'SSID');
    await expect(ssidHeader).toContainText('↑');
    await expect(ssidHeader).not.toContainText('↓');
  });

  test('second plain SSID header click toggles to descending', async ({ page }) => {
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'ASC');
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'DESC');

    const ssidHeader = sortableHeader(page, 'SSID');
    await expect(ssidHeader).toContainText('↓');
    await expect(ssidHeader).not.toContainText('↑');
  });

  test('plain click on another header replaces the current sort', async ({ page }) => {
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'ASC');
    await clickHeaderAndWaitForSort(page, 'BSSID', 'bssid', 'ASC');

    await expect(sortableHeader(page, 'BSSID')).toContainText('↑');
    await expect(sortableHeader(page, 'SSID')).not.toContainText('↑');
    await expect(sortableHeader(page, 'SSID')).not.toContainText('↓');
  });

  test('shift-click appends Observations as a second ascending sort', async ({ page }) => {
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'ASC');
    await clickHeaderAndWaitForSort(page, 'SSID', 'ssid', 'DESC');
    await clickHeaderAndWaitForSort(page, 'Observations', 'ssid,observations', 'DESC,ASC', [
      'Shift',
    ]);

    const ssidHeader = sortableHeader(page, 'SSID');
    const observationsHeader = sortableHeader(page, 'Observations');
    await expect(ssidHeader).toContainText('↓');
    await expect(ssidHeader).toContainText('1');
    await expect(observationsHeader).toContainText('↑');
    await expect(observationsHeader).toContainText('2');
  });
});
