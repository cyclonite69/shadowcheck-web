import { parseCsvRecords } from '../../scripts/forensic/csvRecords';

describe('parseCsvRecords', () => {
  test('splits unquoted fields and skips empty lines', () => {
    expect(parseCsvRecords('a,b,c\n\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  test('preserves quoted commas, escaped quotes, and quoted newlines', () => {
    const csv = 'rule,note\n"Custom, matched rule","He said ""ok""\nand left"\n';

    expect(parseCsvRecords(csv)).toEqual([
      ['rule', 'note'],
      ['Custom, matched rule', 'He said "ok"\nand left'],
    ]);
  });

  test('treats CRLF as a single record terminator', () => {
    expect(parseCsvRecords('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('keeps a final record that has no trailing newline', () => {
    expect(parseCsvRecords('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('rejects an unterminated quoted field', () => {
    expect(() => parseCsvRecords('a,"unterminated')).toThrow('unterminated quoted field');
  });
});
