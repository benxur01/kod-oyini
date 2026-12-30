function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle("OOP kod o'yini")
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
var TTL = 21600, GRACE = 6000, COUNTDOWN = 4000;
function cache_() { return CacheService.getScriptCache(); }
function get_(k) { var v = cache_().get(k); return v ? JSON.parse(v) : null; }
function put_(k, v) { cache_().put(k, JSON.stringify(v), TTL); }
function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function clean_(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 20); }
function akey_(pin, qi, pid) { return 'a:' + pin + ':' + qi + ':' + pid; }
function left_(room) { return room.start + room.dur * 1000 - Date.now(); }
function ranked_(ps) {
  return Object.keys(ps).map(function (id) { return { id: id, n: ps[id].n, score: ps[id].score, hist: ps[id].hist }; })
    .sort(function (a, b) { return b.score - a.score || a.n.localeCompare(b.n); });
}
function answers_(pin, qi, ps) {
  var keys = Object.keys(ps).map(function (id) { return akey_(pin, qi, id); });
  var got = keys.length ? cache_().getAll(keys) : {}, out = {};
  Object.keys(ps).forEach(function (id) { var v = got[akey_(pin, qi, id)]; if (v) out[id] = JSON.parse(v); });
  return out;
}
function getMeta() { return TASKS.map(function (t) { return [t[0], t[1]]; }); }
function createGame(ids, dur) {
  ids = (ids || []).map(Number).filter(function (i) { return i >= 0 && i < TASKS.length && i % 1 === 0; }).slice(0, 50);
  dur = Math.min(600, Math.max(20, Number(dur) || 120));
  if (!ids.length) return null;
  return locked_(function () {
    var pin;
    do { pin = String(Math.floor(100000 + Math.random() * 900000)); } while (get_('r:' + pin));
    var key = Utilities.getUuid();
    put_('r:' + pin, { key: key, ids: ids, dur: dur, phase: 'lobby', qi: -1, start: 0 });
    put_('p:' + pin, {});
    return { pin: pin, key: key };
  });
}
function join(pin, name) {
  pin = clean_(pin);
  name = clean_(name);
  if (!name) return { err: 'Ismingizni yozing.' };
  return locked_(function () {
    var room = get_('r:' + pin);
    if (!room) return { err: 'Bunday PIN topilmadi.' };
    if (room.phase === 'end') return { err: "Bu o'yin tugagan." };
    var ps = get_('p:' + pin) || {};
    if (Object.keys(ps).length >= 60) return { err: "O'yin to'lgan." };
    for (var id in ps) if (ps[id].n.toLowerCase() === name.toLowerCase()) return { err: 'Bu ism band, boshqasini yozing.' };
    var pid = Utilities.getUuid().slice(0, 8);
    ps[pid] = { n: name, score: 0, streak: 0, hist: [] };
    put_('p:' + pin, ps);
    return { pid: pid, name: name };
  });
}
function setReady(pin, pid) { cache_().put('y:' + pin + ':' + pid, '1', TTL); return true; }
function sync(pin, pid) {
  var room = get_('r:' + pin);
  var ps = get_('p:' + pin) || {};
  var me = ps[pid];
  if (!room || !me) return { gone: true };
  var out = { phase: room.phase, qi: room.qi, total: room.ids.length, score: me.score, name: me.n };
  if (room.phase === 'q') {
    var t = TASKS[room.ids[room.qi]];
    out.left = left_(room);
    out.dur = room.dur * 1000;
    out.task = [t[1], t[2], t[3], t[4], t[5]];
    var mine = get_(akey_(pin, room.qi, pid));
    out.answered = !!mine;
    out.skipped = !!(mine && mine.skip);
  }
  if (room.phase === 'reveal' || room.phase === 'end') {
    var r = ranked_(ps);
    out.rank = r.map(function (x) { return x.id; }).indexOf(pid) + 1;
    out.last = me.hist[room.qi] || null;
    out.top = r.slice(0, 5).map(function (x) { return [x.n, x.score]; });
  }
  return out;
}
function submit(pin, pid, qi, ok, code) {
  var room = get_('r:' + pin);
  var ps = get_('p:' + pin) || {};
  if (!room || room.phase !== 'q' || room.qi !== qi || !ps[pid]) return false;
  var left = left_(room);
  if (left < -GRACE || left > room.dur * 1000) return false;
  var k = akey_(pin, qi, pid);
  if (!cache_().get(k)) put_(k, { ok: ok === true, skip: ok === 'skip', left: Math.max(0, left), code: String(code || '').slice(0, 3000) });
  return true;
}
function reveal_(pin, room) {
  var ps = get_('p:' + pin) || {};
  var got = answers_(pin, room.qi, ps);
  Object.keys(ps).forEach(function (id) {
    var p = ps[id], a = got[id], pts = 0;
    if (a && a.ok) {
      p.streak++;
      pts = Math.round(500 + 500 * a.left / (room.dur * 1000)) + 100 * Math.min(p.streak - 1, 5);
    } else p.streak = 0;
    p.score += pts;
    p.hist[room.qi] = [a ? (a.skip ? 2 : a.ok ? 1 : 0) : -1, pts];
  });
  put_('p:' + pin, ps);
  room.phase = 'reveal';
  put_('r:' + pin, room);
}
function hostSync(pin, key) {
  var room = get_('r:' + pin);
  if (!room || room.key !== key) return { gone: true };
  var ps = get_('p:' + pin) || {};
  var got = room.phase === 'lobby' ? {} : answers_(pin, room.qi, ps);
  var ids = Object.keys(ps);
  if (room.phase === 'q') {
    var all = ids.length && ids.every(function (id) { return got[id]; });
    if (all || left_(room) < -GRACE) {
      locked_(function () {
        var r = get_('r:' + pin);
        if (r.phase === 'q' && r.qi === room.qi) reveal_(pin, r);
      });
      room = get_('r:' + pin);
      ps = get_('p:' + pin);
    }
  }
  var out = { phase: room.phase, qi: room.qi, total: room.ids.length, dur: room.dur * 1000, left: left_(room) };
  out.players = ranked_(ps).map(function (p) {
    var a = got[p.id];
    p.st = a ? (a.skip ? 2 : a.ok ? 1 : 0) : -1;
    if (room.phase === 'lobby') p.ready = !!cache_().get('y:' + pin + ':' + p.id);
    return p;
  });
  if (room.qi >= 0) {
    var t = TASKS[room.ids[room.qi]];
    out.task = [t[1], t[2], t[4], t[5]];
  }
  return out;
}
function viewCode(pin, key, pid) {
  var room = get_('r:' + pin);
  if (!room || room.key !== key) return null;
  var a = get_(akey_(pin, room.qi, pid));
  return a ? a.code : '';
}
function hostAction(pin, key, action, pid) {
  var done = locked_(function () {
    var room = get_('r:' + pin);
    if (!room || room.key !== key) return false;
    if (action === 'next' && (room.phase === 'lobby' || room.phase === 'reveal')) {
      if (room.qi + 1 < room.ids.length) {
        room.qi++;
        room.phase = 'q';
        room.start = Date.now() + COUNTDOWN;
      } else room.phase = 'end';
    } else if (action === 'stop' && room.phase === 'q' && left_(room) > 0) {
      room.start = Date.now() - room.dur * 1000;
    } else if (action === 'end') {
      room.phase = 'end';
    } else if (action === 'kick') {
      var ps = get_('p:' + pin) || {};
      delete ps[pid];
      put_('p:' + pin, ps);
    }
    put_('r:' + pin, room);
    return true;
  });
  // yangi holat shu javobning o'zida qaytadi: ikkinchi so'rov kerak emas
  return done ? hostSync(pin, key) : { gone: true };
}
var TASKS=[
[49,"Birinchi klass","Car klassini yarating, unda brand = \"BMW\" klass atributi bo'lsin.","class Car:\n    pass","c = Car()\nprint(c.brand)","BMW"],
[49,"Ikki obyekt","Dog klassida legs = 4 atributi bo'lsin. d1 va d2 obyektlarini yarating.","class Dog:\n    pass","print(d1.legs, d2.legs, d1 is d2)","4 4 False"],
[49,"Obyektga atribut","Book klassidan b obyektini yarating va unga title = \"Python\" atributini bering.","class Book:\n    pass","print(b.title)","Python"],
[49,"Klass atributini o'zgartirish","User klassida role = \"student\". Klass atributini \"teacher\" ga o'zgartiring.","class User:\n    role = \"student\"","print(User().role)","teacher"],
[49,"Obyektlar ro'yxati","Point klassi berilgan. points ro'yxatida 3 ta Point obyekti bo'lsin.","class Point:\n    pass","print(len(points), all(isinstance(p, Point) for p in points))","3 True"],
[50,"Konstruktor","Student klassi name va age ni qabul qilib, atribut sifatida saqlasin.","class Student:\n    pass","s = Student(\"Ali\", 15)\nprint(s.name, s.age)","Ali 15"],
[50,"Standart qiymat","Phone(model, price=100): price berilmasa 100 bo'lsin.","class Phone:\n    pass","a = Phone(\"A1\")\nb = Phone(\"B2\", 250)\nprint(a.price, b.price, b.model)","100 250 B2"],
[50,"Hisoblangan atribut","Rect(w, h) obyekt yaratilganda area = w * h atributini ham saqlasin.","class Rect:\n    pass","print(Rect(3, 4).area, Rect(5, 5).area)","12 25"],
[50,"Bo'sh ro'yxat","Team(name): har bir obyektda o'zining bo'sh members ro'yxati bo'lsin.","class Team:\n    pass","a = Team(\"A\")\nb = Team(\"B\")\na.members.append(\"Vali\")\nprint(a.members, b.members)","['Vali'] []"],
[50,"Obyektlarni sanash","Player yaratilgan sari Player.count klass atributi 1 taga oshsin.","class Player:\n    count = 0","Player(); Player(); Player()\nprint(Player.count)","3"],
[51,"Salomlashish","Person(name) klassiga hello() metodini yozing: \"Salom, Ali\" qaytarsin.","class Person:\n    def __init__(self, name):\n        self.name = name","print(Person(\"Ali\").hello())","Salom, Ali"],
[51,"Hisoblagich","Counter klassi: value 0 dan boshlanadi, inc() uni 1 ga oshiradi.","class Counter:\n    pass","c = Counter()\nc.inc(); c.inc()\nprint(c.value)","2"],
[51,"Bank hisobi","Account: balance = 0. deposit(x) qo'shadi; withdraw(x) pul yetsa ayirib True, aks holda False qaytaradi.","class Account:\n    pass","a = Account()\na.deposit(100)\nprint(a.withdraw(150), a.withdraw(40), a.balance)","False True 60"],
[51,"Metod ichida metod","Circle(r): area() = 3.14 * r * r; info() \"Yuza: 12.56\" ko'rinishida qaytarsin (2 xona).","class Circle:\n    def __init__(self, r):\n        self.r = r","print(Circle(2).info())","Yuza: 12.56"],
[51,"@classmethod","Temp klassida from_f(f) klass metodi Farengeytdan Temp(c) obyekt yaratsin: c = (f-32)*5/9.","class Temp:\n    def __init__(self, c):\n        self.c = c","print(Temp.from_f(212).c)","100.0"],
[52,"Meros olish","Animal klassidan Cat klassini yarating (bo'sh bo'lsa ham eat() ishlasin).","class Animal:\n    def eat(self):\n        return \"yeyapti\"","print(Cat().eat(), issubclass(Cat, Animal))","yeyapti True"],
[52,"super()","Student(Person): name va grade saqlasin, name uchun super().__init__ ishlating.","class Person:\n    def __init__(self, name):\n        self.name = name","s = Student(\"Lola\", 9)\nprint(s.name, s.grade, isinstance(s, Person))","Lola 9 True"],
[52,"Metod qo'shish","Vehicle dan Truck yarating va unga load() metodini qo'shing: \"yuk ortildi\".","class Vehicle:\n    def move(self):\n        return \"yuryapti\"","x = Truck()\nprint(x.move())\nprint(x.load())","yuryapti\nyuk ortildi"],
[52,"Ota metodini kengaytirish","Manager(Employee): salary() ota natijasiga 500 qo'shib qaytarsin (super()).","class Employee:\n    def salary(self):\n        return 1000","print(Manager().salary(), Employee().salary())","1500 1000"],
[52,"Ikki ota klass","Duck klassi Flyer va Swimmer dan meros olsin.","class Flyer:\n    def fly(self):\n        return \"uchadi\"\nclass Swimmer:\n    def swim(self):\n        return \"suzadi\"","d = Duck()\nprint(d.fly(), d.swim())","uchadi suzadi"],
[53,"Turli ovozlar","Dog va Cat klasslarida sound() metodi: \"Vov\" va \"Miyov\".","class Dog:\n    pass\nclass Cat:\n    pass","for a in [Dog(), Cat()]:\n    print(a.sound())","Vov\nMiyov"],
[53,"Yuzalar yig'indisi","Square(a) va Rect(a, b) da area() yozing. total(shapes) yuzalar yig'indisini qaytarsin.","class Square:\n    pass\nclass Rect:\n    pass\ndef total(shapes):\n    pass","print(total([Square(3), Rect(2, 5)]))","19"],
[53,"Metodni qayta yozish","Penguin(Bird): move() \"suzadi\" qaytarsin.","class Bird:\n    def move(self):\n        return \"uchadi\"","print(Bird().move(), Penguin().move())","uchadi suzadi"],
[53,"To'lov turlari","Cash va Card klasslarida pay(x) yozing: Cash x ni, Card x + 1% ni qaytarsin.","class Cash:\n    pass\nclass Card:\n    pass","print(*[p.pay(200) for p in (Cash(), Card())])","200 202.0"],
[54,"Protected atribut","Car(speed) tezlikni _speed atributida saqlasin.","class Car:\n    pass","print(Car(90)._speed)","90"],
[54,"Private atribut","Safe(code): kod __code da saqlansin. check(x) to'g'ri bo'lsa True qaytarsin.","class Safe:\n    pass","s = Safe(\"12\")\nprint(s.check(\"12\"), s.check(\"00\"), hasattr(s, \"__code\"))","True False False"],
[54,"Faqat o'qish metodi","Wallet: __money = 50. get_money() uni qaytarsin.","class Wallet:\n    pass","w = Wallet()\nprint(w.get_money(), 'money' in w.__dict__)","50 False"],
[54,"Himoyalangan balans","Bank: __balance = 0. add(x) faqat x > 0 bo'lsa qo'shsin. balance() qaytarsin.","class Bank:\n    pass","b = Bank()\nb.add(100)\nb.add(-30)\nprint(b.balance())","100"],
[54,"Private metod","Robot: __secret() \"42\" qaytarsin; tell() uni chaqirib \"Kod: 42\" qaytarsin.","class Robot:\n    pass","r = Robot()\nprint(r.tell())\nprint(hasattr(r, \"__secret\"))","Kod: 42\nFalse"],
[55,"@property","Person(first, last): full xossasi \"Ali Valiyev\" qaytarsin (qavssiz chaqiriladi).","class Person:\n    def __init__(self, first, last):\n        self.first = first\n        self.last = last","print(Person(\"Ali\", \"Valiyev\").full)","Ali Valiyev"],
[55,"Setter bilan tekshirish","Student.age: manfiy qiymat berilsa o'zgarmasin.","class Student:\n    def __init__(self):\n        self._age = 10","s = Student()\ns.age = 15\ns.age = -3\nprint(s.age)","15"],
[55,"ValueError","Product.price setter: 0 dan kichik bo'lsa ValueError chiqarsin.","class Product:\n    def __init__(self):\n        self._price = 0","p = Product()\np.price = 20\ntry:\n    p.price = -1\nexcept ValueError:\n    print('xato')\nprint(p.price)","xato\n20"],
[55,"Faqat o'qiladigan xossa","Square(a): area xossasi a*a qaytarsin, uni o'zgartirib bo'lmasin.","class Square:\n    def __init__(self, a):\n        self.a = a","s = Square(6)\nprint(s.area)\ntry:\n    s.area = 1\nexcept AttributeError:\n    print('mumkin emas')","36\nmumkin emas"],
[56,"__str__","Book(title): print(book) \"Kitob: Python\" chiqarsin.","class Book:\n    def __init__(self, title):\n        self.title = title","print(Book(\"Python\"))","Kitob: Python"],
[56,"__repr__","Point(x, y): ro'yxatda chiqarilganda Point(1, 2) ko'rinsin.","class Point:\n    def __init__(self, x, y):\n        self.x, self.y = x, y","print([Point(1, 2)])","[Point(1, 2)]"],
[56,"__len__","Playlist(songs): len(playlist) qo'shiqlar sonini qaytarsin.","class Playlist:\n    def __init__(self, songs):\n        self.songs = songs","print(len(Playlist([\"a\", \"b\", \"c\"])))","3"],
[56,"__add__","Money(n): ikki obyektni + qilganda yangi Money hosil bo'lsin.","class Money:\n    def __init__(self, n):\n        self.n = n","a = Money(5)\nb = Money(7)\nc = a + b\nprint(c.n, type(c).__name__, a.n)","12 Money 5"],
[56,"__eq__","User(id): id lari bir xil obyektlar == bo'lsin.","class User:\n    def __init__(self, id):\n        self.id = id","print(User(1) == User(1), User(1) == User(2))","True False"],
[57,"import math","root(x) funksiyasi math modulidan foydalanib ildiz qaytarsin.","def root(x):\n    pass","print(root(49), root(2.25))","7.0 1.5"],
[57,"from ... import","math modulidan faqat factorial ni import qiling va f(n) da ishlating.","def f(n):\n    pass","print(f(5))\nprint(factorial(3))","120\n6"],
[57,"Taxallus (as)","math modulini m nomi bilan import qiling. up(x) sonni yuqoriga yaxlitlasin.","def up(x):\n    pass","print(up(4.2), m.floor(4.9))","5 4"],
[57,"collections.Counter","top(text) eng ko'p uchragan harfni qaytarsin (Counter).","def top(text):\n    pass","print(top(\"banana\"))","a"],
[58,"Faylga yozish","save(text) matnni note.txt fayliga yozsin (with open).","def save(text):\n    pass","save(\"Salom\")\nprint(open(\"note.txt\").read())","Salom"],
[58,"Qatorlarni sanash","count_lines(path) fayldagi qatorlar sonini qaytarsin.","def count_lines(path):\n    pass","with open(\"a.txt\", \"w\") as f:\n    f.write(\"1\\n2\\n3\\n\")\nprint(count_lines(\"a.txt\"))","3"],
[58,"Oxiriga qo'shish","add(line) log.txt oxiriga yangi qator qo'shsin (eski matn o'chmasin).","def add(line):\n    pass","open(\"log.txt\", \"w\").close()\nadd(\"bir\")\nadd(\"ikki\")\nprint(open(\"log.txt\").read().split())","['bir', 'ikki']"],
[58,"Sonlar yig'indisi","total(path): har qatorida bitta son bor fayldagi sonlar yig'indisini qaytarsin.","def total(path):\n    pass","with open(\"n.txt\", \"w\") as f:\n    f.write(\"10\\n20\\n5\")\nprint(total(\"n.txt\"))","35"],
[59,"dict -> JSON","to_json(d) lug'atni JSON matniga aylantirsin.","def to_json(d):\n    pass","s = to_json({\"a\": 1})\nprint(type(s).__name__, s)","str {\"a\": 1}"],
[59,"JSON -> dict","get_name(s) JSON matnidan \"name\" qiymatini qaytarsin.","def get_name(s):\n    pass","print(get_name('{\"name\": \"Ali\", \"age\": 12}'))","Ali"],
[59,"JSON fayl","save(d) lug'atni data.json ga yozsin, load() uni o'qib qaytarsin.","def save(d):\n    pass\ndef load():\n    pass","save({\"ball\": 90})\nprint(load()[\"ball\"])","90"],
[59,"CSV o'qish","names(text): \"name,age\" sarlavhali CSV matnidan ismlar ro'yxatini qaytarsin.","def names(text):\n    pass","print(names(\"name,age\\nAli,12\\nLola,13\"))","['Ali', 'Lola']"]
];
