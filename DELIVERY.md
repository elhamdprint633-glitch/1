# تسليم الحمد برنت

## التشغيل الآن

المعاينة تعمل على منفذ `5173` من خلال أمر:

```bash
npm run dev -- --host 0.0.0.0
```

لإعادة التشغيل على جهاز آخر:

```bash
npm ci
npm run dev
```

## الأرشيف

`alhamd-print-erp.zip` يحتوي على المصدر والوثائق وملفات Tauri وCloudflare ونسخة `dist` المبنية، دون `node_modules` أو أسرار.

## نتائج التحقق

- TypeScript Strict: ناجح.
- Cloudflare Worker TypeScript: ناجح.
- Vitest: 11/11 اختبارًا ناجحًا.
- Vite Production Build: ناجح.
- SQLite migrations وD1 migrations: صالحة للتنفيذ.
- `npm audit --omit=dev`: 0 ثغرات إنتاجية.

## الوثائق

- `README.md`: التشغيل والوحدات والبنية.
- `docs/USER-GUIDE.md`: بدء الاستخدام.
- `docs/ACCOUNTING.md`: قواعد الأرصدة والمخزون والخزينة.
- `docs/WINDOWS-BUILD.md`: إنشاء مثبت Windows على جهاز Windows مجهز.
- `docs/GITHUB-BUILD.md`: بناء المثبت ورفعه من GitHub Actions.
- `docs/TESTING.md`: النتائج وقائمة اختبارات القبول.
- `docs/STATUS.md`: المنفذ وما يحتاج بيئة Windows أو استكمالًا.
- `cloudflare/README.md`: إعداد Worker وD1 والبوابة.

## ملاحظة التوزيع

لم يتم إنشاء Windows Installer في بيئة Linux الحالية، ولم ينجح Cargo check بسبب toolchain القديم. لا يوجد ادعاء بوجود مثبت أو اختبار Windows نهائي. استخدم `npm run tauri build` على Windows مع Rust 1.85+ وVisual Studio Build Tools، ثم نفّذ قائمة القبول قبل الاستخدام اليومي الحقيقي.
