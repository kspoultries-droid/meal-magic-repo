export function cashAmount(value: string): number | null {
 if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
 const amount=Number(value);
 return Number.isFinite(amount)&&amount>0?amount:null;
}
export function cashCapacity(position: {cash_limit?: number|null;outstanding?:number;reserved?:number}) {
 const outstanding=Number(position.outstanding||0),reserved=Number(position.reserved||0);
 const limit=position.cash_limit==null?null:Number(position.cash_limit);
 return {outstanding,reserved,limit,remaining:limit==null?null:Math.max(0,limit-outstanding-reserved),blocked:limit!=null&&outstanding+reserved>=limit};
}
