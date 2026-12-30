import type { RunResult } from './protocol';

/** Python xatosining o'zbekcha izohi. Birinchi mos kelgani olinadi. */
const EXPLANATIONS: [RegExp, string][] = [
  [/was never closed/, 'qavs yopilmagan'],
  [/unmatched|does not match opening/, "qavslar mos emas (ortiqcha yoki noto'g'ri qavs)"],
  [/expected ':'/, "qator oxirida ':' yetishmayapti"],
  [/expected an indented block/, 'keyingi qator ichkariga (4 probel) surilishi kerak'],
  [/unexpected indent/, 'qator boshida ortiqcha probel bor'],
  [/unindent does not match|inconsistent use of tabs/, 'qator boshidagi probellar mos emas'],
  [/unterminated/, "qo'shtirnoq yopilmagan"],
  [/forgot a comma/, "vergul unutilgan bo'lishi mumkin"],
  [/meant '=='/, "solishtirish uchun '==' yoziladi"],
  [/^NameError: name '(.+?)'/, "'$1' degan nom topilmadi (yozilishini tekshiring)"],
  [/^AttributeError: '(.+?)' object has no attribute '(.+?)'/, "'$1' obyektida '$2' yo'q"],
  [/^AttributeError: type object '(.+?)' has no attribute '(.+?)'/, "'$1' klassida '$2' yo'q"],
  [/required positional|positional arguments? but/, 'argumentlar soni mos emas (self unutilmaganmi?)'],
  [/^(SyntaxError|IndentationError|TabError)/, 'yozilishida xato bor'],
];

export function explain(error: string): string {
  for (const [pattern, text] of EXPLANATIONS) {
    const match = pattern.exec(error);
    if (match) return text.replace(/\$(\d)/g, (_, n: string) => match[Number(n)] ?? '');
  }
  return error;
}

/** Qator oxiridagi probellar va oxirgi bo'sh qatorlar natijani o'zgartirmaydi. */
export const normalizeOutput = (text: string): string => text.replace(/[ \t]+$/gm, '').replace(/\n+$/, '');

export interface Lint {
  tone: 'idle' | 'busy' | 'bad' | 'warn' | 'ok';
  text: string;
  detail?: string;
  /** Muharrirda belgilanadigan qator, 1 dan */
  line?: number;
}

const withDetail = (lint: Lint, detail: string): Lint => detail && detail !== lint.text ? { ...lint, detail } : lint;

/** Namuna testning natijasi. Yakuniy baho emas: uni faqat server beradi. */
export function judge(result: RunResult, code: string, expected: string): Lint {
  const { error, output } = result;
  if (!error) {
    return normalizeOutput(output) === normalizeOutput(expected)
      ? { tone: 'ok', text: "Namuna testdan o'tdi", detail: 'Endi javobni yuboring' }
      : { tone: 'warn', text: "Kodda xato yo'q, lekin natija hali mos emas" };
  }
  const last = code.trimEnd().split('\n').length;
  // Blok ochilib, ichi yozilmagan: Python keyingi (hali yo'q) qatorni ko'rsatadi.
  const line = error.startsWith('IndentationError: expected') ? Math.min(result.line, last) : result.line;
  if (line > last) {
    // Xato tekshiruv kodida chiqdi: o'quvchi kodi buzuq emas, hali tugallanmagan.
    return withDetail({ tone: 'warn', text: `Hali tayyor emas: ${explain(error)}` }, error);
  }
  if (line >= 1) return withDetail({ tone: 'bad', text: `${line}-qatorda xato: ${explain(error)}`, line }, error);
  return { tone: 'bad', text: error };
}

const ORDINALS = ['Birinchi', 'Ikkinchi', 'Uchinchi', "To'rtinchi", 'Beshinchi'];

/** "Sinab ko'rish" bosilganda natija nimasi bilan farq qilishi. */
export function difference(output: string, expected: string): string {
  const got = normalizeOutput(output).split(/\s+/).filter(Boolean);
  const want = normalizeOutput(expected).split(/\s+/).filter(Boolean);
  if (!got.length) return "Kod hech narsa chiqarmadi. Kutilgan natija bilan solishtiring.";
  const at = want.findIndex((value, i) => value !== got[i]);
  const name = ORDINALS[at];
  if (got.length !== want.length || !name) return 'Natija mos emas. Kutilgan natija bilan solishtiring.';
  return want.length === 1 ? `Natija mos emas. ${want[0]} chiqishi kerak edi, ${got[0]} chiqdi.`
    : `Natija mos emas. ${name} qiymat ${want[at]} bo'lishi kerak edi, ${got[at]} chiqdi.`;
}
