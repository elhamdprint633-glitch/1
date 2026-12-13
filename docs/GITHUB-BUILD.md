# بناء مثبت Windows على GitHub

المشروع يتضمن Workflow جاهزًا في:

```text
.github/workflows/windows-installer.yml
```

يقوم بتشغيل Windows x64 على `windows-latest`، وتثبيت Node وRust، وتشغيل الفحوص والاختبارات، ثم بناء NSIS وMSI ورفع الملفات.

## 1. رفع المشروع إلى GitHub

أنشئ مستودعًا جديدًا على GitHub، ثم من مجلد المشروع:

```powershell
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git branch -M main
git push -u origin main
```

استبدل `USERNAME` و`REPOSITORY` بقيم حسابك. لا ترفع ملفات `.env` أو `.dev.vars` أو مفاتيح Cloudflare.

إذا كان `origin` موجودًا بالفعل:

```powershell
git remote set-url origin https://github.com/USERNAME/REPOSITORY.git
git push -u origin main
```

## 2. التشغيل اليدوي من GitHub

1. افتح المستودع على GitHub.
2. افتح تبويب **Actions**.
3. اختر **Windows Installer**.
4. اضغط **Run workflow**.
5. اختر الفرع `main` ثم اضغط **Run workflow** مرة أخرى.
6. افتح تشغيل Workflow وانتظر انتهاء خطوات الفحص والبناء.

بعد النجاح افتح قسم **Artifacts** أسفل صفحة التشغيل، وحمّل الحزمة التي اسمها يبدأ بـ:

```text
alhamd-print-windows-
```

تحتوي الحزمة على:

- ملف تشغيل التطبيق `alhamd-print-erp.exe`.
- مثبت NSIS بامتداد `.exe`.
- مثبت MSI بامتداد `.msi`.

تبقى Artifacts لمدة 14 يومًا حسب إعداد Workflow.

## 3. إنشاء Release تلقائي

الـ Workflow يعمل أيضًا عند إرسال Tag يبدأ بـ `v`:

```powershell
git tag v0.1.0
git push origin v0.1.0
```

بعد نجاح البناء سيُنشأ GitHub Release تلقائيًا، وتُرفق ملفات NSIS وMSI به. لإصدار جديد عدّل رقم الإصدار في:

- `package.json`
- `src-tauri/Cargo.toml`
- `src-tauri/tauri.conf.json`

ثم أنشئ Tag جديدًا، مثل `v0.2.0`.

## 4. ما الذي يحدث داخل Workflow؟

```text
Checkout
  ↓
Node.js 22 + Rust stable MSVC
  ↓
npm ci
  ↓
TypeScript + 11 domain tests + Worker check
  ↓
npm run tauri build
  ↓
Upload Artifacts
  ↓
Create Release عند وجود Tag
```

لا يحتاج البناء إلى Cloudflare أو إلى أسرار خارجية؛ قاعدة SQLite والوظائف المحلية تعمل Offline. إعداد Cloudflare منفصل واختياري.

## 5. الصلاحيات والأسرار

الملف يستخدم `GITHUB_TOKEN` المدمج لإنشاء Release، مع:

```yaml
permissions:
  contents: write
```

لا تضع مفاتيح Cloudflare في Workflow. إذا أضفت نشر Worker لاحقًا، استخدم GitHub Secrets منفصلة مثل `CLOUDFLARE_API_TOKEN`، ولا تطبعها في السجلات.

## 6. التوقيع الرقمي وSmartScreen

البناء الحالي ينتج مثبتًا غير موقّع رقميًا. قد يعرض Windows SmartScreen تحذيرًا للمستخدمين. للتوزيع التجاري:

1. احصل على شهادة Code Signing مناسبة.
2. احفظها وكلمة مرورها في GitHub Secrets.
3. أضف خطوة توقيع ملفات المثبت باستخدام `signtool.exe` على Windows.
4. لا تضع الشهادة أو كلمة المرور في المستودع.

لا تستخدم شهادة أو بيانات توقيع وهمية.

## 7. استكشاف الأخطاء

- **فشل `npm ci`:** تأكد أن `package-lock.json` و`cloudflare/worker/package-lock.json` مرفوعان، ولا تعدّل `package.json` دون تحديث lockfile.
- **فشل Rust/MSVC:** افتح سجل خطوة Build؛ صورة `windows-latest` توفر MSVC، لكن يجب إبقاء Rust stable وtarget `x86_64-pc-windows-msvc`.
- **فشل `if-no-files-found`:** راجع سجل خطوة Tauri؛ لم يتم إنشاء الحزم، ولا يكفي وجود ملف التشغيل فقط.
- **فشل Release مع نجاح البناء:** راجع صلاحيات Actions في المستودع: Settings → Actions → General → Workflow permissions، واختر Read and write permissions.
- **إعادة تشغيل آمنة:** يمكن إعادة تشغيل Workflow؛ لا يعدّل قاعدة بيانات المستخدم ولا ينشر Cloudflare Worker.

للاختبار المحلي قبل رفع التغييرات:

```powershell
npm run check
npm test
npm run tauri build
```
