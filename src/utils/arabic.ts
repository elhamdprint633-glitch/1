const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
function underThousand(value: number): string {
  const parts: string[] = [];
  const h = Math.floor(value / 100);
  const rest = value % 100;
  if (h) parts.push(hundreds[h]);
  if (rest < 20) { if (rest) parts.push(ones[rest]); }
  else {
    const unit = rest % 10;
    const ten = Math.floor(rest / 10);
    if (unit) parts.push(ones[unit]);
    parts.push(tens[ten]);
  }
  return parts.join(' و');
}
export function amountInWords(value: number, currency = 'جنيه مصري'): string {
  const amount = Math.max(0, Math.round(value * 100) / 100);
  let integer = Math.floor(amount);
  const fraction = Math.round((amount - integer) * 100);
  if (integer === 0 && fraction === 0) return `صفر ${currency}`;
  const groups: string[] = [];
  const scales = ['', 'ألف', 'مليون', 'مليار'];
  let scale = 0;
  while (integer > 0 && scale < scales.length) {
    const group = integer % 1000;
    if (group) groups.unshift(`${underThousand(group)}${scale ? ` ${scales[scale]}` : ''}`);
    integer = Math.floor(integer / 1000);
    scale += 1;
  }
  const main = groups.length ? `${groups.join(' و')} ${currency}` : '';
  const sub = fraction ? `${underThousand(fraction)} قرشًا` : '';
  return [main, sub].filter(Boolean).join(' و') + ' فقط لا غير';
}
