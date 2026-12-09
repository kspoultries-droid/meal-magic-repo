import { expect, it } from 'vitest';
import { validateRestaurantSettings, type RestaurantSettingsDraft } from './restaurantSettingsDraft';
const draft: RestaurantSettingsDraft = { description:'',opening_time:'11:00',closing_time:'01:00',delivery_time:'',delivery_mode:'platform',pays_delivery_fee:false,auto_print:false,ntn:'',tax_percent:'0',minimum_order:'200',free_delivery_above:'' };
it('allows an overnight restaurant schedule',()=>expect(validateRestaurantSettings(draft)).toBeNull());
it('rejects invalid times without truncating them',()=>expect(validateRestaurantSettings({...draft,opening_time:'25:00'})).toBe('time'));
it('rejects equal opening and closing times',()=>expect(validateRestaurantSettings({...draft,closing_time:'11:00'})).toBe('time'));
it('preserves the existing delivery modes',()=>{ for(const delivery_mode of ['platform','self','both']) expect(validateRestaurantSettings({...draft,delivery_mode})).toBeNull(); expect(validateRestaurantSettings({...draft,delivery_mode:'anything'})).toBe('mode'); });
it('preserves the existing 0–30 tax range',()=>{ expect(validateRestaurantSettings({...draft,tax_percent:'30'})).toBeNull();expect(validateRestaurantSettings({...draft,tax_percent:'31'})).toBe('tax');expect(validateRestaurantSettings({...draft,tax_percent:'-1'})).toBe('tax'); });
it('rejects a minimum order above Rs 5000',()=>{ expect(validateRestaurantSettings({...draft,minimum_order:'5001'})).toBe('minimum'); });
