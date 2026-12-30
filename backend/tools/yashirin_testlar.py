"""50 ta tayyor topshiriqning yashirin testlari. O'quvchilarga ko'rsatilmaydi.

Kalit: topshiriq id si (dars-tartib raqami). Har bir test: (nimani tekshiradi, tekshiruv kodi, kutilgan natija).
O'zgartirgandan keyin (backend/ ichida): python3 tools/build_library.py && python3 tools/tekshir_testlar.py
"""

TESTLAR = {
    # ---------- 49-dars: Class va Object ----------
    "49-1": [
        ("brand klassning o'zida ham bor, faqat obyektda emas",
         r"""print(Car.brand, Car().brand)""",
         "BMW BMW"),
        ("bitta obyektdagi o'zgarish klassga va boshqa obyektga ta'sir qilmaydi",
         r"""a = Car()
b = Car()
a.brand = "Audi"
print(a.brand, b.brand, Car.brand)""",
         "Audi BMW BMW"),
        ("klass atributi o'zgarsa, obyekt yangi qiymatni ko'radi",
         r"""c = Car()
eski = c.brand
Car.brand = "Kia"
print(eski, c.brand)""",
         "BMW Kia"),
    ],
    "49-2": [
        ("legs klass atributi, yangi obyektda ham bor",
         r"""print(Dog.legs, Dog().legs)""",
         "4 4"),
        ("d1 va d2 ikkalasi ham Dog obyekti",
         r"""print(isinstance(d1, Dog), isinstance(d2, Dog))""",
         "True True"),
        ("d1 dagi o'zgarish d2 ga ta'sir qilmaydi",
         r"""d1.legs = 3
print(d1.legs, d2.legs)""",
         "3 4"),
    ],
    "49-3": [
        ("b aynan Book klassining obyekti",
         r"""print(isinstance(b, Book), b.title)""",
         "True Python"),
        ("title klassga emas, obyektning o'ziga berilgan",
         r"""print("title" in b.__dict__)""",
         "True"),
        ("title oddiy matn, uni o'zgartirish mumkin",
         r"""b.title = b.title + " 3"
print(b.title)""",
         "Python 3"),
    ],
    "49-4": [
        ("klass atributining o'zi o'zgargan",
         r"""print(User.role, User().role)""",
         "teacher teacher"),
        ("bitta obyektdagi o'zgarish boshqasiga ta'sir qilmaydi",
         r"""a = User()
b = User()
a.role = "admin"
print(a.role, b.role)""",
         "admin teacher"),
        ("klass atributi yana o'zgarsa, yangi obyekt uni ko'radi",
         r"""eski = User.role
User.role = "director"
print(eski, User().role)""",
         "teacher director"),
    ],
    "49-5": [
        ("points ro'yxat (list) va undagi har bir element Point",
         r"""print(isinstance(points, list))
for p in points:
    print(type(p).__name__)""",
         "True\nPoint\nPoint\nPoint"),
        ("ro'yxatdan bitta obyekt olinsa, ikkitasi qoladi",
         r"""p = points.pop()
print(len(points), isinstance(p, Point))""",
         "2 True"),
    ],

    # ---------- 50-dars: __init__ va self ----------
    "50-1": [
        ("boshqa qiymatlar bilan ham ishlaydi",
         r"""s = Student("Lola", 9)
print(s.name, s.age)""",
         "Lola 9"),
        ("ikki o'quvchining ma'lumotlari aralashmaydi",
         r"""a = Student("Olim", 12)
b = Student("Sevara", 14)
print(a.name, a.age)
print(b.name, b.age)""",
         "Olim 12\nSevara 14"),
        ("age son bo'lib saqlanadi va uni o'zgartirish mumkin",
         r"""s = Student("Madina", 14)
s.age = s.age + 1
print(s.name, s.age)""",
         "Madina 15"),
    ],
    "50-2": [
        ("price berilmasa 100, model esa saqlanadi",
         r"""p = Phone("Galaxy")
print(p.model, p.price)""",
         "Galaxy 100"),
        ("price nomi bilan berilsa ham ishlaydi",
         r"""p = Phone("Redmi", price=300)
print(p.model, p.price)""",
         "Redmi 300"),
        ("price 0 berilsa, 100 emas, 0 saqlanadi",
         r"""a = Phone("Eski", 0)
b = Phone("Yangi")
print(a.price, b.price)""",
         "0 100"),
    ],
    "50-3": [
        ("boshqa o'lchamlar bilan ham to'g'ri hisoblaydi",
         r"""r = Rect(7, 2)
print(r.area)""",
         "14"),
        ("har bir obyektning o'z area qiymati bor",
         r"""a = Rect(2, 3)
b = Rect(10, 10)
print(a.area, b.area)""",
         "6 100"),
        ("tomon 0 yoki kasr son bo'lganda ham ishlaydi",
         r"""print(Rect(0, 5).area, Rect(1.5, 2).area)""",
         "0 3.0"),
    ],
    "50-4": [
        ("yangi jamoaning members ro'yxati bo'sh",
         r"""t = Team("Lochin")
print(t.members, len(t.members))""",
         "[] 0"),
        ("ikkinchi jamoaga qo'shilganlar birinchisida paydo bo'lmaydi",
         r"""a = Team("A")
b = Team("B")
b.members.append("Soli")
b.members.append("Guli")
print(len(a.members), b.members)""",
         "0 ['Soli', 'Guli']"),
        ("oldingi jamoa to'lgandan keyin yaratilgan jamoa ham bo'sh",
         r"""a = Team("A")
a.members.append("Vali")
b = Team("A")
print(b.members, a.members)""",
         "[] ['Vali']"),
    ],
    "50-5": [
        ("boshida 0, bitta obyektdan keyin 1",
         r"""print(Player.count)
p = Player()
print(Player.count)""",
         "0\n1"),
        ("count umumiy: hamma obyekt bir xil sonni ko'radi",
         r"""a = Player()
b = Player()
print(a.count, b.count, Player.count)""",
         "2 2 2"),
        ("siklda yaratilgan obyektlar ham sanaladi",
         r"""for i in range(10):
    Player()
print(Player.count)""",
         "10"),
    ],

    # ---------- 51-dars: Klass metodlari ----------
    "51-1": [
        ("boshqa ism bilan ham ishlaydi",
         r"""print(Person("Lola").hello())""",
         "Salom, Lola"),
        ("har bir obyekt o'z ismini aytadi",
         r"""a = Person("Olim")
b = Person("Sevara")
print(b.hello())
print(a.hello())""",
         "Salom, Sevara\nSalom, Olim"),
        ("hello() matnni chop etmaydi, qaytaradi",
         r"""matn = Person("Vali").hello()
print(matn.upper())""",
         "SALOM, VALI"),
    ],
    "51-2": [
        ("yangi hisoblagich 0 dan boshlanadi",
         r"""c = Counter()
print(c.value)
c.inc()
print(c.value)""",
         "0\n1"),
        ("ikki hisoblagich bir-biriga bog'liq emas",
         r"""a = Counter()
b = Counter()
a.inc()
a.inc()
a.inc()
b.inc()
print(a.value, b.value)""",
         "3 1"),
        ("inc() ko'p marta chaqirilganda ham to'g'ri sanaydi",
         r"""c = Counter()
for i in range(100):
    c.inc()
print(c.value)""",
         "100"),
    ],
    "51-3": [
        ("balansdagi hamma pulni yechib olish mumkin",
         r"""a = Account()
a.deposit(50)
print(a.withdraw(50), a.balance)""",
         "True 0"),
        ("bo'sh hisobdan pul yechilmaydi",
         r"""a = Account()
print(a.balance, a.withdraw(10), a.balance)""",
         "0 False 0"),
        ("bir necha marta qo'shish yig'iladi, hisoblar alohida",
         r"""a = Account()
b = Account()
a.deposit(30)
a.deposit(20)
b.deposit(5)
print(a.balance, b.balance)""",
         "50 5"),
        ("ikkinchi yechishda qolgan pul hisobga olinadi",
         r"""a = Account()
a.deposit(100)
a.withdraw(60)
print(a.withdraw(60), a.balance)""",
         "False 40"),
    ],
    "51-4": [
        ("area() yuzani son qilib qaytaradi",
         r"""yuza = Circle(10).area()
print(f"{yuza:.2f}")""",
         "314.00"),
        ("info() boshqa radius bilan ham to'g'ri",
         r"""print(Circle(1).info())""",
         "Yuza: 3.14"),
    ],
    "51-5": [
        ("32 F muzlash nuqtasi, 0 C",
         r"""print(Temp.from_f(32).c)""",
         "0.0"),
        ("manfiy harorat ham to'g'ri, natija Temp obyekti",
         r"""t = Temp.from_f(-40)
print(type(t).__name__, t.c)""",
         "Temp -40.0"),
        ("tayyor obyekt orqali chaqirilsa ham ishlaydi va uni o'zgartirmaydi",
         r"""t = Temp(20)
print(t.from_f(50).c, t.c)""",
         "10.0 20"),
        ("from_f aynan klass metodi",
         r"""print(type(Temp.__dict__["from_f"]).__name__)""",
         "classmethod"),
    ],

    # ---------- 52-dars: Vorislik ----------
    "52-1": [
        ("Cat obyekti Animal ham hisoblanadi",
         r"""c = Cat()
print(isinstance(c, Animal), c.eat())""",
         "True yeyapti"),
        ("Cat alohida klass, Animal ning ikkinchi nomi emas",
         r"""print(Cat is Animal, issubclass(Animal, Cat))""",
         "False False"),
        ("ikkala klassda ham eat() ishlaydi",
         r"""for x in [Animal(), Cat()]:
    print(type(x).__name__, x.eat())""",
         "Animal yeyapti\nCat yeyapti"),
    ],
    "52-2": [
        ("har bir o'quvchining o'z ismi va sinfi bor",
         r"""a = Student("Olim", 11)
b = Student("Sevara", 7)
print(a.name, a.grade)
print(b.name, b.grade)""",
         "Olim 11\nSevara 7"),
        ("Student Person dan meros olgan, teskarisi emas",
         r"""print(issubclass(Student, Person), isinstance(Person("Ali"), Student))""",
         "True False"),
        ("name ni ota klass konstruktori saqlaydi",
         r"""def yangi_init(self, name):
    self.name = name.upper()

Person.__init__ = yangi_init
print(Student("Lola", 9).name)""",
         "LOLA"),
    ],
    "52-3": [
        ("Truck Vehicle dan meros olgan",
         r"""print(issubclass(Truck, Vehicle), Truck().load())""",
         "True yuk ortildi"),
        ("load() faqat Truck da bor, Vehicle da yo'q",
         r"""print(hasattr(Truck, "load"), hasattr(Vehicle, "load"))""",
         "True False"),
        ("load() matnni chop etmaydi, qaytaradi",
         r"""matn = Truck().load()
print(matn.upper())""",
         "YUK ORTILDI"),
    ],
    "52-4": [
        ("ota klassdagi maosh o'zgarsa, natija ham o'zgaradi",
         r"""Employee.salary = lambda self: 2000
print(Manager().salary())""",
         "2500"),
        ("Manager Employee dan meros olgan",
         r"""print(issubclass(Manager, Employee), Manager().salary())""",
         "True 1500"),
        ("Manager dan meros olgan klassda ham ishlaydi",
         r"""class Boss(Manager):
    pass

print(Boss().salary())""",
         "1500"),
    ],
    "52-5": [
        ("Duck ikkala klassdan ham meros olgan",
         r"""print(issubclass(Duck, Flyer), issubclass(Duck, Swimmer))""",
         "True True"),
        ("berilgan ikki klass o'zgarmagan, bir-biridan meros olmagan",
         r"""print(hasattr(Flyer, "swim"), hasattr(Swimmer, "fly"), Duck().swim())""",
         "False False suzadi"),
        ("Duck obyekti Flyer lar qatorida ham ishlaydi",
         r"""for x in [Flyer(), Duck()]:
    print(isinstance(x, Swimmer), x.fly())""",
         "False uchadi\nTrue uchadi"),
    ],

    # ---------- 53-dars: Polimorfizm ----------
    "53-1": [
        ("har bir klass o'z ovozini beradi, tartibga bog'liq emas",
         r"""print(Cat().sound(), Dog().sound())""",
         "Miyov Vov"),
        ("sound() matnni chop etmaydi, qaytaradi",
         r"""print(Dog().sound() + "-" + Cat().sound())""",
         "Vov-Miyov"),
        ("aralash ro'yxatda ham ishlaydi",
         r"""for a in [Cat(), Cat(), Dog()]:
    print(a.sound())""",
         "Miyov\nMiyov\nVov"),
    ],
    "53-2": [
        ("har bir shaklning area() metodi to'g'ri",
         r"""print(Square(4).area(), Rect(3, 6).area())""",
         "16 18"),
        ("bo'sh ro'yxatning yig'indisi 0",
         r"""print(total([]))""",
         "0"),
        ("shakllar soni va tartibi boshqacha bo'lsa ham to'g'ri",
         r"""print(total([Rect(1, 2), Rect(3, 4), Square(5), Square(1)]))""",
         "40"),
    ],
    "53-3": [
        ("Penguin Bird dan meros olgan",
         r"""print(issubclass(Penguin, Bird), Penguin().move())""",
         "True suzadi"),
        ("aralash ro'yxatda har biri o'zicha harakat qiladi",
         r"""for b in [Penguin(), Bird(), Penguin()]:
    print(b.move())""",
         "suzadi\nuchadi\nsuzadi"),
        ("Penguin dan meros olgan klass ham suzadi",
         r"""class Bolakay(Penguin):
    pass

print(Bolakay().move())""",
         "suzadi"),
    ],
    "53-4": [
        ("boshqa summa bilan ham to'g'ri",
         r"""print(Cash().pay(700), f"{Card().pay(1000):.2f}")""",
         "700 1010.00"),
        ("kartada tiyinlar yo'qolmaydi",
         r"""print(f"{Card().pay(50):.2f}")""",
         "50.50"),
        ("summa 0 bo'lsa, ustama ham 0",
         r"""print(Cash().pay(0), f"{Card().pay(0):.2f}")""",
         "0 0.00"),
    ],

    # ---------- 54-dars: Inkapsulyatsiya ----------
    "54-1": [
        ("boshqa tezlik ham saqlanadi",
         r"""c = Car(120)
print(c._speed)""",
         "120"),
        ("tezlik 0 bo'lsa ham saqlanadi",
         r"""print(Car(0)._speed)""",
         "0"),
        ("har bir mashinaning o'z tezligi bor",
         r"""a = Car(60)
b = Car(80)
print(a._speed, b._speed)""",
         "60 80"),
    ],
    "54-2": [
        ("faqat to'liq mos kod to'g'ri hisoblanadi",
         r"""s = Safe("7788")
print(s.check("77"), s.check("7788"))""",
         "False True"),
        ("kod __code nomli private atributda turibdi",
         r"""s = Safe("55")
print(hasattr(s, "_Safe__code"))""",
         "True"),
        ("har bir seyfning o'z kodi bor",
         r"""a = Safe("1")
b = Safe("2")
print(a.check("1"), a.check("2"), b.check("2"))""",
         "True False True"),
    ],
    "54-3": [
        ("pul __money nomli private atributda turibdi",
         r"""w = Wallet()
print(hasattr(w, "_Wallet__money"), w.get_money())""",
         "True 50"),
        ("get_money() pulni faqat ko'rsatadi, kamaytirmaydi",
         r"""w = Wallet()
print(w.get_money())
print(w.get_money())""",
         "50\n50"),
        ("get_money() tayyor 50 ni emas, atribut qiymatini qaytaradi",
         r"""w = Wallet()
w._Wallet__money = 80
print(w.get_money())""",
         "80"),
    ],
    "54-4": [
        ("bir necha marta qo'shish yig'iladi, manfiy son hisobga olinmaydi",
         r"""b = Bank()
b.add(10)
b.add(20)
b.add(-5)
b.add(5)
print(b.balance())""",
         "35"),
        ("yangi hisobda 0, add(0) hech narsani o'zgartirmaydi",
         r"""b = Bank()
print(b.balance())
b.add(0)
print(b.balance())""",
         "0\n0"),
        ("ikki bank hisobi bir-biriga bog'liq emas",
         r"""a = Bank()
b = Bank()
a.add(7)
print(a.balance(), b.balance())""",
         "7 0"),
        ("balans __balance nomli private atributda turibdi",
         r"""print(hasattr(Bank(), "_Bank__balance"))""",
         "True"),
    ],
    "54-5": [
        ("private metod bor va matn qaytaradi",
         r"""r = Robot()
print(r._Robot__secret() + "!")""",
         "42!"),
        ("tell() kodni __secret() dan oladi",
         r"""def yangi(*args):
    return "77"

Robot._Robot__secret = yangi
print(Robot().tell())""",
         "Kod: 77"),
        ("tell() matnni chop etmaydi, qaytaradi",
         r"""matn = Robot().tell()
print(matn.upper())""",
         "KOD: 42"),
    ],

    # ---------- 55-dars: Getter / Setter ----------
    "55-1": [
        ("boshqa ism va familiya bilan ham ishlaydi",
         r"""print(Person("Lola", "Karimova").full)""",
         "Lola Karimova"),
        ("har bir obyekt o'z ismini qaytaradi",
         r"""a = Person("Olim", "Aliyev")
b = Person("Sevara", "Umarova")
print(b.full)
print(a.full)""",
         "Sevara Umarova\nOlim Aliyev"),
    ],
    "55-2": [
        ("0 manfiy emas, u saqlanadi, -1 esa uni o'zgartirmaydi",
         r"""s = Student()
s.age = 0
s.age = -1
print(s.age)""",
         "0"),
        ("boshlang'ich qiymat o'qiladi, -1 uni o'zgartirmaydi",
         r"""s = Student()
print(s.age)
s.age = -1
print(s.age)""",
         "10\n10"),
        ("bir necha marta o'zgartirganda oxirgi to'g'ri qiymat qoladi",
         r"""s = Student()
s.age = 12
s.age = -100
s.age = 18
s.age = -5
print(s.age)""",
         "18"),
        ("ikki o'quvchining yoshi alohida",
         r"""a = Student()
b = Student()
a.age = 20
print(a.age, b.age)""",
         "20 10"),
    ],
    "55-3": [
        ("0 xato emas, -1 esa xato va narx o'zgarmaydi",
         r"""p = Product()
p.price = 0
try:
    p.price = -1
except ValueError:
    print("ushlandi", p.price)""",
         "ushlandi 0"),
        ("boshlang'ich narx o'qiladi, to'g'ri qiymat saqlanadi",
         r"""p = Product()
print(p.price)
p.price = 15
print(p.price)""",
         "0\n15"),
        ("0 dan ozgina kichik son ham xato",
         r"""p = Product()
p.price = 7.5
try:
    p.price = -0.5
except ValueError:
    print("ushlandi", p.price)""",
         "ushlandi 7.5"),
    ],
    "55-4": [
        ("boshqa tomonlar bilan ham to'g'ri",
         r"""print(Square(3).area, Square(10).area)""",
         "9 100"),
        ("o'zgartirishga uringandan keyin ham yuza avvalgidek",
         r"""s = Square(4)
try:
    s.area = 99
except AttributeError:
    print("ushlandi", s.area)""",
         "ushlandi 16"),
        ("tomon 0 yoki kasr son bo'lganda ham ishlaydi",
         r"""print(Square(0).area, Square(1.5).area)""",
         "0 2.25"),
    ],

    # ---------- 56-dars: Dunder metodlar ----------
    "56-1": [
        ("boshqa nom bilan ham ishlaydi",
         r"""print(Book("Alifbo"))""",
         "Kitob: Alifbo"),
        ("str() matn qaytaradi, uni boshqa matnga qo'shish mumkin",
         r"""matn = str(Book("Ona tili"))
print(matn + "!")""",
         "Kitob: Ona tili!"),
        ("har bir kitob o'z nomini chiqaradi",
         r"""for b in [Book("Fizika"), Book("Kimyo")]:
    print(b)""",
         "Kitob: Fizika\nKitob: Kimyo"),
    ],
    "56-2": [
        ("bir nechta nuqta, manfiy va 0 koordinata bilan",
         r"""print([Point(9, 4), Point(-5, 0)])""",
         "[Point(9, 4), Point(-5, 0)]"),
        ("repr() ham shu ko'rinishni qaytaradi",
         r"""print(repr(Point(10, 20)))""",
         "Point(10, 20)"),
        ("lug'at ichida ham shunday ko'rinadi",
         r"""print({"a": Point(7, 8)})""",
         "{'a': Point(7, 8)}"),
    ],
    "56-3": [
        ("bo'sh playlist uzunligi 0",
         r"""print(len(Playlist([])))""",
         "0"),
        ("bir xil nomli qo'shiqlar ham sanaladi",
         r"""print(len(Playlist(["Bahor", "Yoz", "Bahor", "Bahor"])))""",
         "4"),
        ("qo'shiq qo'shilsa, uzunlik ham o'zgaradi",
         r"""p = Playlist(["a"])
p.songs.append("b")
print(len(p))""",
         "2"),
    ],
    "56-4": [
        ("boshqa sonlar bilan ham to'g'ri qo'shadi",
         r"""c = Money(100) + Money(250)
print(c.n)""",
         "350"),
        ("natija yangi obyekt, eski ikkitasi o'zgarmaydi",
         r"""a = Money(3)
b = Money(4)
c = a + b
print(c is a, c is b, a.n, b.n)""",
         "False False 3 4"),
        ("natijani yana qo'shish mumkin",
         r"""c = Money(1) + Money(2) + Money(3)
print(type(c).__name__, c.n)""",
         "Money 6"),
    ],
    "56-5": [
        ("boshqa id lar bilan ham to'g'ri",
         r"""print(User(5) == User(6), User(5) == User(5))""",
         "False True"),
        ("!= ham to'g'ri ishlaydi",
         r"""print(User(3) != User(3))
print(User(3) != User(4))""",
         "False\nTrue"),
        ("katta sonli id lar ham qiymati bo'yicha solishtiriladi",
         r"""n = 1000
print(User(n * 1000) == User(n * 1000))""",
         "True"),
        ("ro'yxatda bir xil id li obyektlarni sanash mumkin",
         r"""users = [User(1), User(2), User(1)]
print(users.count(User(1)))""",
         "2"),
    ],

    # ---------- 57-dars: Modullar ----------
    "57-1": [
        ("boshqa sonlar va 0 bilan ham ishlaydi",
         r"""print(root(144), root(0))""",
         "12.0 0.0"),
        ("1 dan kichik sonning ildizi ham to'g'ri",
         r"""print(root(0.25), root(1))""",
         "0.5 1.0"),
        ("butun chiqmaydigan ildiz yaxlitlab yuborilmaydi",
         r"""print(f"{root(2):.3f}")""",
         "1.414"),
    ],
    "57-2": [
        ("0! va 1! ham to'g'ri",
         r"""print(f(0), f(1), f(6))""",
         "1 1 720"),
        ("faqat factorial import qilingan, butun math emas",
         r"""print("math" in globals(), "sqrt" in globals(), factorial(4))""",
         "False False 24"),
        ("factorial aynan math modulidan olingan",
         r"""print(factorial.__module__, f(10))""",
         "math 3628800"),
    ],
    "57-3": [
        ("butun son o'zgarmaydi, kichik kasr 1 ga yaxlitlanadi",
         r"""print(up(7), up(0.1))""",
         "7 1"),
        ("manfiy son ham yuqoriga yaxlitlanadi",
         r"""print(up(-2.5), up(-3))""",
         "-2 -3"),
        ("m aynan math moduli",
         r"""print(m.__name__, m.sqrt(16))""",
         "math 4.0"),
    ],
    "57-4": [
        ("eng ko'p uchragan harf alifboda birinchi emas",
         r"""print(top("kakku"))""",
         "k"),
        ("bitta harfli matn",
         r"""print(top("z"))""",
         "z"),
        ("eng ko'p harf matn oxirida yoki boshida bo'lishi mumkin",
         r"""print(top("xyyzzz"), top("ddda"))""",
         "z d"),
    ],

    # ---------- 58-dars: Fayllar ----------
    "58-1": [
        ("boshqa matn ham yoziladi",
         r"""save("Kod yozamiz")
with open("note.txt") as f:
    print(f.read())""",
         "Kod yozamiz"),
        ("bir necha qatorli matn to'liq yoziladi",
         r"""save("bir\nikki\nuch")
with open("note.txt") as f:
    print(f.read())""",
         "bir\nikki\nuch"),
        ("yozilgan matnni o'qib, u bilan ishlash mumkin",
         r"""save("123")
with open("note.txt") as f:
    print(int(f.read()) + 1)""",
         "124"),
    ],
    "58-2": [
        ("bo'sh faylda 0 ta qator",
         r"""open("bosh.txt", "w").close()
print(count_lines("bosh.txt"))""",
         "0"),
        ("so'zlar emas, qatorlar sanaladi",
         r"""with open("gap.txt", "w") as f:
    f.write("Salom dunyo\nBugun havo yaxshi\n")
print(count_lines("gap.txt"))""",
         "2"),
        ("oxirgi qatordan keyin yangi qator belgisi bo'lmasa ham sanaladi",
         r"""with open("ism.txt", "w") as f:
    f.write("Ali\nVali\nLola\nOlim")
print(count_lines("ism.txt"))""",
         "4"),
    ],
    "58-3": [
        ("faylda oldindan bor matn o'chmaydi",
         r"""with open("log.txt", "w") as f:
    f.write("eski\n")
add("yangi")
print(open("log.txt").read().split())""",
         "['eski', 'yangi']"),
        ("har bir yozuv alohida qatorda turadi",
         r"""open("log.txt", "w").close()
add("Ali keldi")
add("Lola ketdi")
for qator in open("log.txt"):
    if qator.strip():
        print(qator.strip())""",
         "Ali keldi\nLola ketdi"),
        ("ko'p marta chaqirilganda tartib saqlanadi",
         r"""open("log.txt", "w").close()
for i in [3, 1, 2, 1]:
    add(str(i))
print(open("log.txt").read().split())""",
         "['3', '1', '2', '1']"),
    ],
    "58-4": [
        ("manfiy sonlar ham qo'shiladi",
         r"""with open("m.txt", "w") as f:
    f.write("-5\n10\n-2\n")
print(total("m.txt"))""",
         "3"),
        ("fayl bo'sh bo'lsa, yig'indi 0",
         r"""open("bosh.txt", "w").close()
print(total("bosh.txt"))""",
         "0"),
        ("boshqa fayl va kattaroq sonlar",
         r"""with open("katta.txt", "w") as f:
    f.write("100\n200\n300\n400\n")
print(total("katta.txt"))""",
         "1000"),
    ],

    # ---------- 59-dars: JSON va CSV ----------
    "59-1": [
        ("natijani JSON qilib qayta o'qish mumkin",
         r"""import json
s = to_json({"ism": "Lola", "ballar": [5, 4]})
d = json.loads(s)
print(d["ism"], d["ballar"])""",
         "Lola [5, 4]"),
        ("True va None qiymatlari JSON qoidasi bilan yoziladi",
         r"""import json
s = to_json({"a": True, "b": None})
print(json.loads(s))""",
         "{'a': True, 'b': None}"),
        ("matn ichidagi apostrof buzilmaydi",
         r"""import json
s = to_json({"shahar": "Farg'ona"})
print(json.loads(s)["shahar"])""",
         "Farg'ona"),
    ],
    "59-2": [
        ("name oxirida turgan bo'lsa ham topiladi",
         r"""print(get_name('{"age": 13, "name": "Lola"}'))""",
         "Lola"),
        ("JSON bo'sh joysiz yozilgan bo'lsa ham ishlaydi",
         r"""print(get_name('{"name":"Sardor","age":9}'))""",
         "Sardor"),
        ("ismda bo'sh joy va vergul bo'lsa ham to'liq qaytadi",
         r"""print(get_name('{"name": "Valiyev, Ali", "age": 14}'))""",
         "Valiyev, Ali"),
    ],
    "59-3": [
        ("matn va ro'yxatli lug'at o'zgarmay qaytadi",
         r"""save({"ism": "Lola", "ballar": [5, 4]})
d = load()
print(d["ism"], d["ballar"])""",
         "Lola [5, 4]"),
        ("qayta saqlanganda oxirgi lug'at o'qiladi",
         r"""save({"a": 1})
save({"b": 2})
print(load())""",
         "{'b': 2}"),
        ("data.json ichida haqiqiy JSON bor",
         r"""import json
save({"x": 7, "y": None})
with open("data.json") as f:
    print(json.load(f))""",
         "{'x': 7, 'y': None}"),
        ("load() lug'atni aynan fayldan o'qiydi",
         r"""with open("data.json", "w") as f:
    f.write('{"k": 3}')
print(load())""",
         "{'k': 3}"),
    ],
    "59-4": [
        ("bitta qatorli CSV",
         r"""print(names("name,age\nOlim,10"))""",
         "['Olim']"),
        ("faqat sarlavha bo'lsa, ro'yxat bo'sh",
         r"""print(names("name,age"))""",
         "[]"),
        ("tartib va takrorlangan ismlar saqlanadi",
         r"""print(names("name,age\nVali,15\nAli,12\nVali,9"))""",
         "['Vali', 'Ali', 'Vali']"),
    ],
}
