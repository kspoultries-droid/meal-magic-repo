import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { tr } from '@/lib/i18n/tr';
import { cashCapacity } from '@/lib/serviceCash';
import { Button } from '@/components/ui/button';
export default function ServiceCashSummary({providerId}:{providerId:string}) {
 const q=useQuery({queryKey:['service-cash-summary',providerId],queryFn:async()=>{const r=await supabase.rpc('get_service_cash_summary',{_provider_id:providerId});if(r.error)throw r.error;return r.data as any;}});
 const p=q.data&&cashCapacity(q.data);
 return <section className="rounded-lg border p-4 space-y-2" aria-label={tr('Cash capacity','کیش کی گنجائش')}><h2 className="font-bold">{tr('Cash capacity','کیش کی گنجائش')}</h2>
 {q.isLoading&&<p>{tr('Loading…','لوڈ ہو رہا ہے…')}</p>}{q.error&&<p role="alert">{tr('Cash records could not refresh','کیش ریکارڈ تازہ نہیں ہوا')}</p>}
 {p&&<><p>{tr('Confirmed cash custody','مصدقہ کیش تحویل')}: Rs {p.outstanding}</p><p>{tr('Active / unresolved bills','جاری / غیر واضح بل')}: Rs {p.reserved}</p><p>{tr('Cash limit','کیش کی حد')}: {p.limit==null?tr('Not activated','فعال نہیں'): `Rs ${p.limit}`}</p>{p.blocked&&<p className="text-destructive">{tr('New work requires confirmed remittance or bill reconciliation with EasyLife. Existing work may continue.','نئے کام کے لیے EasyLife کو رقم کی مصدقہ وصولی یا بل کا حساب واضح کرنا ضروری ہے۔ جاری کام مکمل کر سکتے ہیں۔')}</p>}</>}
 <p className="text-xs text-muted-foreground">{tr('A receipt or your remittance claim does not release capacity. This is custody tracking, not income or commission.','صرف رسید یا جمع کرانے کا دعویٰ حد بحال نہیں کرتا۔ یہ کیش کی تحویل ہے، آمدنی یا کمیشن نہیں۔')}</p>
 <Button variant="outline" disabled={q.isFetching} onClick={()=>void q.refetch()}>{tr('Refresh cash records','کیش ریکارڈ تازہ کریں')}</Button></section>;
}
