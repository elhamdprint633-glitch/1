# المعمارية

## تدفق العملية

1. تنشئ الشاشة إجراء مجال typed (`AppAction`) وليس تعديلًا مباشرًا في رصيد العرض.
2. يتحقق `appReducer` من العميل/المورد/الصنف والكمية والحالة ومفتاح منع التكرار.
3. تُنشأ التغييرات المترابطة في نسخة واحدة من الحالة: مستند + حركة مخزون + حركة خزينة + أمر شغل + Audit + Notification.
4. يحفظ `AppStore` الحالة بعد نجاح الإجراء:
   - Tauri: `invoke('save_state')` → Rust Transaction → SQLite.
   - Browser preview: SQLite WASM Transaction → تصدير قاعدة البيانات محليًا.
5. تقرأ المحددات (`selectors`) الأرصدة والتقارير من المستندات والحركات، وليس من أرقام مستقلة قابلة للتعارض.

## قواعد الربط

كل كيان له `id` ثابت. الروابط تستخدم `recordType` و`recordId` و`referenceType` و`referenceId`، ولا تعتمد على الاسم أو المبلغ أو التاريخ. `App.openRecord` هو المسار الموحد للبحث والإشعارات وكشوف الحسابات والبطاقات.

## الأموال والكميات

- واجهة TypeScript تقرب إلى منزلتين عند حدود الحساب باستخدام `roundMoney` و`toPiasters`.
- مخطط Rust/SQLite يخزن `*_piasters` كأعداد صحيحة و`*_milli` للكميات.
- لا يستخدم التطبيق `eval` للتعبيرات الرقمية؛ يوجد parser محدود للأرقام والعمليات والأقواس.

## Tauri

- `DbState::open`: مسار بيانات التطبيق، WAL، Foreign Keys، busy timeout، migrations.
- `record_payment`: Transaction مع فحص الحالة والمتبقي و`idempotency_key` الفريد.
- `post_invoice`: Transaction مع تحديث شرطي للرصيد يمنع الرصيد السالب، ثم حركة مخزون وAudit.
- `database_health`: `PRAGMA integrity_check` و`journal_mode`.
- `set_pin`/`verify_pin`: Argon2 في الخلفية.
- Single Instance وWindow State وOpener بصلاحيات Capabilities محددة.

## Cloudflare

Worker مستقل عن التطبيق. D1 يحتفظ بالطلبات الخارجية، والتطبيق يستوردها بمعرف `externalId` ويتجاهل المكرر. مفاتيح Desktop وPhone منفصلة. البوابة لا تعتمد على تشغيل الكمبيوتر.
