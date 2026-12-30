# Yashirin testlar (faqat o'qituvchi uchun)

**Diqqat: bu faylni o'quvchilarga ko'rsatmang va ular ko'radigan joyga qo'ymang.** Unda testlar va kutilgan natijalar bor.

50 ta topshiriq uchun 153 ta yashirin test yozilgan. O'quvchi kodi namuna test va shu testlar bilan baholanadi, bir qismidan o'tsa, ballning bir qismini oladi. Har bir test alohida ishga tushadi: o'quvchi kodi, uning ostiga tekshiruv kodi. Chiqqan matn kutilgan natijaga teng bo'lishi kerak.

Testlar `backend/tools/yashirin_testlar.py` faylida turadi. Ularni o'zgartirsangiz, `backend/` ichida `python3 tools/build_library.py`, keyin `python3 tools/tekshir_testlar.py` ni ishga tushiring va shu hujjatni ham yangilang.

## Shartlardagi noaniq joylar

Shartlar o'zgartirilmagan. Quyidagi matnlar taklif, qaror sizniki.

### Bu uchtasida qat'iy test olib tashlandi

O'qituvchi qarori (2026-12-30): shart aniq aytmagan narsa uchun ball kamaytirilmaydi.

- **49-5 Obyektlar ro'yxati**. `[Point()] * 3` (bitta obyekt uch marta) ham qabul qilinadi.
- **51-4 Metod ichida metod**. `78.50` ham, `78.5` ham qabul qilinadi.
- **55-1 @property**. `__init__` ichidagi oddiy `full` atributi ham qabul qilinadi.

### Boshqa noaniq joylar

Bularda testlar noaniq joyni chetlab o'tadi yoki oddiy ma'nosini oladi.

- **49-4 Klass atributini o'zgartirish**. Klass ichidagi matnni o'zgartirish mumkinmi yoki `User.role = ...` kerakmi, aytilmagan. Testlar ikkalasini qabul qiladi.
  Taklif: User klassini o'zgartirmang, undan keyin User.role ni "teacher" qiling.
- **50-3 Hisoblangan atribut**. w va h ham saqlanishi kerakmi, aniq emas. Testlar faqat area ni tekshiradi.
  Taklif: Rect(w, h) obyektida w, h va area = w * h atributlari saqlansin.
- **50-4 Bo'sh ro'yxat**. name saqlanishi aytilmagan. Testlar uni tekshirmaydi.
  Taklif: Team(name) name ni saqlasin va har bir obyektda o'zining bo'sh members ro'yxati bo'lsin.
- **52-3 Metod qo'shish**. load() matnni qaytaradimi yoki chop etadimi, aytilmagan. Namuna testdan qaytarish kerakligi ko'rinadi.
  Taklif: Vehicle dan Truck yarating, uning load() metodi "yuk ortildi" qaytarsin.
- **53-1 Turli ovozlar**. sound() qaytaradimi yoki chop etadimi, aytilmagan. Namuna testdan qaytarish kerakligi ko'rinadi.
  Taklif: Dog va Cat klasslarida sound() metodi bo'lsin: Dog "Vov", Cat "Miyov" qaytarsin.
- **53-2 Yuzalar yig'indisi**. total() har qanday shakl bilan ishlashi kerakligi aytilmagan, shuning uchun uchinchi turdagi shakl tekshirilmaydi (`isinstance` li yechim ham o'tadi).
  Taklif: total(shapes) har bir shaklning area() metodini chaqirib, yig'indini qaytarsin. U area() metodi bor boshqa shakllar bilan ham ishlasin.
- **53-4 To'lov turlari**. "x + 1%" natijasi butun yoki kasr son bo'lishi aytilmagan. Namuna 202.0 kutadi, 202 qabul qilinmaydi.
  Taklif: Cash x ni, Card x + x * 0.01 ni qaytarsin.
- **54-2 Private atribut**. Namuna test kod haqiqatan private ekanini bilmaydi: `hasattr(s, "__code")` kod ochiq saqlansa ham False beradi. Buni 2-yashirin test tekshiradi.
  Taklif: Shart yetarli. Namunaga `hasattr(s, "_Safe__code")` ni qo'shish mumkin.
- **54-3 Faqat o'qish metodi**. __money klassdami yoki obyektdami, aytilmagan. Testlar ikkalasini qabul qiladi.
  Taklif: Wallet obyektida __money = 50 private atributi bo'lsin, get_money() uning qiymatini qaytarsin.
- **54-4 Himoyalangan balans**. "balance() qaytarsin" jumlasida nimani qaytarishi yozilmagan.
  Taklif: balance() metodi __balance qiymatini qaytarsin.
- **55-2 Setter bilan tekshirish**. 0 mumkinmi va "o'zgarmasin" nimaga tegishli, to'g'ridan-to'g'ri aytilmagan. Testlar 0 ni to'g'ri qiymat deb oladi, chunki u manfiy emas.
  Taklif: Student.age xossasi: 0 yoki musbat qiymat saqlansin, manfiy qiymat berilsa yosh avvalgidek qolsin.
- **55-4 Faqat o'qiladigan xossa**. a keyin o'zgarsa area ham o'zgarishi kerakmi, aytilmagan. Testlar buni tekshirmaydi.
  Taklif: area xossasi har safar a * a ni hisoblab qaytarsin, unga qiymat berib bo'lmasin.
- **56-5 __eq__**. User ni boshqa turdagi qiymat bilan solishtirish aytilmagan. Testlar buni tekshirmaydi.
  Taklif: Ikki User obyektining id lari bir xil bo'lsa, ular == bo'lsin.
- **57-1 import math**. math ishlatilganini natijadan bilib bo'lmaydi, `x ** 0.5` ham o'tadi.
  Taklif: Shart yetarli, math ishlatilganini kodga qarab tekshirish kerak.
- **57-4 collections.Counter**. Ikki harf teng uchrasa, bo'sh joy yoki katta harf bo'lsa nima qilish aytilmagan. Testlarda faqat kichik harflar va bitta aniq g'olib bor. Counter ishlatilgani ham tekshirilmaydi.
  Taklif: top(text) kichik harflardan iborat matnda eng ko'p uchragan harfni qaytarsin (Counter). Bunday harf bitta bo'ladi.
- **58-1 Faylga yozish**. Eski matn o'chishi kerakmi, aytilmagan, shuning uchun ikki marta saqlash tekshirilmaydi. with ishlatilgani ham tekshirilmaydi.
  Taklif: save(text) matnni note.txt fayliga yozsin, eski matn o'rniga yangisi tursin (with open).
- **58-2 Qatorlarni sanash**. Bo'sh qatorlar sanaladimi, aytilmagan. Testlarda matn orasida bo'sh qator yo'q.
  Taklif: count_lines(path) fayldagi barcha qatorlar sonini qaytarsin, bo'sh qatorlar ham sanalsin.
- **58-3 Oxiriga qo'shish**. Fayl hali yo'q bo'lsa yoki eski matn yangi qator belgisisiz tugasa nima bo'lishi aytilmagan. Testlarda fayl doim bor va to'g'ri tugaydi.
  Taklif: add(line) log.txt oxiriga line ni alohida qator qilib qo'shsin. Eski matn o'chmasin, fayl bo'lmasa yaratilsin.
- **58-4 Sonlar yig'indisi**. Kasr sonlar va bo'sh qatorlar aytilmagan. Testlarda faqat butun sonlar bor.
  Taklif: total(path): har qatorida bitta butun son bor fayldagi sonlar yig'indisini qaytarsin.
- **59-3 JSON fayl**. save() qayta chaqirilganda nima bo'lishi aytilmagan. 2-yashirin test oxirgi lug'atni kutadi, chunki aks holda faylda to'g'ri JSON qolmaydi.
  Taklif: save(d) lug'atni data.json ga yozsin (eskisining o'rniga), load() uni o'qib qaytarsin.
- **59-4 CSV o'qish**. Matn oxiridagi bo'sh qator va qo'shtirnoqli qiymatlar aytilmagan. Testlarda ular yo'q, `split` li yechim ham o'tadi.
  Taklif: names(text): "name,age" sarlavhali CSV matnidan ismlar ro'yxatini matndagi tartibda qaytarsin. Matn oxirida bo'sh qator bo'lmaydi.

## 49-dars: Class va Object

### 49-1. Birinchi klass

Shart: Car klassini yarating, unda brand = "BMW" klass atributi bo'lsin.

**1-test.** Tekshiradi: brand klassning o'zida ham bor, faqat obyektda emas.

```python
print(Car.brand, Car().brand)
```

Kutilgan natija:

```text
BMW BMW
```

**2-test.** Tekshiradi: bitta obyektdagi o'zgarish klassga va boshqa obyektga ta'sir qilmaydi.

```python
a = Car()
b = Car()
a.brand = "Audi"
print(a.brand, b.brand, Car.brand)
```

Kutilgan natija:

```text
Audi BMW BMW
```

**3-test.** Tekshiradi: klass atributi o'zgarsa, obyekt yangi qiymatni ko'radi.

```python
c = Car()
eski = c.brand
Car.brand = "Kia"
print(eski, c.brand)
```

Kutilgan natija:

```text
BMW Kia
```

### 49-2. Ikki obyekt

Shart: Dog klassida legs = 4 atributi bo'lsin. d1 va d2 obyektlarini yarating.

**1-test.** Tekshiradi: legs klass atributi, yangi obyektda ham bor.

```python
print(Dog.legs, Dog().legs)
```

Kutilgan natija:

```text
4 4
```

**2-test.** Tekshiradi: d1 va d2 ikkalasi ham Dog obyekti.

```python
print(isinstance(d1, Dog), isinstance(d2, Dog))
```

Kutilgan natija:

```text
True True
```

**3-test.** Tekshiradi: d1 dagi o'zgarish d2 ga ta'sir qilmaydi.

```python
d1.legs = 3
print(d1.legs, d2.legs)
```

Kutilgan natija:

```text
3 4
```

### 49-3. Obyektga atribut

Shart: Book klassidan b obyektini yarating va unga title = "Python" atributini bering.

**1-test.** Tekshiradi: b aynan Book klassining obyekti.

```python
print(isinstance(b, Book), b.title)
```

Kutilgan natija:

```text
True Python
```

**2-test.** Tekshiradi: title klassga emas, obyektning o'ziga berilgan.

```python
print("title" in b.__dict__)
```

Kutilgan natija:

```text
True
```

**3-test.** Tekshiradi: title oddiy matn, uni o'zgartirish mumkin.

```python
b.title = b.title + " 3"
print(b.title)
```

Kutilgan natija:

```text
Python 3
```

### 49-4. Klass atributini o'zgartirish

Shart: User klassida role = "student". Klass atributini "teacher" ga o'zgartiring.

**1-test.** Tekshiradi: klass atributining o'zi o'zgargan.

```python
print(User.role, User().role)
```

Kutilgan natija:

```text
teacher teacher
```

**2-test.** Tekshiradi: bitta obyektdagi o'zgarish boshqasiga ta'sir qilmaydi.

```python
a = User()
b = User()
a.role = "admin"
print(a.role, b.role)
```

Kutilgan natija:

```text
admin teacher
```

**3-test.** Tekshiradi: klass atributi yana o'zgarsa, yangi obyekt uni ko'radi.

```python
eski = User.role
User.role = "director"
print(eski, User().role)
```

Kutilgan natija:

```text
teacher director
```

### 49-5. Obyektlar ro'yxati

Shart: Point klassi berilgan. points ro'yxatida 3 ta Point obyekti bo'lsin.

**1-test.** Tekshiradi: points ro'yxat (list) va undagi har bir element Point.

```python
print(isinstance(points, list))
for p in points:
    print(type(p).__name__)
```

Kutilgan natija:

```text
True
Point
Point
Point
```

**2-test.** Tekshiradi: ro'yxatdan bitta obyekt olinsa, ikkitasi qoladi.

```python
p = points.pop()
print(len(points), isinstance(p, Point))
```

Kutilgan natija:

```text
2 True
```

## 50-dars: __init__ va self

### 50-1. Konstruktor

Shart: Student klassi name va age ni qabul qilib, atribut sifatida saqlasin.

**1-test.** Tekshiradi: boshqa qiymatlar bilan ham ishlaydi.

```python
s = Student("Lola", 9)
print(s.name, s.age)
```

Kutilgan natija:

```text
Lola 9
```

**2-test.** Tekshiradi: ikki o'quvchining ma'lumotlari aralashmaydi.

```python
a = Student("Olim", 12)
b = Student("Sevara", 14)
print(a.name, a.age)
print(b.name, b.age)
```

Kutilgan natija:

```text
Olim 12
Sevara 14
```

**3-test.** Tekshiradi: age son bo'lib saqlanadi va uni o'zgartirish mumkin.

```python
s = Student("Madina", 14)
s.age = s.age + 1
print(s.name, s.age)
```

Kutilgan natija:

```text
Madina 15
```

### 50-2. Standart qiymat

Shart: Phone(model, price=100): price berilmasa 100 bo'lsin.

**1-test.** Tekshiradi: price berilmasa 100, model esa saqlanadi.

```python
p = Phone("Galaxy")
print(p.model, p.price)
```

Kutilgan natija:

```text
Galaxy 100
```

**2-test.** Tekshiradi: price nomi bilan berilsa ham ishlaydi.

```python
p = Phone("Redmi", price=300)
print(p.model, p.price)
```

Kutilgan natija:

```text
Redmi 300
```

**3-test.** Tekshiradi: price 0 berilsa, 100 emas, 0 saqlanadi.

```python
a = Phone("Eski", 0)
b = Phone("Yangi")
print(a.price, b.price)
```

Kutilgan natija:

```text
0 100
```

### 50-3. Hisoblangan atribut

Shart: Rect(w, h) obyekt yaratilganda area = w * h atributini ham saqlasin.

**1-test.** Tekshiradi: boshqa o'lchamlar bilan ham to'g'ri hisoblaydi.

```python
r = Rect(7, 2)
print(r.area)
```

Kutilgan natija:

```text
14
```

**2-test.** Tekshiradi: har bir obyektning o'z area qiymati bor.

```python
a = Rect(2, 3)
b = Rect(10, 10)
print(a.area, b.area)
```

Kutilgan natija:

```text
6 100
```

**3-test.** Tekshiradi: tomon 0 yoki kasr son bo'lganda ham ishlaydi.

```python
print(Rect(0, 5).area, Rect(1.5, 2).area)
```

Kutilgan natija:

```text
0 3.0
```

### 50-4. Bo'sh ro'yxat

Shart: Team(name): har bir obyektda o'zining bo'sh members ro'yxati bo'lsin.

**1-test.** Tekshiradi: yangi jamoaning members ro'yxati bo'sh.

```python
t = Team("Lochin")
print(t.members, len(t.members))
```

Kutilgan natija:

```text
[] 0
```

**2-test.** Tekshiradi: ikkinchi jamoaga qo'shilganlar birinchisida paydo bo'lmaydi.

```python
a = Team("A")
b = Team("B")
b.members.append("Soli")
b.members.append("Guli")
print(len(a.members), b.members)
```

Kutilgan natija:

```text
0 ['Soli', 'Guli']
```

**3-test.** Tekshiradi: oldingi jamoa to'lgandan keyin yaratilgan jamoa ham bo'sh.

```python
a = Team("A")
a.members.append("Vali")
b = Team("A")
print(b.members, a.members)
```

Kutilgan natija:

```text
[] ['Vali']
```

### 50-5. Obyektlarni sanash

Shart: Player yaratilgan sari Player.count klass atributi 1 taga oshsin.

**1-test.** Tekshiradi: boshida 0, bitta obyektdan keyin 1.

```python
print(Player.count)
p = Player()
print(Player.count)
```

Kutilgan natija:

```text
0
1
```

**2-test.** Tekshiradi: count umumiy: hamma obyekt bir xil sonni ko'radi.

```python
a = Player()
b = Player()
print(a.count, b.count, Player.count)
```

Kutilgan natija:

```text
2 2 2
```

**3-test.** Tekshiradi: siklda yaratilgan obyektlar ham sanaladi.

```python
for i in range(10):
    Player()
print(Player.count)
```

Kutilgan natija:

```text
10
```

## 51-dars: Klass metodlari

### 51-1. Salomlashish

Shart: Person(name) klassiga hello() metodini yozing: "Salom, Ali" qaytarsin.

**1-test.** Tekshiradi: boshqa ism bilan ham ishlaydi.

```python
print(Person("Lola").hello())
```

Kutilgan natija:

```text
Salom, Lola
```

**2-test.** Tekshiradi: har bir obyekt o'z ismini aytadi.

```python
a = Person("Olim")
b = Person("Sevara")
print(b.hello())
print(a.hello())
```

Kutilgan natija:

```text
Salom, Sevara
Salom, Olim
```

**3-test.** Tekshiradi: hello() matnni chop etmaydi, qaytaradi.

```python
matn = Person("Vali").hello()
print(matn.upper())
```

Kutilgan natija:

```text
SALOM, VALI
```

### 51-2. Hisoblagich

Shart: Counter klassi: value 0 dan boshlanadi, inc() uni 1 ga oshiradi.

**1-test.** Tekshiradi: yangi hisoblagich 0 dan boshlanadi.

```python
c = Counter()
print(c.value)
c.inc()
print(c.value)
```

Kutilgan natija:

```text
0
1
```

**2-test.** Tekshiradi: ikki hisoblagich bir-biriga bog'liq emas.

```python
a = Counter()
b = Counter()
a.inc()
a.inc()
a.inc()
b.inc()
print(a.value, b.value)
```

Kutilgan natija:

```text
3 1
```

**3-test.** Tekshiradi: inc() ko'p marta chaqirilganda ham to'g'ri sanaydi.

```python
c = Counter()
for i in range(100):
    c.inc()
print(c.value)
```

Kutilgan natija:

```text
100
```

### 51-3. Bank hisobi

Shart: Account: balance = 0. deposit(x) qo'shadi; withdraw(x) pul yetsa ayirib True, aks holda False qaytaradi.

**1-test.** Tekshiradi: balansdagi hamma pulni yechib olish mumkin.

```python
a = Account()
a.deposit(50)
print(a.withdraw(50), a.balance)
```

Kutilgan natija:

```text
True 0
```

**2-test.** Tekshiradi: bo'sh hisobdan pul yechilmaydi.

```python
a = Account()
print(a.balance, a.withdraw(10), a.balance)
```

Kutilgan natija:

```text
0 False 0
```

**3-test.** Tekshiradi: bir necha marta qo'shish yig'iladi, hisoblar alohida.

```python
a = Account()
b = Account()
a.deposit(30)
a.deposit(20)
b.deposit(5)
print(a.balance, b.balance)
```

Kutilgan natija:

```text
50 5
```

**4-test.** Tekshiradi: ikkinchi yechishda qolgan pul hisobga olinadi.

```python
a = Account()
a.deposit(100)
a.withdraw(60)
print(a.withdraw(60), a.balance)
```

Kutilgan natija:

```text
False 40
```

### 51-4. Metod ichida metod

Shart: Circle(r): area() = 3.14 * r * r; info() "Yuza: 12.56" ko'rinishida qaytarsin (2 xona).

**1-test.** Tekshiradi: area() yuzani son qilib qaytaradi.

```python
yuza = Circle(10).area()
print(f"{yuza:.2f}")
```

Kutilgan natija:

```text
314.00
```

**2-test.** Tekshiradi: info() boshqa radius bilan ham to'g'ri.

```python
print(Circle(1).info())
```

Kutilgan natija:

```text
Yuza: 3.14
```

### 51-5. @classmethod

Shart: Temp klassida from_f(f) klass metodi Farengeytdan Temp(c) obyekt yaratsin: c = (f-32)*5/9.

**1-test.** Tekshiradi: 32 F muzlash nuqtasi, 0 C.

```python
print(Temp.from_f(32).c)
```

Kutilgan natija:

```text
0.0
```

**2-test.** Tekshiradi: manfiy harorat ham to'g'ri, natija Temp obyekti.

```python
t = Temp.from_f(-40)
print(type(t).__name__, t.c)
```

Kutilgan natija:

```text
Temp -40.0
```

**3-test.** Tekshiradi: tayyor obyekt orqali chaqirilsa ham ishlaydi va uni o'zgartirmaydi.

```python
t = Temp(20)
print(t.from_f(50).c, t.c)
```

Kutilgan natija:

```text
10.0 20
```

**4-test.** Tekshiradi: from_f aynan klass metodi.

```python
print(type(Temp.__dict__["from_f"]).__name__)
```

Kutilgan natija:

```text
classmethod
```

## 52-dars: Vorislik

### 52-1. Meros olish

Shart: Animal klassidan Cat klassini yarating (bo'sh bo'lsa ham eat() ishlasin).

**1-test.** Tekshiradi: Cat obyekti Animal ham hisoblanadi.

```python
c = Cat()
print(isinstance(c, Animal), c.eat())
```

Kutilgan natija:

```text
True yeyapti
```

**2-test.** Tekshiradi: Cat alohida klass, Animal ning ikkinchi nomi emas.

```python
print(Cat is Animal, issubclass(Animal, Cat))
```

Kutilgan natija:

```text
False False
```

**3-test.** Tekshiradi: ikkala klassda ham eat() ishlaydi.

```python
for x in [Animal(), Cat()]:
    print(type(x).__name__, x.eat())
```

Kutilgan natija:

```text
Animal yeyapti
Cat yeyapti
```

### 52-2. super()

Shart: Student(Person): name va grade saqlasin, name uchun super().__init__ ishlating.

**1-test.** Tekshiradi: har bir o'quvchining o'z ismi va sinfi bor.

```python
a = Student("Olim", 11)
b = Student("Sevara", 7)
print(a.name, a.grade)
print(b.name, b.grade)
```

Kutilgan natija:

```text
Olim 11
Sevara 7
```

**2-test.** Tekshiradi: Student Person dan meros olgan, teskarisi emas.

```python
print(issubclass(Student, Person), isinstance(Person("Ali"), Student))
```

Kutilgan natija:

```text
True False
```

**3-test.** Tekshiradi: name ni ota klass konstruktori saqlaydi.

```python
def yangi_init(self, name):
    self.name = name.upper()

Person.__init__ = yangi_init
print(Student("Lola", 9).name)
```

Kutilgan natija:

```text
LOLA
```

### 52-3. Metod qo'shish

Shart: Vehicle dan Truck yarating va unga load() metodini qo'shing: "yuk ortildi".

**1-test.** Tekshiradi: Truck Vehicle dan meros olgan.

```python
print(issubclass(Truck, Vehicle), Truck().load())
```

Kutilgan natija:

```text
True yuk ortildi
```

**2-test.** Tekshiradi: load() faqat Truck da bor, Vehicle da yo'q.

```python
print(hasattr(Truck, "load"), hasattr(Vehicle, "load"))
```

Kutilgan natija:

```text
True False
```

**3-test.** Tekshiradi: load() matnni chop etmaydi, qaytaradi.

```python
matn = Truck().load()
print(matn.upper())
```

Kutilgan natija:

```text
YUK ORTILDI
```

### 52-4. Ota metodini kengaytirish

Shart: Manager(Employee): salary() ota natijasiga 500 qo'shib qaytarsin (super()).

**1-test.** Tekshiradi: ota klassdagi maosh o'zgarsa, natija ham o'zgaradi.

```python
Employee.salary = lambda self: 2000
print(Manager().salary())
```

Kutilgan natija:

```text
2500
```

**2-test.** Tekshiradi: Manager Employee dan meros olgan.

```python
print(issubclass(Manager, Employee), Manager().salary())
```

Kutilgan natija:

```text
True 1500
```

**3-test.** Tekshiradi: Manager dan meros olgan klassda ham ishlaydi.

```python
class Boss(Manager):
    pass

print(Boss().salary())
```

Kutilgan natija:

```text
1500
```

### 52-5. Ikki ota klass

Shart: Duck klassi Flyer va Swimmer dan meros olsin.

**1-test.** Tekshiradi: Duck ikkala klassdan ham meros olgan.

```python
print(issubclass(Duck, Flyer), issubclass(Duck, Swimmer))
```

Kutilgan natija:

```text
True True
```

**2-test.** Tekshiradi: berilgan ikki klass o'zgarmagan, bir-biridan meros olmagan.

```python
print(hasattr(Flyer, "swim"), hasattr(Swimmer, "fly"), Duck().swim())
```

Kutilgan natija:

```text
False False suzadi
```

**3-test.** Tekshiradi: Duck obyekti Flyer lar qatorida ham ishlaydi.

```python
for x in [Flyer(), Duck()]:
    print(isinstance(x, Swimmer), x.fly())
```

Kutilgan natija:

```text
False uchadi
True uchadi
```

## 53-dars: Polimorfizm

### 53-1. Turli ovozlar

Shart: Dog va Cat klasslarida sound() metodi: "Vov" va "Miyov".

**1-test.** Tekshiradi: har bir klass o'z ovozini beradi, tartibga bog'liq emas.

```python
print(Cat().sound(), Dog().sound())
```

Kutilgan natija:

```text
Miyov Vov
```

**2-test.** Tekshiradi: sound() matnni chop etmaydi, qaytaradi.

```python
print(Dog().sound() + "-" + Cat().sound())
```

Kutilgan natija:

```text
Vov-Miyov
```

**3-test.** Tekshiradi: aralash ro'yxatda ham ishlaydi.

```python
for a in [Cat(), Cat(), Dog()]:
    print(a.sound())
```

Kutilgan natija:

```text
Miyov
Miyov
Vov
```

### 53-2. Yuzalar yig'indisi

Shart: Square(a) va Rect(a, b) da area() yozing. total(shapes) yuzalar yig'indisini qaytarsin.

**1-test.** Tekshiradi: har bir shaklning area() metodi to'g'ri.

```python
print(Square(4).area(), Rect(3, 6).area())
```

Kutilgan natija:

```text
16 18
```

**2-test.** Tekshiradi: bo'sh ro'yxatning yig'indisi 0.

```python
print(total([]))
```

Kutilgan natija:

```text
0
```

**3-test.** Tekshiradi: shakllar soni va tartibi boshqacha bo'lsa ham to'g'ri.

```python
print(total([Rect(1, 2), Rect(3, 4), Square(5), Square(1)]))
```

Kutilgan natija:

```text
40
```

### 53-3. Metodni qayta yozish

Shart: Penguin(Bird): move() "suzadi" qaytarsin.

**1-test.** Tekshiradi: Penguin Bird dan meros olgan.

```python
print(issubclass(Penguin, Bird), Penguin().move())
```

Kutilgan natija:

```text
True suzadi
```

**2-test.** Tekshiradi: aralash ro'yxatda har biri o'zicha harakat qiladi.

```python
for b in [Penguin(), Bird(), Penguin()]:
    print(b.move())
```

Kutilgan natija:

```text
suzadi
uchadi
suzadi
```

**3-test.** Tekshiradi: Penguin dan meros olgan klass ham suzadi.

```python
class Bolakay(Penguin):
    pass

print(Bolakay().move())
```

Kutilgan natija:

```text
suzadi
```

### 53-4. To'lov turlari

Shart: Cash va Card klasslarida pay(x) yozing: Cash x ni, Card x + 1% ni qaytarsin.

**1-test.** Tekshiradi: boshqa summa bilan ham to'g'ri.

```python
print(Cash().pay(700), f"{Card().pay(1000):.2f}")
```

Kutilgan natija:

```text
700 1010.00
```

**2-test.** Tekshiradi: kartada tiyinlar yo'qolmaydi.

```python
print(f"{Card().pay(50):.2f}")
```

Kutilgan natija:

```text
50.50
```

**3-test.** Tekshiradi: summa 0 bo'lsa, ustama ham 0.

```python
print(Cash().pay(0), f"{Card().pay(0):.2f}")
```

Kutilgan natija:

```text
0 0.00
```

## 54-dars: Inkapsulyatsiya

### 54-1. Protected atribut

Shart: Car(speed) tezlikni _speed atributida saqlasin.

**1-test.** Tekshiradi: boshqa tezlik ham saqlanadi.

```python
c = Car(120)
print(c._speed)
```

Kutilgan natija:

```text
120
```

**2-test.** Tekshiradi: tezlik 0 bo'lsa ham saqlanadi.

```python
print(Car(0)._speed)
```

Kutilgan natija:

```text
0
```

**3-test.** Tekshiradi: har bir mashinaning o'z tezligi bor.

```python
a = Car(60)
b = Car(80)
print(a._speed, b._speed)
```

Kutilgan natija:

```text
60 80
```

### 54-2. Private atribut

Shart: Safe(code): kod __code da saqlansin. check(x) to'g'ri bo'lsa True qaytarsin.

**1-test.** Tekshiradi: faqat to'liq mos kod to'g'ri hisoblanadi.

```python
s = Safe("7788")
print(s.check("77"), s.check("7788"))
```

Kutilgan natija:

```text
False True
```

**2-test.** Tekshiradi: kod __code nomli private atributda turibdi.

```python
s = Safe("55")
print(hasattr(s, "_Safe__code"))
```

Kutilgan natija:

```text
True
```

**3-test.** Tekshiradi: har bir seyfning o'z kodi bor.

```python
a = Safe("1")
b = Safe("2")
print(a.check("1"), a.check("2"), b.check("2"))
```

Kutilgan natija:

```text
True False True
```

### 54-3. Faqat o'qish metodi

Shart: Wallet: __money = 50. get_money() uni qaytarsin.

**1-test.** Tekshiradi: pul __money nomli private atributda turibdi.

```python
w = Wallet()
print(hasattr(w, "_Wallet__money"), w.get_money())
```

Kutilgan natija:

```text
True 50
```

**2-test.** Tekshiradi: get_money() pulni faqat ko'rsatadi, kamaytirmaydi.

```python
w = Wallet()
print(w.get_money())
print(w.get_money())
```

Kutilgan natija:

```text
50
50
```

**3-test.** Tekshiradi: get_money() tayyor 50 ni emas, atribut qiymatini qaytaradi.

```python
w = Wallet()
w._Wallet__money = 80
print(w.get_money())
```

Kutilgan natija:

```text
80
```

### 54-4. Himoyalangan balans

Shart: Bank: __balance = 0. add(x) faqat x > 0 bo'lsa qo'shsin. balance() qaytarsin.

**1-test.** Tekshiradi: bir necha marta qo'shish yig'iladi, manfiy son hisobga olinmaydi.

```python
b = Bank()
b.add(10)
b.add(20)
b.add(-5)
b.add(5)
print(b.balance())
```

Kutilgan natija:

```text
35
```

**2-test.** Tekshiradi: yangi hisobda 0, add(0) hech narsani o'zgartirmaydi.

```python
b = Bank()
print(b.balance())
b.add(0)
print(b.balance())
```

Kutilgan natija:

```text
0
0
```

**3-test.** Tekshiradi: ikki bank hisobi bir-biriga bog'liq emas.

```python
a = Bank()
b = Bank()
a.add(7)
print(a.balance(), b.balance())
```

Kutilgan natija:

```text
7 0
```

**4-test.** Tekshiradi: balans __balance nomli private atributda turibdi.

```python
print(hasattr(Bank(), "_Bank__balance"))
```

Kutilgan natija:

```text
True
```

### 54-5. Private metod

Shart: Robot: __secret() "42" qaytarsin; tell() uni chaqirib "Kod: 42" qaytarsin.

**1-test.** Tekshiradi: private metod bor va matn qaytaradi.

```python
r = Robot()
print(r._Robot__secret() + "!")
```

Kutilgan natija:

```text
42!
```

**2-test.** Tekshiradi: tell() kodni __secret() dan oladi.

```python
def yangi(*args):
    return "77"

Robot._Robot__secret = yangi
print(Robot().tell())
```

Kutilgan natija:

```text
Kod: 77
```

**3-test.** Tekshiradi: tell() matnni chop etmaydi, qaytaradi.

```python
matn = Robot().tell()
print(matn.upper())
```

Kutilgan natija:

```text
KOD: 42
```

## 55-dars: Getter va Setter

### 55-1. @property

Shart: Person(first, last): full xossasi "Ali Valiyev" qaytarsin (qavssiz chaqiriladi).

**1-test.** Tekshiradi: boshqa ism va familiya bilan ham ishlaydi.

```python
print(Person("Lola", "Karimova").full)
```

Kutilgan natija:

```text
Lola Karimova
```

**2-test.** Tekshiradi: har bir obyekt o'z ismini qaytaradi.

```python
a = Person("Olim", "Aliyev")
b = Person("Sevara", "Umarova")
print(b.full)
print(a.full)
```

Kutilgan natija:

```text
Sevara Umarova
Olim Aliyev
```

### 55-2. Setter bilan tekshirish

Shart: Student.age: manfiy qiymat berilsa o'zgarmasin.

**1-test.** Tekshiradi: 0 manfiy emas, u saqlanadi, -1 esa uni o'zgartirmaydi.

```python
s = Student()
s.age = 0
s.age = -1
print(s.age)
```

Kutilgan natija:

```text
0
```

**2-test.** Tekshiradi: boshlang'ich qiymat o'qiladi, -1 uni o'zgartirmaydi.

```python
s = Student()
print(s.age)
s.age = -1
print(s.age)
```

Kutilgan natija:

```text
10
10
```

**3-test.** Tekshiradi: bir necha marta o'zgartirganda oxirgi to'g'ri qiymat qoladi.

```python
s = Student()
s.age = 12
s.age = -100
s.age = 18
s.age = -5
print(s.age)
```

Kutilgan natija:

```text
18
```

**4-test.** Tekshiradi: ikki o'quvchining yoshi alohida.

```python
a = Student()
b = Student()
a.age = 20
print(a.age, b.age)
```

Kutilgan natija:

```text
20 10
```

### 55-3. ValueError

Shart: Product.price setter: 0 dan kichik bo'lsa ValueError chiqarsin.

**1-test.** Tekshiradi: 0 xato emas, -1 esa xato va narx o'zgarmaydi.

```python
p = Product()
p.price = 0
try:
    p.price = -1
except ValueError:
    print("ushlandi", p.price)
```

Kutilgan natija:

```text
ushlandi 0
```

**2-test.** Tekshiradi: boshlang'ich narx o'qiladi, to'g'ri qiymat saqlanadi.

```python
p = Product()
print(p.price)
p.price = 15
print(p.price)
```

Kutilgan natija:

```text
0
15
```

**3-test.** Tekshiradi: 0 dan ozgina kichik son ham xato.

```python
p = Product()
p.price = 7.5
try:
    p.price = -0.5
except ValueError:
    print("ushlandi", p.price)
```

Kutilgan natija:

```text
ushlandi 7.5
```

### 55-4. Faqat o'qiladigan xossa

Shart: Square(a): area xossasi a*a qaytarsin, uni o'zgartirib bo'lmasin.

**1-test.** Tekshiradi: boshqa tomonlar bilan ham to'g'ri.

```python
print(Square(3).area, Square(10).area)
```

Kutilgan natija:

```text
9 100
```

**2-test.** Tekshiradi: o'zgartirishga uringandan keyin ham yuza avvalgidek.

```python
s = Square(4)
try:
    s.area = 99
except AttributeError:
    print("ushlandi", s.area)
```

Kutilgan natija:

```text
ushlandi 16
```

**3-test.** Tekshiradi: tomon 0 yoki kasr son bo'lganda ham ishlaydi.

```python
print(Square(0).area, Square(1.5).area)
```

Kutilgan natija:

```text
0 2.25
```

## 56-dars: Dunder metodlar

### 56-1. __str__

Shart: Book(title): print(book) "Kitob: Python" chiqarsin.

**1-test.** Tekshiradi: boshqa nom bilan ham ishlaydi.

```python
print(Book("Alifbo"))
```

Kutilgan natija:

```text
Kitob: Alifbo
```

**2-test.** Tekshiradi: str() matn qaytaradi, uni boshqa matnga qo'shish mumkin.

```python
matn = str(Book("Ona tili"))
print(matn + "!")
```

Kutilgan natija:

```text
Kitob: Ona tili!
```

**3-test.** Tekshiradi: har bir kitob o'z nomini chiqaradi.

```python
for b in [Book("Fizika"), Book("Kimyo")]:
    print(b)
```

Kutilgan natija:

```text
Kitob: Fizika
Kitob: Kimyo
```

### 56-2. __repr__

Shart: Point(x, y): ro'yxatda chiqarilganda Point(1, 2) ko'rinsin.

**1-test.** Tekshiradi: bir nechta nuqta, manfiy va 0 koordinata bilan.

```python
print([Point(9, 4), Point(-5, 0)])
```

Kutilgan natija:

```text
[Point(9, 4), Point(-5, 0)]
```

**2-test.** Tekshiradi: repr() ham shu ko'rinishni qaytaradi.

```python
print(repr(Point(10, 20)))
```

Kutilgan natija:

```text
Point(10, 20)
```

**3-test.** Tekshiradi: lug'at ichida ham shunday ko'rinadi.

```python
print({"a": Point(7, 8)})
```

Kutilgan natija:

```text
{'a': Point(7, 8)}
```

### 56-3. __len__

Shart: Playlist(songs): len(playlist) qo'shiqlar sonini qaytarsin.

**1-test.** Tekshiradi: bo'sh playlist uzunligi 0.

```python
print(len(Playlist([])))
```

Kutilgan natija:

```text
0
```

**2-test.** Tekshiradi: bir xil nomli qo'shiqlar ham sanaladi.

```python
print(len(Playlist(["Bahor", "Yoz", "Bahor", "Bahor"])))
```

Kutilgan natija:

```text
4
```

**3-test.** Tekshiradi: qo'shiq qo'shilsa, uzunlik ham o'zgaradi.

```python
p = Playlist(["a"])
p.songs.append("b")
print(len(p))
```

Kutilgan natija:

```text
2
```

### 56-4. __add__

Shart: Money(n): ikki obyektni + qilganda yangi Money hosil bo'lsin.

**1-test.** Tekshiradi: boshqa sonlar bilan ham to'g'ri qo'shadi.

```python
c = Money(100) + Money(250)
print(c.n)
```

Kutilgan natija:

```text
350
```

**2-test.** Tekshiradi: natija yangi obyekt, eski ikkitasi o'zgarmaydi.

```python
a = Money(3)
b = Money(4)
c = a + b
print(c is a, c is b, a.n, b.n)
```

Kutilgan natija:

```text
False False 3 4
```

**3-test.** Tekshiradi: natijani yana qo'shish mumkin.

```python
c = Money(1) + Money(2) + Money(3)
print(type(c).__name__, c.n)
```

Kutilgan natija:

```text
Money 6
```

### 56-5. __eq__

Shart: User(id): id lari bir xil obyektlar == bo'lsin.

**1-test.** Tekshiradi: boshqa id lar bilan ham to'g'ri.

```python
print(User(5) == User(6), User(5) == User(5))
```

Kutilgan natija:

```text
False True
```

**2-test.** Tekshiradi: != ham to'g'ri ishlaydi.

```python
print(User(3) != User(3))
print(User(3) != User(4))
```

Kutilgan natija:

```text
False
True
```

**3-test.** Tekshiradi: katta sonli id lar ham qiymati bo'yicha solishtiriladi.

```python
n = 1000
print(User(n * 1000) == User(n * 1000))
```

Kutilgan natija:

```text
True
```

**4-test.** Tekshiradi: ro'yxatda bir xil id li obyektlarni sanash mumkin.

```python
users = [User(1), User(2), User(1)]
print(users.count(User(1)))
```

Kutilgan natija:

```text
2
```

## 57-dars: Modullar

### 57-1. import math

Shart: root(x) funksiyasi math modulidan foydalanib ildiz qaytarsin.

**1-test.** Tekshiradi: boshqa sonlar va 0 bilan ham ishlaydi.

```python
print(root(144), root(0))
```

Kutilgan natija:

```text
12.0 0.0
```

**2-test.** Tekshiradi: 1 dan kichik sonning ildizi ham to'g'ri.

```python
print(root(0.25), root(1))
```

Kutilgan natija:

```text
0.5 1.0
```

**3-test.** Tekshiradi: butun chiqmaydigan ildiz yaxlitlab yuborilmaydi.

```python
print(f"{root(2):.3f}")
```

Kutilgan natija:

```text
1.414
```

### 57-2. from ... import

Shart: math modulidan faqat factorial ni import qiling va f(n) da ishlating.

**1-test.** Tekshiradi: 0! va 1! ham to'g'ri.

```python
print(f(0), f(1), f(6))
```

Kutilgan natija:

```text
1 1 720
```

**2-test.** Tekshiradi: faqat factorial import qilingan, butun math emas.

```python
print("math" in globals(), "sqrt" in globals(), factorial(4))
```

Kutilgan natija:

```text
False False 24
```

**3-test.** Tekshiradi: factorial aynan math modulidan olingan.

```python
print(factorial.__module__, f(10))
```

Kutilgan natija:

```text
math 3628800
```

### 57-3. Taxallus (as)

Shart: math modulini m nomi bilan import qiling. up(x) sonni yuqoriga yaxlitlasin.

**1-test.** Tekshiradi: butun son o'zgarmaydi, kichik kasr 1 ga yaxlitlanadi.

```python
print(up(7), up(0.1))
```

Kutilgan natija:

```text
7 1
```

**2-test.** Tekshiradi: manfiy son ham yuqoriga yaxlitlanadi.

```python
print(up(-2.5), up(-3))
```

Kutilgan natija:

```text
-2 -3
```

**3-test.** Tekshiradi: m aynan math moduli.

```python
print(m.__name__, m.sqrt(16))
```

Kutilgan natija:

```text
math 4.0
```

### 57-4. collections.Counter

Shart: top(text) eng ko'p uchragan harfni qaytarsin (Counter).

**1-test.** Tekshiradi: eng ko'p uchragan harf alifboda birinchi emas.

```python
print(top("kakku"))
```

Kutilgan natija:

```text
k
```

**2-test.** Tekshiradi: bitta harfli matn.

```python
print(top("z"))
```

Kutilgan natija:

```text
z
```

**3-test.** Tekshiradi: eng ko'p harf matn oxirida yoki boshida bo'lishi mumkin.

```python
print(top("xyyzzz"), top("ddda"))
```

Kutilgan natija:

```text
z d
```

## 58-dars: Fayllar

### 58-1. Faylga yozish

Shart: save(text) matnni note.txt fayliga yozsin (with open).

**1-test.** Tekshiradi: boshqa matn ham yoziladi.

```python
save("Kod yozamiz")
with open("note.txt") as f:
    print(f.read())
```

Kutilgan natija:

```text
Kod yozamiz
```

**2-test.** Tekshiradi: bir necha qatorli matn to'liq yoziladi.

```python
save("bir\nikki\nuch")
with open("note.txt") as f:
    print(f.read())
```

Kutilgan natija:

```text
bir
ikki
uch
```

**3-test.** Tekshiradi: yozilgan matnni o'qib, u bilan ishlash mumkin.

```python
save("123")
with open("note.txt") as f:
    print(int(f.read()) + 1)
```

Kutilgan natija:

```text
124
```

### 58-2. Qatorlarni sanash

Shart: count_lines(path) fayldagi qatorlar sonini qaytarsin.

**1-test.** Tekshiradi: bo'sh faylda 0 ta qator.

```python
open("bosh.txt", "w").close()
print(count_lines("bosh.txt"))
```

Kutilgan natija:

```text
0
```

**2-test.** Tekshiradi: so'zlar emas, qatorlar sanaladi.

```python
with open("gap.txt", "w") as f:
    f.write("Salom dunyo\nBugun havo yaxshi\n")
print(count_lines("gap.txt"))
```

Kutilgan natija:

```text
2
```

**3-test.** Tekshiradi: oxirgi qatordan keyin yangi qator belgisi bo'lmasa ham sanaladi.

```python
with open("ism.txt", "w") as f:
    f.write("Ali\nVali\nLola\nOlim")
print(count_lines("ism.txt"))
```

Kutilgan natija:

```text
4
```

### 58-3. Oxiriga qo'shish

Shart: add(line) log.txt oxiriga yangi qator qo'shsin (eski matn o'chmasin).

**1-test.** Tekshiradi: faylda oldindan bor matn o'chmaydi.

```python
with open("log.txt", "w") as f:
    f.write("eski\n")
add("yangi")
print(open("log.txt").read().split())
```

Kutilgan natija:

```text
['eski', 'yangi']
```

**2-test.** Tekshiradi: har bir yozuv alohida qatorda turadi.

```python
open("log.txt", "w").close()
add("Ali keldi")
add("Lola ketdi")
for qator in open("log.txt"):
    if qator.strip():
        print(qator.strip())
```

Kutilgan natija:

```text
Ali keldi
Lola ketdi
```

**3-test.** Tekshiradi: ko'p marta chaqirilganda tartib saqlanadi.

```python
open("log.txt", "w").close()
for i in [3, 1, 2, 1]:
    add(str(i))
print(open("log.txt").read().split())
```

Kutilgan natija:

```text
['3', '1', '2', '1']
```

### 58-4. Sonlar yig'indisi

Shart: total(path): har qatorida bitta son bor fayldagi sonlar yig'indisini qaytarsin.

**1-test.** Tekshiradi: manfiy sonlar ham qo'shiladi.

```python
with open("m.txt", "w") as f:
    f.write("-5\n10\n-2\n")
print(total("m.txt"))
```

Kutilgan natija:

```text
3
```

**2-test.** Tekshiradi: fayl bo'sh bo'lsa, yig'indi 0.

```python
open("bosh.txt", "w").close()
print(total("bosh.txt"))
```

Kutilgan natija:

```text
0
```

**3-test.** Tekshiradi: boshqa fayl va kattaroq sonlar.

```python
with open("katta.txt", "w") as f:
    f.write("100\n200\n300\n400\n")
print(total("katta.txt"))
```

Kutilgan natija:

```text
1000
```

## 59-dars: JSON va CSV

### 59-1. dict -> JSON

Shart: to_json(d) lug'atni JSON matniga aylantirsin.

**1-test.** Tekshiradi: natijani JSON qilib qayta o'qish mumkin.

```python
import json
s = to_json({"ism": "Lola", "ballar": [5, 4]})
d = json.loads(s)
print(d["ism"], d["ballar"])
```

Kutilgan natija:

```text
Lola [5, 4]
```

**2-test.** Tekshiradi: True va None qiymatlari JSON qoidasi bilan yoziladi.

```python
import json
s = to_json({"a": True, "b": None})
print(json.loads(s))
```

Kutilgan natija:

```text
{'a': True, 'b': None}
```

**3-test.** Tekshiradi: matn ichidagi apostrof buzilmaydi.

```python
import json
s = to_json({"shahar": "Farg'ona"})
print(json.loads(s)["shahar"])
```

Kutilgan natija:

```text
Farg'ona
```

### 59-2. JSON -> dict

Shart: get_name(s) JSON matnidan "name" qiymatini qaytarsin.

**1-test.** Tekshiradi: name oxirida turgan bo'lsa ham topiladi.

```python
print(get_name('{"age": 13, "name": "Lola"}'))
```

Kutilgan natija:

```text
Lola
```

**2-test.** Tekshiradi: JSON bo'sh joysiz yozilgan bo'lsa ham ishlaydi.

```python
print(get_name('{"name":"Sardor","age":9}'))
```

Kutilgan natija:

```text
Sardor
```

**3-test.** Tekshiradi: ismda bo'sh joy va vergul bo'lsa ham to'liq qaytadi.

```python
print(get_name('{"name": "Valiyev, Ali", "age": 14}'))
```

Kutilgan natija:

```text
Valiyev, Ali
```

### 59-3. JSON fayl

Shart: save(d) lug'atni data.json ga yozsin, load() uni o'qib qaytarsin.

**1-test.** Tekshiradi: matn va ro'yxatli lug'at o'zgarmay qaytadi.

```python
save({"ism": "Lola", "ballar": [5, 4]})
d = load()
print(d["ism"], d["ballar"])
```

Kutilgan natija:

```text
Lola [5, 4]
```

**2-test.** Tekshiradi: qayta saqlanganda oxirgi lug'at o'qiladi.

```python
save({"a": 1})
save({"b": 2})
print(load())
```

Kutilgan natija:

```text
{'b': 2}
```

**3-test.** Tekshiradi: data.json ichida haqiqiy JSON bor.

```python
import json
save({"x": 7, "y": None})
with open("data.json") as f:
    print(json.load(f))
```

Kutilgan natija:

```text
{'x': 7, 'y': None}
```

**4-test.** Tekshiradi: load() lug'atni aynan fayldan o'qiydi.

```python
with open("data.json", "w") as f:
    f.write('{"k": 3}')
print(load())
```

Kutilgan natija:

```text
{'k': 3}
```

### 59-4. CSV o'qish

Shart: names(text): "name,age" sarlavhali CSV matnidan ismlar ro'yxatini qaytarsin.

**1-test.** Tekshiradi: bitta qatorli CSV.

```python
print(names("name,age\nOlim,10"))
```

Kutilgan natija:

```text
['Olim']
```

**2-test.** Tekshiradi: faqat sarlavha bo'lsa, ro'yxat bo'sh.

```python
print(names("name,age"))
```

Kutilgan natija:

```text
[]
```

**3-test.** Tekshiradi: tartib va takrorlangan ismlar saqlanadi.

```python
print(names("name,age\nVali,15\nAli,12\nVali,9"))
```

Kutilgan natija:

```text
['Vali', 'Ali', 'Vali']
```
