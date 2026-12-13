import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.join(root, 'worker');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const run = (command, args, options = {}) => { console.log(`\n> ${command} ${args.join(' ')}`); return execFileSync(command, args, { cwd: workerDir, stdio: 'inherit', ...options }); };
const ask = async (question, fallback = '') => (await rl.question(`${question}${fallback ? ` [${fallback}]` : ''}: `)).trim() || fallback;
try {
  console.log('الحمد برنت — إعداد Cloudflare الرسمي');
  run('npx', ['wrangler', '--version']);
  const login = await ask('هل سجلت الدخول لحساب Cloudflare المملوك لك؟ (y/n)', 'n');
  if (login.toLowerCase() !== 'y') run('npx', ['wrangler', 'login']);
  const databaseName = await ask('اسم قاعدة D1', 'alhamd_print_orders');
  let databaseId = '';
  const existing = await ask('إذا كان لديك Database ID موجودًا أدخله، أو اتركه فارغًا لإنشاء قاعدة', '');
  if (existing) databaseId = existing;
  else {
    const output = execFileSync('npx', ['wrangler', 'd1', 'create', databaseName], { cwd: workerDir, encoding: 'utf8' });
    databaseId = output.match(/database_id\s*=\s*["']?([a-f0-9-]+)/i)?.[1] ?? '';
    if (!databaseId) throw new Error('لم يتم العثور على Database ID في ناتج Wrangler. انسخه يدويًا إلى wrangler.toml.');
  }
  const configPath = path.join(workerDir, 'wrangler.toml');
  let config = readFileSync(configPath, 'utf8');
  config = config.replace(/database_name\s*=\s*"[^"]*"/, `database_name = "${databaseName}"`).replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${databaseId}"`);
  writeFileSync(configPath, config);
  run('npx', ['wrangler', 'd1', 'migrations', 'apply', databaseName, '--remote']);
  const desktopKey = await ask('Desktop Key (اتركه فارغًا لتوليد مفتاح عشوائي)', randomBytes(32).toString('hex'));
  const phoneKey = await ask('Phone Key مختلف (اتركه فارغًا لتوليد مفتاح عشوائي)', randomBytes(32).toString('hex'));
  if (desktopKey === phoneKey) throw new Error('يجب أن يكون مفتاح الهاتف مختلفًا عن مفتاح الكمبيوتر');
  for (const [name, value] of [['DESKTOP_KEY', desktopKey], ['PHONE_KEY', phoneKey]]) {
    execFileSync('npx', ['wrangler', 'secret', 'put', name], { cwd: workerDir, input: `${value}\n`, stdio: ['pipe', 'inherit', 'inherit'] });
  }
  run('npx', ['wrangler', 'deploy']);
  console.log('\nتم النشر. انسخ رابط workers.dev الظاهر أعلاه إلى إعدادات الاتصال في البرنامج.');
  console.log('لا ترسل مفاتيحك إلى Git أو الواجهة الأمامية. للتحديث استخدم Update-Cloudflare.cmd.');
} catch (error) {
  console.error(`\nتوقف الإعداد: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally { await rl.close(); }
