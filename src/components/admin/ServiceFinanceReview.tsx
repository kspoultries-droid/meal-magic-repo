import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { serviceFinanceReview } from '@/lib/serviceFinanceReview';
import { tr } from '@/lib/i18n/tr';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
const SIZE=25;
export default function ServiceFinanceReview() {
 const [params,setParams]=useSearchParams();
 const page=Math.max(1,Math.floor(Number(params.get('serviceFinancePage'))||1));
 const query=useQuery({queryKey:['service-finance-review',page],queryFn:async()=>{
  const result=await supabase.from('service_bookings').select('id,total_amount,status,inspection_fee_amount,inspection_bill_credit,inspection_collected_at,inspection_refunded_at,services(name)',{count:'exact'}).eq('status','completed').order('created_at',{ascending:false}).order('id').range((page-1)*SIZE,page*SIZE-1);
  if(result.error)throw result.error;
  const rows=result.data||[];const ids=rows.map(b=>b.id);
  if(!ids.length)return {rows:[],count:result.count||0};
  const [payments,commissions]=await Promise.all([
   supabase.from('payments').select('order_id,amount,amount_refunded,status,captured_at').eq('order_kind','service').in('order_id',ids),
   supabase.from('platform_commissions').select('order_id,commission').eq('order_kind','service').in('order_id',ids),
  ]);
  if(payments.error)throw payments.error;if(commissions.error)throw commissions.error;
  return {count:result.count||0,rows:rows.map(b=>({...b,review:serviceFinanceReview(b,(payments.data||[]).filter(p=>p.order_id===b.id),(commissions.data||[]).filter(c=>c.order_id===b.id))}))};
 }});
 const change=(next:number)=>setParams(prev=>{const p=new URLSearchParams(prev);p.set('serviceFinancePage',String(next));return p;});
 return <Card><CardHeader><CardTitle>{tr('Service collection review','سروس وصولی کا جائزہ')}</CardTitle></CardHeader><CardContent className="space-y-3">
  <p className="text-sm text-muted-foreground">{tr('Completed work is not proof of payment. Recorded commission is accrued, not collected revenue or permission to pay a provider. Inspection fees remain held separately. This completed-work ledger is read-only and does not collect or transfer money.','کام مکمل ہونا ادائیگی کا ثبوت نہیں۔ درج کمیشن حسابی ہے، وصول شدہ آمدنی یا کاریگر کو ادائیگی کی اجازت نہیں۔ معائنہ فیس الگ امانت ہے۔ مکمل کام کا یہ ریکارڈ صرف پڑھنے کے لیے ہے، رقم وصول یا منتقل نہیں کرتا۔')}</p>
  <Button variant="outline" onClick={()=>void query.refetch()} disabled={query.isFetching}>{tr('Refresh collection review','وصولی کا جائزہ تازہ کریں')}</Button>
  {query.isLoading&&<p>{tr('Loading...','لوڈ ہو رہا ہے...')}</p>}
  {query.error&&<p role="alert">{tr('Collection records could not refresh. Retry; no money has changed.','وصولی کے ریکارڈ تازہ نہیں ہوئے۔ دوبارہ کوشش کریں؛ رقم میں تبدیلی نہیں ہوئی۔')}</p>}
  {query.data?.rows.map(b=><section key={b.id} aria-label={`#${b.id.slice(0,8)}`} className="rounded-lg border p-3 space-y-2">
   <div className="flex flex-wrap justify-between gap-2"><b><bdi>{b.services?.name||b.id.slice(0,8)}</bdi></b><Link className="text-sm text-primary underline" to={`/order-tracking/${b.id}?type=service`}>{tr('Booking details','بکنگ کی تفصیل')}</Link></div>
   <dl className="grid grid-cols-2 gap-2 text-xs">{[
    [tr('Booked bill','بکنگ کا بل'),Number(b.total_amount)],
    [tr('Expected remaining payment','باقی ادائیگی کا حساب'),b.review.expectedPayment],
    [tr('Recorded net capture','درج خالص وصولی'),b.review.captured],
    [tr('Held inspection fee','معائنہ کی امانت'),b.review.heldInspection],
    [tr('Accrued commission','درج حسابی کمیشن'),b.review.accruedCommission],
   ].map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-bold">Rs {value}</dd></div>)}</dl>
   {b.review.needsReview&&<p className="text-xs font-bold text-warning">{tr('Payment record needs finance review','ادائیگی کے ریکارڈ کی مالی جانچ ضروری ہے')}</p>}
  </section>)}
  {query.data&&!query.data.rows.length&&<p>{tr('No completed service bookings on this page','اس صفحے پر کوئی مکمل سروس بکنگ نہیں')}</p>}
  <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={page===1||query.isFetching} onClick={()=>change(page-1)}>{tr('Previous','پچھلا')}</Button><span className="text-xs">{page} / {Math.max(1,Math.ceil((query.data?.count||0)/SIZE))}</span><Button variant="outline" disabled={!query.data||page*SIZE>=query.data.count||query.isFetching} onClick={()=>change(page+1)}>{tr('Next','اگلا')}</Button></div>
 </CardContent></Card>;
}
