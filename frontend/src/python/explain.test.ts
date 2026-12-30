import { describe, expect, it } from 'vitest';
import { difference, explain, judge } from './explain';

const code = 'class Account:\n    pass\n\n';
const result = (error: string, line = 0, output = '') => ({ error, line, output });

describe('explain', () => {
  it.each([
    ["SyntaxError: '(' was never closed", 'qavs yopilmagan'],
    ["SyntaxError: unmatched ')'", "qavslar mos emas (ortiqcha yoki noto'g'ri qavs)"],
    ["SyntaxError: expected ':'", "qator oxirida ':' yetishmayapti"],
    ["IndentationError: expected an indented block after class definition on line 1", 'keyingi qator ichkariga (4 probel) surilishi kerak'],
    ['IndentationError: unexpected indent', 'qator boshida ortiqcha probel bor'],
    ['IndentationError: unindent does not match any outer indentation level', 'qator boshidagi probellar mos emas'],
    ['SyntaxError: unterminated string literal (detected at line 1)', "qo'shtirnoq yopilmagan"],
    ['SyntaxError: invalid syntax. Perhaps you forgot a comma?', "vergul unutilgan bo'lishi mumkin"],
    ["SyntaxError: invalid syntax. Maybe you meant '==' or ':=' instead of '='?", "solishtirish uchun '==' yoziladi"],
    ["NameError: name 'Car' is not defined", "'Car' degan nom topilmadi (yozilishini tekshiring)"],
    ["AttributeError: 'Account' object has no attribute 'withdraw'", "'Account' obyektida 'withdraw' yo'q"],
    ["AttributeError: type object 'Car' has no attribute 'brand'", "'Car' klassida 'brand' yo'q"],
    ['TypeError: Car.go() takes 0 positional arguments but 1 was given', 'argumentlar soni mos emas (self unutilmaganmi?)'],
    ['SyntaxError: invalid syntax', "yozilishida xato bor"],
    ['ZeroDivisionError: division by zero', 'ZeroDivisionError: division by zero'],
  ])('%s', (error, text) => expect(explain(error)).toBe(text));

  it("o'quvchi yozgan nomdagi $ belgisi matnni buzmaydi", () => {
    expect(explain("AttributeError: 'A' object has no attribute '$1'")).toBe("'A' obyektida '$1' yo'q");
  });
});

describe('judge', () => {
  it("natija oxiridagi bo'sh joy hisobga olinmaydi, o'tgani yakuniy baho deb aytilmaydi", () => {
    expect(judge(result('', 0, 'a  \nb\n\n'), code, 'a\nb')).toMatchObject({ tone: 'ok', text: "Namuna testdan o'tdi" });
  });

  it("xatosiz, lekin boshqa natija", () => {
    expect(judge(result('', 0, 'None'), code, 'True')).toMatchObject({ tone: 'warn', text: "Kodda xato yo'q, lekin natija hali mos emas" });
  });

  it("o'quvchi kodidagi xato qatori belgilanadi", () => {
    expect(judge(result("SyntaxError: expected ':'", 1), code, '')).toEqual({
      tone: 'bad', line: 1, text: "1-qatorda xato: qator oxirida ':' yetishmayapti", detail: "SyntaxError: expected ':'",
    });
  });

  it("tekshiruv kodida chiqqan xato: hali tayyor emas, qator belgilanmaydi", () => {
    const lint = judge(result("AttributeError: 'Account' object has no attribute 'withdraw'", 5), code, '');
    expect(lint).toMatchObject({ tone: 'warn', text: "Hali tayyor emas: 'Account' obyektida 'withdraw' yo'q" });
    expect(lint.line).toBeUndefined();
  });

  it("oxirgi qatorda blok ochilib qolgan: xato shu qatorda", () => {
    const open = 'class A:\n    def f(self):';
    expect(judge(result("IndentationError: expected an indented block after function definition on line 2", 3), open, '')).toMatchObject({ tone: 'bad', line: 2 });
  });

  it('qatorsiz xato', () => {
    expect(judge(result("Kod juda uzoq ishladi. Cheksiz sikl yo'qmi?"), code, '')).toEqual({ tone: 'bad', text: "Kod juda uzoq ishladi. Cheksiz sikl yo'qmi?" });
  });
});

describe('difference', () => {
  it.each([
    ['False None 60', 'False True 60', "Natija mos emas. Ikkinchi qiymat True bo'lishi kerak edi, None chiqdi."],
    ['3', '2', 'Natija mos emas. 2 chiqishi kerak edi, 3 chiqdi.'],
    ['1 2 3', '1 2', 'Natija mos emas. Kutilgan natija bilan solishtiring.'],
    ['', '1', "Kod hech narsa chiqarmadi. Kutilgan natija bilan solishtiring."],
  ])('%s / %s', (output, expected, text) => expect(difference(output, expected)).toBe(text));
});
