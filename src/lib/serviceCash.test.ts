import {describe,it,expect} from 'vitest';
import {cashAmount,cashCapacity} from './serviceCash';
describe('cash custody terms',()=>{
 it('does not activate an invented default limit',()=>expect(cashCapacity({outstanding:15000}).blocked).toBe(false));
 it('blocks at the limit including unresolved work',()=>expect(cashCapacity({cash_limit:10000,outstanding:6000,reserved:4000})).toMatchObject({blocked:true,remaining:0}));
 it('restores only received remittance capacity',()=>expect(cashCapacity({cash_limit:10000,outstanding:3000,reserved:4000})).toMatchObject({blocked:false,remaining:3000}));
 it('never labels unresolved bills as cash custody',()=>expect(cashCapacity({cash_limit:10000,outstanding:0,reserved:6000}).outstanding).toBe(0));
 it('requires positive exact currency input',()=>{for(const x of ['', '-1','0','NaN','Infinity','1e4','1.001'])expect(cashAmount(x)).toBeNull();expect(cashAmount('0.29')).toBe(.29);});
});
