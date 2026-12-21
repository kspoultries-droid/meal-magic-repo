import { describe, expect, it } from 'vitest';
import { receiptAddress } from './receiptAddress';
import { receiptLines } from './receiptModel';

describe('receipt address formatting', () => {
  it('keeps Rahim Yar Khan once without administrative geocoder suffixes', () => {
    expect(receiptAddress('Abassia Town, Rahim Yar Khan, Rahim Yar Khan Tehsil, Rahim Yar Khan District, Bahawalpur Division, Punjab, 64200, Pakistan')).toBe('Abassia Town, Rahim Yar Khan');
  });
  it('preserves house numbers, street names and landmarks', () => {
    expect(receiptAddress('House 64200, Street 5, Near Bahawalpur Road, Rahim Yar Khan')).toBe('House 64200, Street 5, Near Bahawalpur Road, Rahim Yar Khan');
  });
  it('supports Urdu separators and district labels', () => {
    expect(receiptAddress('گھر 12، عباسیہ ٹاؤن، رحیم یار خان، ضلع رحیم یار خان، بہاولپور ڈویژن، پنجاب، 64200، پاکستان')).toBe('گھر 12, عباسیہ ٹاؤن, رحیم یار خان');
  });
  it('formats all bill types without changing stored delivery terms', () => {
    const order = { id: 'test', delivery_address: 'Abassia Town, Rahim Yar Khan, Rahim Yar Khan District, Punjab, 64200, Pakistan', delivery_lat: 28.4, delivery_lng: 70.3 };
    const before = { ...order };
    for (const service of ['food', 'shop', 'ration'] as const) {
      expect(receiptLines(order, 'bill', { service }).find(l => l.text.startsWith('ڈیلیوری پتہ:'))?.text).toBe('ڈیلیوری پتہ: Abassia Town, Rahim Yar Khan');
    }
    expect(order).toEqual(before);
  });
});