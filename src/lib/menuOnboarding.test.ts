import { describe, expect, it } from 'vitest';
import { assertMenuBatch, menuConflicts, parseMenuRows, featuredSelection, type MenuSeed } from './menuOnboarding';
import { FOOD_MASTER_ITEMS } from './foodMasterCatalog';
import { validateMenuPages } from './menuPages';
const draft = (name = 'Chicken Biryani', unit = ''): MenuSeed => ({ name, unit, price: 350, category: 'Biryani & Rice', description: '' });
describe('restaurant onboarding rules', () => {
  it('rejects repeated scan entries with identical name/serving', () => expect(menuConflicts([draft(), draft(' chicken  biryani ')], [])).toEqual([null, 'draft']));
  it('blocks reimport of an existing serving without changing its price', () => {
    const row = { name: 'Chicken Biryani', variants: [{ id: 'base', label: 'Half', price: 300 }] };
    expect(menuConflicts([draft('Chicken Biryani', 'half')], [row])).toEqual(['existing']);
    expect(row.variants[0].price).toBe(300);
  });
  it('keeps different sizes separate', () => expect(menuConflicts([draft('Chicken Karahi', 'Half'), draft('Chicken Karahi', 'Full')], [])).toEqual([null, null]));
  it('checks all existing sizes not only the base variant', () => expect(menuConflicts([draft('Pizza', '12 inch')], [{ name: 'Pizza', variants: [{ id: 'base', label: '8 inch' }, { id: 'large', label: '12 inch' }] }])).toEqual(['existing']));
  it('never fuzzy merges different recipes', () => expect(menuConflicts([draft('Chicken Burger'), draft('Chicken Cheese Burger')], [])).toEqual([null, null]));
  it('enforces 150 restaurant rows including disabled dishes', () => {
    const existing = Array.from({ length: 149 }, (_, i) => ({ name: `Item ${i}` }));
    expect(() => assertMenuBatch([draft()], existing)).not.toThrow();
    expect(() => assertMenuBatch([draft(), draft('Naan')], existing)).toThrow('150');
  });
  it('requires each restaurant own positive price', () => {
    for (const price of [0, -1, NaN, Infinity]) expect(() => assertMenuBatch([{ ...draft(), price }], [])).toThrow();
  });
  it('does not drop invalid file rows without reporting their original line', () => expect(parseMenuRows([['name','price'],['Biryani','350'],['Naan','bad']])).toMatchObject({ items: [{name:'Biryani',price:350}], errors:[3] }));
  it('preserves serving/category/description from files', () => expect(parseMenuRows([['name','price','unit','category','description'],['Karahi','900','Half','Karahi','Chicken']]).items[0]).toEqual({ name:'Karahi',price:900,unit:'Half',category:'Karahi',description:'Chicken' }));
  it('rejects a file without required price header', () => expect(parseMenuRows([['name'],['Karahi']]).errors).toEqual([1]));
  it('allows 1 scan page and rejects 4 without discarding files', () => {
    const files = Array(4).fill({ size:1024,type:'image/jpeg' });
    expect(validateMenuPages(files.slice(0,1), 1)).toBeNull();
    expect(validateMenuPages(files, 1)).toBe('pages');
  });
  it('supplies at least 80 distinct names without preset prices or vendor images', () => {
    expect(FOOD_MASTER_ITEMS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(FOOD_MASTER_ITEMS.map(i=>i.name)).size).toBe(FOOD_MASTER_ITEMS.length);
    expect(FOOD_MASTER_ITEMS.some(i=>'price' in i || 'image_url' in i)).toBe(false);
  });
  it('requires a photo before starring a dish', () => expect(() => featuredSelection([], {id:'1'})).toThrow('photo'));
  it('keeps a maximum of 4 starred dishes', () => expect(() => featuredSelection(['1','2','3','4'], {id:'5',image_url:'real-photo'})).toThrow('limit'));
  it('allows un-starring after the image disappeared', () => expect(featuredSelection(['1'], {id:'1'})).toEqual([]));
});
