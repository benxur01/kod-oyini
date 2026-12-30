// Namuna ma'lumotlar. Hamma ekran raqamlarni faqat shu yerdan oladi.
window.KO = {};
(function (K) {
  const BOSHI = `class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x`;
  const YECHIM = `${BOSHI}
    def withdraw(self, x):
        if x > self.balance:
            return False
        self.balance -= x
        return True`;

  K.D = {
    manzil: '[sayt manzili]', // domen hali tanlanmagan
    pin: '482 913',
    oyin: 'Klass metodlari',
    oqituvchi: 'Dilnoza Karimova',
    email: 'dilnoza@maktab.example',
    savolN: 3,
    savolJami: 10,
    oquvchiJami: 25,
    yubordi: 18,
    vaqt: { matn: '1:24', foiz: 70 },
    oxirgi: { matn: '0:08', foiz: 6.7 },
    savol: {
      nom: 'Bank hisobi',
      shart: 'Account: balance = 0. deposit(x) qo\'shadi; withdraw(x) pul yetsa ayirib True, aks holda False qaytaradi.',
      boshlangich: 'class Account:\n    pass',
      tekshiruv: 'a = Account()\na.deposit(100)\nprint(a.withdraw(150), a.withdraw(40), a.balance)',
      kutilgan: 'False True 60',
      yechim: YECHIM,
      testlar: [
        { kod: 'a.deposit(100)\nprint(a.withdraw(150), a.withdraw(40), a.balance)', natija: 'False True 60', xato: null },
        { kod: 'a.deposit(50)\nprint(a.withdraw(50), a.balance)', natija: 'True 0', xato: 'False 50' },
        { kod: 'print(a.withdraw(10), a.balance)', natija: 'False 0', xato: null }
      ]
    },
    kod: {
      chala: BOSHI,
      ikkinuqta: BOSHI.replace('deposit(self, x):', 'deposit(self, x)'),
      togri: YECHIM,
      // chegaradagi xato: hisobdagi pulning hammasini yechib bo'lmaydi, 3 testdan 2 tasi o'tadi
      chegara: YECHIM.replace('x > self', 'x >= self'),
      // True qaytarmaydi, 1 / 3
      qaytmas: YECHIM.replace('\n        return True', ''),
      // shart yo'q, 0 / 3
      shartsiz: `${BOSHI}\n    def withdraw(self, x):\n        self.balance -= x`
    },
    natija: { togri: 14, xato: 8, qisman: 5, otkazdi: 3 },
    // [ism, yakuniy ball, 10 ta savol]: T to'g'ri, Q qisman, X xato, O o'tkazdi
    oquvchilar: [
      ['Madina', 9310, 'TTTTTTTTTQ'],
      ['Jasur', 8940, 'TTTTTTTTTQ'],
      ['Sevara', 8125, 'TTQTTTTTTQ'],
      ['Bekzod', 7480, 'TTTTTXXTTT'],
      ['Nilufar', 6905, 'TQXTTTTTTQ'],
      ['Otabek', 6340, 'TTXTTTXTTQ'],
      ['Zarina', 5870, 'TTTTTQOTQX'],
      ['Sardor', 5660, 'TQTTTQTXTQ'],
      ['Malika', 5495, 'XTTQXTTQTT'],
      ['Diyor', 5250, 'XOTOTTTOTT'],
      ['Shahzoda', 4940, 'XTTXQTTTQQ'],
      ['Akmal', 4820, 'TTTQQTXTOQ'],
      ['Kamola', 4700, 'TOTQTQQTQT'],
      ['Temur', 4520, 'TOTTTXOOTQ'],
      ['Laylo', 4230, 'OTTTTOXQQQ'],
      ['Aziz', 4110, 'QTTXQTTXQQ'],
      ['Gulnoza', 3900, 'OXTTTTXOXQ'],
      ['Rustam', 3610, 'TTQXOXOTTX'],
      ['Islom', 3490, 'TTQTXTXXOX'],
      ['Dildora', 3200, 'QXQXTTTQOX'],
      ['Javohir', 3035, 'QXQTTQOTXX'],
      ['Feruza', 2915, 'TOXQXTQXTQ'],
      ['Sherzod', 2795, 'TXOXTOTQQX'],
      ['Nozima', 2550, 'QOOXQTTQQQ'],
      ["Ulug'bek", 2305, 'TXOQXOTQQQ']
    ],
    qoshimcha: ['Abror', 'Barno', 'Charos', 'Davron', 'Elyor', 'Farangiz', 'Hilola', 'Ibrohim', 'Jamshid', 'Komil', 'Lola', 'Mirzo', 'Nargiza', 'Oybek', 'Parvina', 'Qodir', 'Rayhon', 'Said', 'Tohir', 'Umida', 'Vali', 'Xurshid', 'Yulduz', 'Zafar', 'Shoira', 'Bobur', 'Dilshod', 'Gavhar', 'Humoyun', 'Iroda', 'Lochin', 'Munisa', 'Nodir', 'Ozoda', 'Saida'],
    savollar: ['Salomlashish', 'Hisoblagich', 'Bank hisobi', 'Metod ichida metod', '@classmethod', 'Konstruktor', 'Standart qiymat', 'Hisoblangan atribut', "Bo'sh ro'yxat", 'Obyektlarni sanash'],
    // [ism, ball, oldingi tartib (0 dan), siljish]
    reyting: [
      ['Madina', 3120, 0, 0],
      ['Jasur', 2905, 3, 3],
      ['Sevara', 2130, 1, -1],
      ['Bekzod', 2105, 4, 2],
      ['Nilufar', 2000, 2, -2]
    ],
    kutubxona: [
      ['Klass metodlari', 10, '2 daqiqa', 'Bugun', 'def', 'lime'],
      ['Class va object', 5, '1 daqiqa', '22-dekabr', 'class', 'sky'],
      ['Vorislik', 5, '2 daqiqa', '18-dekabr', 'super()', 'yellow'],
      ['Polimorfizm', 4, '3 daqiqa', '15-dekabr', 'self', 'lime'],
      ['Dunder metodlar', 5, '2 daqiqa', '11-dekabr', '__str__', 'sky'],
      ['Fayllar, JSON va CSV', 8, '3 daqiqa', "Hali o'ynalmagan", 'open()', 'yellow']
    ],
    taxalluslar: ['Chaqqon tulki', 'Kod ustasi', 'Tezkor lochin', 'Botir kiyik', 'Aqlli boyqush', 'Quvnoq delfin']
  };
  // 9310 -> "9 310" (bo'linmaydigan probel)
  K.son = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  K.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
})(window.KO);
