# زیادہ سے زیادہ قبل از لانچ جانچ — 2026-12-16

## اجازت اور دائرہ
صارف نے واضح کیا کہ پوری ایپ کے موجودہ ریکارڈ اور Rs 100,000 کی رسید آزمائشی ہیں۔ موجودہ Lovable Cloud پر مجاز checkout/restaurant/shop/rider/admin actions سے write testing کی گئی۔ نہ permissions کم کیں، نہ قیمت/ڈیلیوری guards بند کیے، نہ auth users میں ترمیم کی۔ صارف کا اپنا موجودہ multi-role اکاؤنٹ استعمال ہوا؛ الگ customer/rider identities کی آزادی یا حقیقی سفر کا دعویٰ نہیں۔

## خودکار ٹیسٹ
- Vitest: 117 suites / 578 tests پاس، تازہ frontend تبدیلیوں سمیت۔
- الگ عارضی PostgreSQL: 99 tests پاس: checkout limit 6، food minimum 8، wallet 8، referral 6، kitchen/rider 20، service inspection/pricing/refunds 35، provider cash/capacity 16۔
- Probe safety: 18 Python tests پاس (write manifest/integrity 14، read-probe safety 4)۔
- آخری build entry: build OK۔

## اصل براؤزر اور Cloud writes
| صورت | اصل نتیجہ |
|---|---|
| اپنے اکاؤنٹ کی پرانی زیرِجائزہ Rs 1,000 deposit | ایڈمن receipt review UI سے منظوری، بیلنس 0 → 1,000؛ نئی رسید upload نہیں آزمائی کیونکہ pending درخواست پہلے سے تھی |
| Food، بل Rs 780 | پوری رقم والیٹ، نقد 0؛ restaurant acceptance/readiness، rider offer/accept، arrival، swipe pickup، customer arrival، exact completion؛ payment captured، rider earning Rs 70 |
| Food، بل Rs 2,080 | والیٹ Rs 220 + نقد Rs 1,860؛ rider offer/card/collection یہی باقی رقم دکھاتے ہیں؛ پورا بل غلط cash field میں ڈالنے پر confirm swipe بند؛ exact Rs 1,860 completion کامیاب |
| Wallet بند | Food pending order Rs 2,080، wallet_paid 0؛ restaurant cancellation سے wallet نہیں بدلا |
| Wallet + accepted-order cancellation | Rs 220 کٹے، restaurant نے قبول کیا، admin نے وجہ کے ساتھ cancel کیا؛ ایک payment اور ایک refund، بیلنس واپس Rs 220، balanced hold/refund ledger |
| Grocery | Desi ghee، اصل final bill Rs 2,830؛ stock 25 → 24، sold_count 0 → 1؛ shop accept/packed/ready، rider offer/accept/physical stages/collection؛ delivered، cash journal Rs 2,830 |
| Bazar | Room Heater، بل Rs 4,580؛ stock 20 → 19، sold_count 0 → 1؛ shop/rider full lifecycle، delivered، cash journal Rs 4,580 |
| حقیقی concurrent checkout | 30 درخواستوں سے 2 distinct orders، 28 موجودہ limit rejections؛ persisted readback؛ دونوں نئے orders admin cancellation سے بند، history محفوظ |

کل 8 نئے order records: 4 delivered اور 4 cancelled۔ آخر میں active food اور shop cart orders دونوں 0۔ Grocery/Bazar پر wallet option نہیں: یہ موجودہ scope کا الگ نامکمل feature ہے، اس run میں نہیں بنایا۔

## مالیاتی readback
- Full wallet: customer_wallet_payable debit 780، order_wallet_held credit 780؛ delivery پر held debit 780، vendor payable 630، commission 70، delivery revenue 80؛ rider expense/payable 70۔ Cash journal میں 780 نقد نہیں بنے۔
- Split: held 220 release، rider_cash_in_hand صرف 1,860؛ vendor payable 1,800، commission 200، delivery revenue 80؛ rider earning 70۔ Rider wallet_balance میں صرف 1,860 اضافہ۔
- Grocery اور Bazar settlement groups بھی debit/credit imbalance 0۔
- پورے موجودہ ledger کا net 0، unbalanced transaction groups 0۔ Bank/vendor remittance کی حقیقی وصولی یا بیرونی transfer نہیں آزمائے۔

## براؤزر سویپ
22 routes × EN/UR × 1280×1800 / 411×820 = 88 checks پاس؛ final sweep میں uncaught runtime errors، failed observed app requests اور horizontal overflow 0۔ یہ route rendering/smoke coverage ہے، ہر route کے ہر action کی E2E certification نہیں۔

Routes: food home، grocery، Bazar، services، profile، cross-service orders، wallet، rider dashboard/payments/remit، restaurant dashboard، admin، operations، support، partner، install، reels، about/contact، delivered/cancelled food tracking، order confirmation۔ Cancelled-wallet tracking میں `+ Rs 220` اور cash row کی عدم موجودگی دونوں زبانوں/سائز میں جانچی گئی۔ مکمل active rider workflow desktop پر تھا؛ mobile sweep نے dashboard rendering جانچی۔

### GPS کی اہم حد
Headless Chromium کے repeated one-shot GPS callbacks نے fresh coordinates نہیں دیے؛ حقیقی location publisher کے ساتھ rider page پر one-shot callback کو صرف آزمائشی shop/home pin سے جواب دیا گیا۔ باقی تمام lifecycle writes اصل authorized server calls تھیں، کوئی order response stub نہیں تھا۔ اس سے physical travel، native background GPS، lock-screen updates یا Android hardware ثابت نہیں۔

## اصل اصلاحات
1. Checkout پر wallet منتخب ہونے کے باوجود “COD / Only option” نظر آتا تھا؛ اب wallet یا wallet + cash شناخت درست ہے۔ Confirmation بھی یہی فرق دکھاتا ہے۔
2. Cancelled food tracking/confirmation میں paid/cash collect دکھ رہا تھا؛ اب returned to wallet اور no cash due۔ تاریخی bill/wallet_paid نہیں بدلے۔
3. `admin_daily_trend` میں `commission` output variable/table column ambiguous تھا؛ qualified column migration 0140 سے درست، final 88-route sweep میں successful request۔
4. Existing `enforce_customer_order_limit` میں serialization نہیں تھی؛ سابق documented 13-success race کی وجہ readback سے برقرار ملی۔ Approved pending correction migration 0141 سے applied، 30 real requests میں صرف 2 کامیاب، الگ PostgreSQL regressions بھی پاس۔ موجودہ 2 local orders/10 Bazar packages کی پالیسی نہیں بدلی۔

## محدود سرور لوڈ
ایک authenticated identity، 5 tables کے چھوٹے id reads، ہر سطح پر 2 batches:

| بیک وقت reads | requests | errors | p95 ms | max ms |
|---|---:|---:|---:|---:|
| 5 | 10 | 0 | 343 | 343 |
| 10 | 20 | 0 | 600 | 600 |
| 20 | 40 | 0 | 1,065 | 1,067 |
| 30 | 60 | 0 | 1,680 | 1,723 |
| 50 | 100 | 0 | 2,658 | 2,752 |

230 requests، 0 failures۔ 50 reads کو 50 riders یا maximum delivery capacity نہ سمجھیں؛ diverse identities، indexes/data scale اور physical pilot الگ ہیں۔

## صفائی کی موجودہ حالت
**کوئی destructive cleanup یا مالیاتی reset نہیں ہوا۔** صارف نے scope میں کاروبار/مینو رکھنے کی تصدیق کی، مگر actual cleanup tool action declined ہوا۔ نئی منظوری کے بغیر دوبارہ deletion نہیں چلایا گیا۔ صرف اسی run کے 2 active race orders authorized cancellation سے بند کیے؛ history محفوظ۔

Preserve inventory: 31 profiles، 47 role rows، 8 restaurants، 178 dishes، 36 shops، 311 products، 355 catalog items، 4 cities، 33 services، 17 app settings، auth/OTP/passkeys، business media اور owner access۔

Cleanup inventory at final review: 46 food، 41 shop cart، 5 ration list، 3 service booking، 108 payment، 63 ledger transaction، 11 wallet transaction، 5 bank ledger، 3 rider remittance؛ related reviews/notifications/cases/events بھی dependent history ہیں۔ صرف balances صفر کرنا یا صرف orders حذف کرنا کافی نہیں۔ Shop inventory reservations، sold counts، financial journals اور cached balances ایک ساتھ reconcile ہوں؛ account/catalog/settings نہ چھوئیں۔ کھلی business relocation requests مفید onboarding evidence ہیں، انہیں غیر ضروری شکایت کی تاریخ سے الگ رکھنا چاہیے۔

Private order/receipt uploads کی exact paths دیکھی گئیں مگر delete نہیں کیں۔ Product-images کے list-orders/bills folders کو catalog/business media سے الگ target کرنا ہوگا؛ KYC/profile/reels/catalog photos حذف نہ ہوں۔

## باقی حقیقی انحصار
- Routing: provider نے پرانا `api.openrouteservice.org` پتہ 2026-11-24 کو ختم کیا؛ authenticated delivery-route 410 واپس دے رہا تھا، marker map/Google Maps fallback موجود۔ نئے سرکاری URL کی تصدیق ہوئی، مگر workspace connector base existing connections کی وجہ سے update نہیں ہو سکتا۔ New connector/connection یا owner-side delete/recreate درکار؛ current connection نہیں توڑا، key expose نہیں کی، direct-provider bypass نہیں کیا۔
- اصل Android پر SMS وصولی/resend/expiry/login، Google return/session، reset-email roundtrip، background GPS/push/lock screen، camera، signed APK updates اور حقیقی printer؛ browser simulation ان کا متبادل نہیں۔
- Merchant payment gateway، courier account/parcel events/settlement، independent supervisor/provider custody/collection/payout pilots اپنے accounts/hardware اور منظور شدہ operational terms کے محتاج۔
- Services ابتدائی launch میں Coming Soon/partner registration ہی رہے؛ انہیں testing کے نام پر activate نہیں کیا۔
- Multiple independent riders اور full dispatch write capacity ابھی معلوم نہیں۔

اس رپورٹ کا نتیجہ: بڑے اندرونی arithmetic/lifecycle flows اور ان کی اصل Cloud writes verified؛ پوری ایپ 100% operationally certified نہیں، اور صفائی ابھی انجام نہیں دی گئی۔
