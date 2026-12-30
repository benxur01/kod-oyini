import io, os, sys, contextlib, tempfile, collections
T=[]
def t(lesson,title,task,starter,check,expected,solution):
    T.append(dict(lesson=lesson,title=title,task=task,starter=starter,check=check,expected=expected,solution=solution))

# 49 Class va Object
t(49,"Birinchi klass","Car klassini yarating, unda brand = \"BMW\" klass atributi bo'lsin.",
"class Car:\n    pass","c = Car()\nprint(c.brand)","BMW",'class Car:\n    brand = "BMW"')
t(49,"Ikki obyekt","Dog klassida legs = 4 atributi bo'lsin. d1 va d2 obyektlarini yarating.",
"class Dog:\n    pass","print(d1.legs, d2.legs, d1 is d2)","4 4 False","class Dog:\n    legs = 4\nd1 = Dog()\nd2 = Dog()")
t(49,"Obyektga atribut","Book klassidan b obyektini yarating va unga title = \"Python\" atributini bering.",
"class Book:\n    pass\n","print(b.title)","Python",'class Book:\n    pass\nb = Book()\nb.title = "Python"')
t(49,"Klass atributini o'zgartirish","User klassida role = \"student\". Klass atributini \"teacher\" ga o'zgartiring.",
'class User:\n    role = "student"\n',"print(User().role)","teacher",'class User:\n    role = "student"\nUser.role = "teacher"')
t(49,"Obyektlar ro'yxati","Point klassi berilgan. points ro'yxatida 3 ta Point obyekti bo'lsin.",
"class Point:\n    pass\n","print(len(points), all(isinstance(p, Point) for p in points))","3 True","class Point:\n    pass\npoints = [Point() for _ in range(3)]")

# 50 __init__ va self
t(50,"Konstruktor","Student klassi name va age ni qabul qilib, atribut sifatida saqlasin.",
"class Student:\n    pass",'s = Student("Ali", 15)\nprint(s.name, s.age)',"Ali 15","class Student:\n    def __init__(self, name, age):\n        self.name = name\n        self.age = age")
t(50,"Standart qiymat","Phone(model, price=100): price berilmasa 100 bo'lsin.",
"class Phone:\n    pass",'a = Phone("A1")\nb = Phone("B2", 250)\nprint(a.price, b.price, b.model)',"100 250 B2","class Phone:\n    def __init__(self, model, price=100):\n        self.model = model\n        self.price = price")
t(50,"Hisoblangan atribut","Rect(w, h) obyekt yaratilganda area = w * h atributini ham saqlasin.",
"class Rect:\n    pass","print(Rect(3, 4).area, Rect(5, 5).area)","12 25","class Rect:\n    def __init__(self, w, h):\n        self.w = w\n        self.h = h\n        self.area = w * h")
t(50,"Bo'sh ro'yxat","Team(name): har bir obyektda o'zining bo'sh members ro'yxati bo'lsin.",
"class Team:\n    pass",'a = Team("A")\nb = Team("B")\na.members.append("Vali")\nprint(a.members, b.members)',"['Vali'] []","class Team:\n    def __init__(self, name):\n        self.name = name\n        self.members = []")
t(50,"Obyektlarni sanash","Player yaratilgan sari Player.count klass atributi 1 taga oshsin.",
"class Player:\n    count = 0","Player(); Player(); Player()\nprint(Player.count)","3","class Player:\n    count = 0\n    def __init__(self):\n        Player.count += 1")

# 51 Metodlar
t(51,"Salomlashish","Person(name) klassiga hello() metodini yozing: \"Salom, Ali\" qaytarsin.",
"class Person:\n    def __init__(self, name):\n        self.name = name\n",'print(Person("Ali").hello())',"Salom, Ali",'class Person:\n    def __init__(self, name):\n        self.name = name\n    def hello(self):\n        return f"Salom, {self.name}"')
t(51,"Hisoblagich","Counter klassi: value 0 dan boshlanadi, inc() uni 1 ga oshiradi.",
"class Counter:\n    pass","c = Counter()\nc.inc(); c.inc()\nprint(c.value)","2","class Counter:\n    def __init__(self):\n        self.value = 0\n    def inc(self):\n        self.value += 1")
t(51,"Bank hisobi","Account: balance = 0. deposit(x) qo'shadi; withdraw(x) pul yetsa ayirib True, aks holda False qaytaradi.",
"class Account:\n    pass","a = Account()\na.deposit(100)\nprint(a.withdraw(150), a.withdraw(40), a.balance)","False True 60","class Account:\n    def __init__(self):\n        self.balance = 0\n    def deposit(self, x):\n        self.balance += x\n    def withdraw(self, x):\n        if x > self.balance:\n            return False\n        self.balance -= x\n        return True")
t(51,"Metod ichida metod","Circle(r): area() = 3.14 * r * r; info() \"Yuza: 12.56\" ko'rinishida qaytarsin (2 xona).",
"class Circle:\n    def __init__(self, r):\n        self.r = r\n","print(Circle(2).info())","Yuza: 12.56",'class Circle:\n    def __init__(self, r):\n        self.r = r\n    def area(self):\n        return 3.14 * self.r * self.r\n    def info(self):\n        return f"Yuza: {self.area():.2f}"')
t(51,"@classmethod","Temp klassida from_f(f) klass metodi Farengeytdan Temp(c) obyekt yaratsin: c = (f-32)*5/9.",
"class Temp:\n    def __init__(self, c):\n        self.c = c\n","print(Temp.from_f(212).c)","100.0","class Temp:\n    def __init__(self, c):\n        self.c = c\n    @classmethod\n    def from_f(cls, f):\n        return cls((f - 32) * 5 / 9)")

# 52 Vorislik
t(52,"Meros olish","Animal klassidan Cat klassini yarating (bo'sh bo'lsa ham eat() ishlasin).",
'class Animal:\n    def eat(self):\n        return "yeyapti"\n',"print(Cat().eat(), issubclass(Cat, Animal))","yeyapti True",'class Animal:\n    def eat(self):\n        return "yeyapti"\nclass Cat(Animal):\n    pass')
t(52,"super()","Student(Person): name va grade saqlasin, name uchun super().__init__ ishlating.",
"class Person:\n    def __init__(self, name):\n        self.name = name\n",'s = Student("Lola", 9)\nprint(s.name, s.grade, isinstance(s, Person))',"Lola 9 True","class Person:\n    def __init__(self, name):\n        self.name = name\nclass Student(Person):\n    def __init__(self, name, grade):\n        super().__init__(name)\n        self.grade = grade")
t(52,"Metod qo'shish","Vehicle dan Truck yarating va unga load() metodini qo'shing: \"yuk ortildi\".",
'class Vehicle:\n    def move(self):\n        return "yuryapti"\n',"x = Truck()\nprint(x.move())\nprint(x.load())","yuryapti\nyuk ortildi",'class Vehicle:\n    def move(self):\n        return "yuryapti"\nclass Truck(Vehicle):\n    def load(self):\n        return "yuk ortildi"')
t(52,"Ota metodini kengaytirish","Manager(Employee): salary() ota natijasiga 500 qo'shib qaytarsin (super()).",
"class Employee:\n    def salary(self):\n        return 1000\n","print(Manager().salary(), Employee().salary())","1500 1000","class Employee:\n    def salary(self):\n        return 1000\nclass Manager(Employee):\n    def salary(self):\n        return super().salary() + 500")
t(52,"Ikki ota klass","Duck klassi Flyer va Swimmer dan meros olsin.",
'class Flyer:\n    def fly(self):\n        return "uchadi"\nclass Swimmer:\n    def swim(self):\n        return "suzadi"\n',"d = Duck()\nprint(d.fly(), d.swim())","uchadi suzadi",'class Flyer:\n    def fly(self):\n        return "uchadi"\nclass Swimmer:\n    def swim(self):\n        return "suzadi"\nclass Duck(Flyer, Swimmer):\n    pass')

# 53 Polimorfizm
t(53,"Turli ovozlar","Dog va Cat klasslarida sound() metodi: \"Vov\" va \"Miyov\".",
"class Dog:\n    pass\nclass Cat:\n    pass","for a in [Dog(), Cat()]:\n    print(a.sound())","Vov\nMiyov",'class Dog:\n    def sound(self):\n        return "Vov"\nclass Cat:\n    def sound(self):\n        return "Miyov"')
t(53,"Yuzalar yig'indisi","Square(a) va Rect(a, b) da area() yozing. total(shapes) yuzalar yig'indisini qaytarsin.",
"class Square:\n    pass\nclass Rect:\n    pass\ndef total(shapes):\n    pass","print(total([Square(3), Rect(2, 5)]))","19","class Square:\n    def __init__(self, a):\n        self.a = a\n    def area(self):\n        return self.a ** 2\nclass Rect:\n    def __init__(self, a, b):\n        self.a, self.b = a, b\n    def area(self):\n        return self.a * self.b\ndef total(shapes):\n    return sum(s.area() for s in shapes)")
t(53,"Metodni qayta yozish","Penguin(Bird): move() \"suzadi\" qaytarsin.",
'class Bird:\n    def move(self):\n        return "uchadi"\n',"print(Bird().move(), Penguin().move())","uchadi suzadi",'class Bird:\n    def move(self):\n        return "uchadi"\nclass Penguin(Bird):\n    def move(self):\n        return "suzadi"')
t(53,"To'lov turlari","Cash va Card klasslarida pay(x) yozing: Cash x ni, Card x + 1% ni qaytarsin.",
"class Cash:\n    pass\nclass Card:\n    pass","print(*[p.pay(200) for p in (Cash(), Card())])","200 202.0","class Cash:\n    def pay(self, x):\n        return x\nclass Card:\n    def pay(self, x):\n        return x + x * 0.01")

# 54 Inkapsulyatsiya
t(54,"Protected atribut","Car(speed) tezlikni _speed atributida saqlasin.",
"class Car:\n    pass","print(Car(90)._speed)","90","class Car:\n    def __init__(self, speed):\n        self._speed = speed")
t(54,"Private atribut","Safe(code): kod __code da saqlansin. check(x) to'g'ri bo'lsa True qaytarsin.",
"class Safe:\n    pass",'s = Safe("12")\nprint(s.check("12"), s.check("00"), hasattr(s, "__code"))',"True False False","class Safe:\n    def __init__(self, code):\n        self.__code = code\n    def check(self, x):\n        return x == self.__code")
t(54,"Faqat o'qish metodi","Wallet: __money = 50. get_money() uni qaytarsin.",
"class Wallet:\n    pass","w = Wallet()\nprint(w.get_money(), 'money' in w.__dict__)","50 False","class Wallet:\n    def __init__(self):\n        self.__money = 50\n    def get_money(self):\n        return self.__money")
t(54,"Himoyalangan balans","Bank: __balance = 0. add(x) faqat x > 0 bo'lsa qo'shsin. balance() qaytarsin.",
"class Bank:\n    pass","b = Bank()\nb.add(100)\nb.add(-30)\nprint(b.balance())","100","class Bank:\n    def __init__(self):\n        self.__balance = 0\n    def add(self, x):\n        if x > 0:\n            self.__balance += x\n    def balance(self):\n        return self.__balance")
t(54,"Private metod","Robot: __secret() \"42\" qaytarsin; tell() uni chaqirib \"Kod: 42\" qaytarsin.",
"class Robot:\n    pass","r = Robot()\nprint(r.tell())\nprint(hasattr(r, \"__secret\"))","Kod: 42\nFalse",'class Robot:\n    def __secret(self):\n        return "42"\n    def tell(self):\n        return "Kod: " + self.__secret()')

# 55 Getter / Setter
t(55,"@property","Person(first, last): full xossasi \"Ali Valiyev\" qaytarsin (qavssiz chaqiriladi).",
"class Person:\n    def __init__(self, first, last):\n        self.first = first\n        self.last = last\n",'print(Person("Ali", "Valiyev").full)',"Ali Valiyev",'class Person:\n    def __init__(self, first, last):\n        self.first = first\n        self.last = last\n    @property\n    def full(self):\n        return f"{self.first} {self.last}"')
t(55,"Setter bilan tekshirish","Student.age: manfiy qiymat berilsa o'zgarmasin.",
"class Student:\n    def __init__(self):\n        self._age = 10\n","s = Student()\ns.age = 15\ns.age = -3\nprint(s.age)","15","class Student:\n    def __init__(self):\n        self._age = 10\n    @property\n    def age(self):\n        return self._age\n    @age.setter\n    def age(self, v):\n        if v >= 0:\n            self._age = v")
t(55,"ValueError","Product.price setter: 0 dan kichik bo'lsa ValueError chiqarsin.",
"class Product:\n    def __init__(self):\n        self._price = 0\n","p = Product()\np.price = 20\ntry:\n    p.price = -1\nexcept ValueError:\n    print('xato')\nprint(p.price)","xato\n20","class Product:\n    def __init__(self):\n        self._price = 0\n    @property\n    def price(self):\n        return self._price\n    @price.setter\n    def price(self, v):\n        if v < 0:\n            raise ValueError\n        self._price = v")
t(55,"Faqat o'qiladigan xossa","Square(a): area xossasi a*a qaytarsin, uni o'zgartirib bo'lmasin.",
"class Square:\n    def __init__(self, a):\n        self.a = a\n","s = Square(6)\nprint(s.area)\ntry:\n    s.area = 1\nexcept AttributeError:\n    print('mumkin emas')","36\nmumkin emas","class Square:\n    def __init__(self, a):\n        self.a = a\n    @property\n    def area(self):\n        return self.a * self.a")

# 56 Dunder
t(56,"__str__","Book(title): print(book) \"Kitob: Python\" chiqarsin.",
"class Book:\n    def __init__(self, title):\n        self.title = title\n",'print(Book("Python"))',"Kitob: Python",'class Book:\n    def __init__(self, title):\n        self.title = title\n    def __str__(self):\n        return f"Kitob: {self.title}"')
t(56,"__repr__","Point(x, y): ro'yxatda chiqarilganda Point(1, 2) ko'rinsin.",
"class Point:\n    def __init__(self, x, y):\n        self.x, self.y = x, y\n","print([Point(1, 2)])","[Point(1, 2)]",'class Point:\n    def __init__(self, x, y):\n        self.x, self.y = x, y\n    def __repr__(self):\n        return f"Point({self.x}, {self.y})"')
t(56,"__len__","Playlist(songs): len(playlist) qo'shiqlar sonini qaytarsin.",
"class Playlist:\n    def __init__(self, songs):\n        self.songs = songs\n",'print(len(Playlist(["a", "b", "c"])))',"3","class Playlist:\n    def __init__(self, songs):\n        self.songs = songs\n    def __len__(self):\n        return len(self.songs)")
t(56,"__add__","Money(n): ikki obyektni + qilganda yangi Money hosil bo'lsin.",
"class Money:\n    def __init__(self, n):\n        self.n = n\n","a = Money(5)\nb = Money(7)\nc = a + b\nprint(c.n, type(c).__name__, a.n)","12 Money 5","class Money:\n    def __init__(self, n):\n        self.n = n\n    def __add__(self, o):\n        return Money(self.n + o.n)")
t(56,"__eq__","User(id): id lari bir xil obyektlar == bo'lsin.",
"class User:\n    def __init__(self, id):\n        self.id = id\n","print(User(1) == User(1), User(1) == User(2))","True False","class User:\n    def __init__(self, id):\n        self.id = id\n    def __eq__(self, o):\n        return self.id == o.id")

# 57 Modullar
t(57,"import math","root(x) funksiyasi math modulidan foydalanib ildiz qaytarsin.",
"def root(x):\n    pass","print(root(49), root(2.25))","7.0 1.5","import math\ndef root(x):\n    return math.sqrt(x)")
t(57,"from ... import","math modulidan faqat factorial ni import qiling va f(n) da ishlating.",
"def f(n):\n    pass","print(f(5))\nprint(factorial(3))","120\n6","from math import factorial\ndef f(n):\n    return factorial(n)")
t(57,"Taxallus (as)","math modulini m nomi bilan import qiling. up(x) sonni yuqoriga yaxlitlasin.",
"def up(x):\n    pass","print(up(4.2), m.floor(4.9))","5 4","import math as m\ndef up(x):\n    return m.ceil(x)")
t(57,"collections.Counter","top(text) eng ko'p uchragan harfni qaytarsin (Counter).",
"def top(text):\n    pass",'print(top("banana"))',"a","from collections import Counter\ndef top(text):\n    return Counter(text).most_common(1)[0][0]")

# 58 Fayllar
t(58,"Faylga yozish","save(text) matnni note.txt fayliga yozsin (with open).",
"def save(text):\n    pass",'save("Salom")\nprint(open("note.txt").read())',"Salom",'def save(text):\n    with open("note.txt", "w") as f:\n        f.write(text)')
t(58,"Qatorlarni sanash","count_lines(path) fayldagi qatorlar sonini qaytarsin.",
"def count_lines(path):\n    pass",'with open("a.txt", "w") as f:\n    f.write("1\\n2\\n3\\n")\nprint(count_lines("a.txt"))',"3","def count_lines(path):\n    with open(path) as f:\n        return len(f.readlines())")
t(58,"Oxiriga qo'shish","add(line) log.txt oxiriga yangi qator qo'shsin (eski matn o'chmasin).",
"def add(line):\n    pass",'open("log.txt", "w").close()\nadd("bir")\nadd("ikki")\nprint(open("log.txt").read().split())',"['bir', 'ikki']",'def add(line):\n    with open("log.txt", "a") as f:\n        f.write(line + "\\n")')
t(58,"Sonlar yig'indisi","total(path): har qatorida bitta son bor fayldagi sonlar yig'indisini qaytarsin.",
"def total(path):\n    pass",'with open("n.txt", "w") as f:\n    f.write("10\\n20\\n5")\nprint(total("n.txt"))',"35","def total(path):\n    with open(path) as f:\n        return sum(int(x) for x in f)")

# 59 JSON / CSV
t(59,"dict -> JSON","to_json(d) lug'atni JSON matniga aylantirsin.",
"def to_json(d):\n    pass",'s = to_json({"a": 1})\nprint(type(s).__name__, s)','str {"a": 1}',"import json\ndef to_json(d):\n    return json.dumps(d)")
t(59,"JSON -> dict","get_name(s) JSON matnidan \"name\" qiymatini qaytarsin.",
"def get_name(s):\n    pass",'print(get_name(\'{"name": "Ali", "age": 12}\'))',"Ali",'import json\ndef get_name(s):\n    return json.loads(s)["name"]')
t(59,"JSON fayl","save(d) lug'atni data.json ga yozsin, load() uni o'qib qaytarsin.",
"def save(d):\n    pass\ndef load():\n    pass",'save({"ball": 90})\nprint(load()["ball"])',"90",'import json\ndef save(d):\n    with open("data.json", "w") as f:\n        json.dump(d, f)\ndef load():\n    with open("data.json") as f:\n        return json.load(f)')
t(59,"CSV o'qish","names(text): \"name,age\" sarlavhali CSV matnidan ismlar ro'yxatini qaytarsin.",
"def names(text):\n    pass",'print(names("name,age\\nAli,12\\nLola,13"))',"['Ali', 'Lola']",'import csv, io\ndef names(text):\n    return [r["name"] for r in csv.DictReader(io.StringIO(text))]')

def run(code):
    os.chdir(tempfile.mkdtemp())
    buf=io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(compile(code,"t","exec"),{"__name__":"__main__"})
    return buf.getvalue().rstrip("\n")

if __name__=="__main__":
    os.chdir(tempfile.mkdtemp())
    bad=[]
    for i,q in enumerate(T,1):
        try:
            out=run(q["solution"].rstrip()+"\n"+q["check"])
            if out!=q["expected"]: bad.append((i,q["title"],"got",out,"want",q["expected"]))
        except Exception as e:
            bad.append((i,q["title"],repr(e)))
        # untouched starter must NOT pass
        try:
            if run(q["starter"].rstrip()+"\n"+q["check"])==q["expected"]: bad.append((i,q["title"],"starter already passes"))
        except Exception:
            pass
    print("count",len(T),dict(sorted(collections.Counter(q["lesson"] for q in T).items())))
    print("unique titles",len({q["title"] for q in T}))
    print("problems",bad)
