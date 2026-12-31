import {
  buildMetricsMarkdown,
  extractLocTable,
  locTableChanged,
} from '../../../scripts/generate-loc-metrics';

const PRETTIER_TABLE = `| Language   |    files |    blank |  comment |     code |
| :--------- | -------: | -------: | -------: | -------: |
| SQL        |      365 |     4645 |     6393 |   416639 |
| TypeScript |     1657 |    28878 |    10040 |   221749 |
| JavaScript |       32 |      488 |      241 |     3939 |
| CSS        |        1 |       47 |       27 |      276 |
| --------   | -------- | -------- | -------- | -------- |
| SUM:       |     2055 |    34058 |    16701 |   642603 |`;

const COMPACT_TABLE = `Language|files|blank|comment|code
:-------|-------:|-------:|-------:|-------:
SQL|365|4645|6393|416639
TypeScript|1657|28878|10040|221749
JavaScript|32|488|241|3939
CSS|1|47|27|276
--------|--------|--------|--------|--------
SUM:|2055|34058|16701|642603`;

const NORMALIZED_TABLE = `SQL|365|4645|6393|416639
TypeScript|1657|28878|10040|221749
JavaScript|32|488|241|3939
CSS|1|47|27|276
SUM:|2055|34058|16701|642603`;

function sampleMetrics(
  stamp: string,
  timing: string,
  table = PRETTIER_TABLE,
  compact = false
): string {
  const clocHeader = compact
    ? `cloc|github.com/AlDanial/cloc v 1.96 ${timing}\n--- | ---`
    : `| cloc | github.com/AlDanial/cloc v 1.96 ${timing} |\n| ---- | -------------------------------------------------------------------------- |`;

  return `# LOC Metrics
_Generated: ${stamp} | SHA: abcdef12_

${clocHeader}

${table}
`;
}

describe('scripts/generate-loc-metrics.js', () => {
  it('extracts the language-count table and ignores timestamp, SHA, and cloc timing', () => {
    const markdown = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)'
    );

    expect(extractLocTable(markdown)).toBe(NORMALIZED_TABLE);
  });

  it('treats compact cloc markdown and Prettier padding as the same LOC table', () => {
    const prettier = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)'
    );
    const compact = sampleMetrics(
      'Wed Dec 30 11:01:02 PM EST 2026',
      'T=9.01 s (100.0 files/s, 200.0 lines/s)',
      COMPACT_TABLE,
      true
    );

    expect(extractLocTable(compact)).toBe(NORMALIZED_TABLE);
    expect(locTableChanged(prettier, compact)).toBe(false);
  });

  it('treats timestamp, SHA, and cloc timing drift as an unchanged LOC table', () => {
    const existing = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)'
    );
    const next = sampleMetrics(
      'Wed Dec 30 11:01:02 PM EST 2026',
      'T=9.01 s (100.0 files/s, 200.0 lines/s)'
    );

    expect(locTableChanged(existing, next)).toBe(false);
  });

  it('detects a language-count change', () => {
    const existing = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)'
    );
    const next = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)',
      PRETTIER_TABLE.replace('221749', '221750')
    );

    expect(locTableChanged(existing, next)).toBe(true);
  });

  it('treats a missing existing table as a change', () => {
    const next = sampleMetrics(
      'Wed Dec 30 10:45:47 PM EST 2026',
      'T=5.27 s (390.0 files/s, 131594.9 lines/s)'
    );

    expect(locTableChanged('', next)).toBe(true);
  });

  it('builds the existing metrics header format', () => {
    const markdown = buildMetricsMarkdown({
      generatedAt: 'Wed Dec 30 10:45:47 PM EST 2026',
      sha: '5e3f0bf2',
      clocMarkdown: `| cloc | github.com/AlDanial/cloc v 1.96 T=5.27 s |\n\n${PRETTIER_TABLE}\n`,
    });

    expect(
      markdown.startsWith(
        '# LOC Metrics\n_Generated: Wed Dec 30 10:45:47 PM EST 2026 | SHA: 5e3f0bf2_\n\n'
      )
    ).toBe(true);
    expect(extractLocTable(markdown)).toBe(NORMALIZED_TABLE);
  });
});
