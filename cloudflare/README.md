# Cloudflare — الحمد برنت

هذا المشروع مستقل عن التطبيق المكتبي ويحتوي على:

- `worker`: Worker API مع D1 للطلبات والكتالوج والموافقات والأجهزة.
- `portal`: واجهة عميل ثابتة قابلة للنشر على Cloudflare Pages.
- `migrations`: مخطط D1، ولا يمس بيانات SQLite المحلية.

## الإعداد الأولي على Windows

1. ثبّت Node.js وWrangler على جهاز الإعداد فقط (ليس مطلوبًا لتشغيل البرنامج المكتبي).
2. شغّل `Start-Cloudflare-Setup.cmd`.
3. سجّل الدخول عبر `wrangler login` إلى حسابك أنت.
4. أدخل Database ID موجودًا أو دع الأداة تنشئ قاعدة D1.
5. أنشئ مفتاحين مختلفين: `DESKTOP_KEY` و`PHONE_KEY`. لا تضعهما في Git أو الواجهة.
6. انسخ رابط `workers.dev` إلى إعدادات Cloudflare في التطبيق، ومرّر Desktop Key إلى طبقة Tauri الآمنة.

## النشر والتحديث

- تحديث Worker فقط: `Update-Cloudflare.cmd` أو `npx wrangler deploy` من `worker`.
- تطبيق migrations عند الحاجة: `npx wrangler d1 migrations apply alhamd_print_orders --remote`.
- نشر البوابة: ارفع مجلد `portal` إلى Pages، واضبط `PORTAL_API_BASE` على رابط Worker عند اختلاف النطاق.

## حدود الخدمة

- الطلب يحفظ في D1 حتى لو كان الكمبيوتر مغلقًا، ويستورده البرنامج لاحقًا مع `externalId` لمنع التكرار.
- إشعارات الهاتف في هذا الإصدار **Polling** وليست Push حقيقية. لا يوجد ادعاء بوصول فوري؛ يلزم FCM لإشعارات Push.
- Quick Tunnel مؤقت وليس بديلًا عن Worker/D1 الدائمين.
- لا تضع مفاتيح Cloudflare أو Desktop/Phone في ملفات الواجهة أو النسخ الاحتياطية.
