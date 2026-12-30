"""tekshir_testlar.py uchun ma'lumot: o'quvchilar qiladigan xatolar va boshqacha yozilgan to'g'ri yechimlar.

XATOLAR: har biri kamida bitta testdan (namuna yoki yashirin) o'tmasligi kerak.
MUQOBIL: har biri hamma testdan o'tishi kerak, bu testlar adolatli ekanini tekshiradi.
Ikkalasida ham: topshiriq id si -> [(izoh, kod), ...]
"""

XATOLAR = {
    # ---------- 49 ----------
    "49-1": [
        ("brand klassda emas, __init__ da", r"""class Car:
    def __init__(self):
        self.brand = "BMW" """),
        ("kichik harf bilan yozilgan", r"""class Car:
    brand = "bmw" """),
        ("ortiqcha: __init__ klass atributini to'sib qo'yadi", r"""class Car:
    brand = "BMW"
    def __init__(self):
        self.brand = "BMW" """),
    ],
    "49-2": [
        ("d2 = d1, ikkalasi bitta obyekt", r"""class Dog:
    legs = 4
d1 = Dog()
d2 = d1"""),
        ("legs klassda emas, __init__ da", r"""class Dog:
    def __init__(self):
        self.legs = 4
d1 = Dog()
d2 = Dog()"""),
        ("qavs unutilgan: d1 obyekt emas, klassning o'zi", r"""class Dog:
    legs = 4
d1 = Dog
d2 = Dog()"""),
        ("legs faqat obyektlarga berilgan", r"""class Dog:
    pass
d1 = Dog()
d2 = Dog()
d1.legs = 4
d2.legs = 4"""),
    ],
    "49-3": [
        ("title obyektga emas, klassga berilgan", r"""class Book:
    pass
b = Book()
Book.title = "Python" """),
        ("qavs unutilgan: b klassning o'zi", r"""class Book:
    pass
b = Book
b.title = "Python" """),
        ("matn oxirida ortiqcha bo'sh joy", r"""class Book:
    pass
b = Book()
b.title = "Python " """),
        ("title klass ichida yozilgan", r"""class Book:
    title = "Python"
b = Book()"""),
    ],
    "49-4": [
        ("faqat bitta obyekt o'zgartirilgan", r"""class User:
    role = "student"
u = User()
u.role = "teacher" """),
        ("klass atributi emas, __init__ qo'shilgan", r"""class User:
    role = "student"
    def __init__(self):
        self.role = "teacher" """),
        ("oddiy o'zgaruvchi o'zgartirilgan", r"""class User:
    role = "student"
role = "teacher" """),
    ],
    "49-5": [
        ("obyekt emas, klassning o'zi qo'yilgan", r"""class Point:
    pass
points = [Point, Point, Point]"""),
        ("ro'yxat o'rniga kortej", r"""class Point:
    pass
points = (Point(), Point(), Point())"""),
    ],
    # ---------- 50 ----------
    "50-1": [
        ("self o'rniga klassga saqlangan", r"""class Student:
    def __init__(self, name, age):
        Student.name = name
        Student.age = age"""),
        ("self unutilgan", r"""class Student:
    def __init__(self, name, age):
        name = name
        age = age"""),
        ("age matnga aylantirilgan", r"""class Student:
    def __init__(self, name, age):
        self.name = name
        self.age = str(age)"""),
    ],
    "50-2": [
        ("price doim 100", r"""class Phone:
    def __init__(self, model, price=100):
        self.model = model
        self.price = 100"""),
        ("price or 100: 0 ham 100 bo'lib qoladi", r"""class Phone:
    def __init__(self, model, price=None):
        self.model = model
        self.price = price or 100"""),
        ("price majburiy", r"""class Phone:
    def __init__(self, model, price):
        self.model = model
        self.price = price"""),
    ],
    "50-3": [
        ("area klass atributiga yozilgan", r"""class Rect:
    def __init__(self, w, h):
        Rect.area = w * h"""),
        ("ko'paytirish o'rniga qo'shish", r"""class Rect:
    def __init__(self, w, h):
        self.area = w + h"""),
        ("butun songa aylantirilgan", r"""class Rect:
    def __init__(self, w, h):
        self.area = int(w) * int(h)"""),
        ("atribut emas, metod", r"""class Rect:
    def __init__(self, w, h):
        self.w = w
        self.h = h
    def area(self):
        return self.w * self.h"""),
    ],
    "50-4": [
        ("members klass atributi, hammaga umumiy", r"""class Team:
    members = []
    def __init__(self, name):
        self.name = name"""),
        ("standart qiymat sifatida umumiy ro'yxat", r"""class Team:
    def __init__(self, name, members=[]):
        self.name = name
        self.members = members"""),
        ("ro'yxat bo'sh emas, ichida jamoa nomi bor", r"""class Team:
    def __init__(self, name):
        self.members = [name]"""),
        ("ro'yxat nomga bog'lab saqlangan, bir xil nomda umumiy", r"""royxatlar = {}
class Team:
    def __init__(self, name):
        self.name = name
        self.members = royxatlar.setdefault(name, [])"""),
    ],
    "50-5": [
        ("self.count klass atributini o'zgartirmaydi", r"""class Player:
    count = 0
    def __init__(self):
        self.count += 1"""),
        ("qo'shish o'rniga 1 yozilgan", r"""class Player:
    count = 0
    def __init__(self):
        Player.count = 1"""),
        ("sanash boshqa sondan boshlangan", r"""class Player:
    count = 1
    def __init__(self):
        Player.count += 1"""),
        ("tayyor javob yozilgan", r"""class Player:
    count = 3"""),
    ],
    # ---------- 51 ----------
    "51-1": [
        ("ism qo'lda yozilgan", r"""class Person:
    def __init__(self, name):
        self.name = name
    def hello(self):
        return "Salom, Ali" """),
        ("return o'rniga print", r"""class Person:
    def __init__(self, name):
        self.name = name
    def hello(self):
        print(f"Salom, {self.name}")"""),
        ("ism klass atributida, oxirgi obyektniki qoladi", r"""class Person:
    def __init__(self, name):
        Person.name = name
    def hello(self):
        return f"Salom, {self.name}" """),
    ],
    "51-2": [
        ("value klassda, hamma obyektga umumiy", r"""class Counter:
    value = 0
    def inc(self):
        Counter.value += 1"""),
        ("inc() natijani saqlamaydi", r"""class Counter:
    def __init__(self):
        self.value = 0
    def inc(self):
        return self.value + 1"""),
        ("inc() doim 2 yozadi", r"""class Counter:
    def __init__(self):
        self.value = 0
    def inc(self):
        self.value = 2"""),
        ("1 dan boshlangan, birinchi inc() hisobga olinmagan", r"""class Counter:
    def __init__(self):
        self.value = 1
        self.birinchi = True
    def inc(self):
        if self.birinchi:
            self.birinchi = False
        else:
            self.value += 1"""),
    ],
    "51-3": [
        (">= : hamma pulni yechib bo'lmaydi", r"""class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        if x >= self.balance:
            return False
        self.balance -= x
        return True"""),
        ("deposit qo'shmaydi, ustidan yozadi", r"""class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance = x
    def withdraw(self, x):
        if x > self.balance:
            return False
        self.balance -= x
        return True"""),
        ("pul yetmasa ham ayiradi", r"""class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        self.balance -= x
        return self.balance >= 0"""),
        ("return True unutilgan", r"""class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        if x > self.balance:
            return False
        self.balance -= x"""),
        ("balance klassda, hisoblar umumiy", r"""class Account:
    balance = 0
    def deposit(self, x):
        Account.balance += x
    def withdraw(self, x):
        if x > Account.balance:
            return False
        Account.balance -= x
        return True"""),
    ],
    "51-4": [
        ("yuza o'rniga aylana uzunligi", r"""class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return 2 * 3.14 * self.r
    def info(self):
        return f"Yuza: {self.area():.2f}" """),
        ("area() metodi yozilmagan", r"""class Circle:
    def __init__(self, r):
        self.r = r
    def info(self):
        return f"Yuza: {3.14 * self.r ** 2:.2f}" """),
        ("3.14 o'rniga math.pi", r"""import math
class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return math.pi * self.r ** 2
    def info(self):
        return f"Yuza: {self.area():.2f}" """),
    ],
    "51-5": [
        ("@classmethod unutilgan", r"""class Temp:
    def __init__(self, c):
        self.c = c
    def from_f(f):
        return Temp((f - 32) * 5 / 9)"""),
        ("klass metodi emas, statik metod", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @staticmethod
    def from_f(f):
        return Temp((f - 32) * 5 / 9)"""),
        ("qavs unutilgan", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, f):
        return cls(f - 32 * 5 / 9)"""),
        ("obyekt emas, son qaytaradi", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, f):
        return (f - 32) * 5 / 9"""),
        ("abs() manfiy haroratni buzadi", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, f):
        return cls(abs(f - 32) * 5 / 9)"""),
    ],
    # ---------- 52 ----------
    "52-1": [
        ("Cat Animal ning ikkinchi nomi", r"""class Animal:
    def eat(self):
        return "yeyapti"
Cat = Animal"""),
        ("merossiz, metod ko'chirilgan", r"""class Animal:
    def eat(self):
        return "yeyapti"
class Cat:
    def eat(self):
        return "yeyapti" """),
        ("meros teskari yozilgan", r"""class Cat:
    def eat(self):
        return "yeyapti"
class Animal(Cat):
    pass"""),
    ],
    "52-2": [
        ("super() ishlatilmagan", r"""class Person:
    def __init__(self, name):
        self.name = name
class Student(Person):
    def __init__(self, name, grade):
        self.name = name
        self.grade = grade"""),
        ("super().__init__ chaqirilmagan, name yo'q", r"""class Person:
    def __init__(self, name):
        self.name = name
class Student(Person):
    def __init__(self, name, grade):
        self.grade = grade"""),
        ("meros olinmagan", r"""class Person:
    def __init__(self, name):
        self.name = name
class Student:
    def __init__(self, name, grade):
        self.name = name
        self.grade = grade"""),
        ("grade klass atributiga yozilgan", r"""class Person:
    def __init__(self, name):
        self.name = name
class Student(Person):
    def __init__(self, name, grade):
        super().__init__(name)
        Student.grade = grade"""),
    ],
    "52-3": [
        ("load() ota klassga yozilgan", r"""class Vehicle:
    def move(self):
        return "yuryapti"
    def load(self):
        return "yuk ortildi"
class Truck(Vehicle):
    pass"""),
        ("meros olinmagan, move() ko'chirilgan", r"""class Vehicle:
    def move(self):
        return "yuryapti"
class Truck:
    def move(self):
        return "yuryapti"
    def load(self):
        return "yuk ortildi" """),
        ("return o'rniga print", r"""class Vehicle:
    def move(self):
        return "yuryapti"
class Truck(Vehicle):
    def load(self):
        print("yuk ortildi")"""),
    ],
    "52-4": [
        ("1500 qo'lda yozilgan", r"""class Employee:
    def salary(self):
        return 1000
class Manager(Employee):
    def salary(self):
        return 1500"""),
        ("super() o'rniga tayyor 1000", r"""class Employee:
    def salary(self):
        return 1000
class Manager(Employee):
    def salary(self):
        return 1000 + 500"""),
        ("super(type(self), self): keyingi vorisda cheksiz chaqiruv", r"""class Employee:
    def salary(self):
        return 1000
class Manager(Employee):
    def salary(self):
        return super(type(self), self).salary() + 500"""),
        ("return unutilgan", r"""class Employee:
    def salary(self):
        return 1000
class Manager(Employee):
    def salary(self):
        super().salary() + 500"""),
        ("meros o'rniga Employee obyekti chaqirilgan", r"""class Employee:
    def salary(self):
        return 1000
class Manager:
    def salary(self):
        return Employee().salary() + 500"""),
    ],
    "52-5": [
        ("metodlar ko'chirilgan, meros yo'q", r"""class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer:
    def swim(self):
        return "suzadi"
class Duck:
    def fly(self):
        return "uchadi"
    def swim(self):
        return "suzadi" """),
        ("faqat bitta klassdan meros, ikkinchi metod ko'chirilgan", r"""class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer:
    def swim(self):
        return "suzadi"
class Duck(Flyer):
    def swim(self):
        return "suzadi" """),
        ("Swimmer ham Flyer dan meros olib qo'ygan", r"""class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer(Flyer):
    def swim(self):
        return "suzadi"
class Duck(Swimmer):
    pass"""),
    ],
    # ---------- 53 ----------
    "53-1": [
        ("return o'rniga print", r"""class Dog:
    def sound(self):
        print("Vov")
class Cat:
    def sound(self):
        print("Miyov")"""),
        ("ovozlar almashib qolgan", r"""class Dog:
    def sound(self):
        return "Miyov"
class Cat:
    def sound(self):
        return "Vov" """),
        ("ovoz klassga emas, navbatga qarab beriladi", r"""ovozlar = ["Vov", "Miyov"]
class Dog:
    def sound(self):
        return ovozlar.pop(0)
class Cat:
    def sound(self):
        return ovozlar.pop(0)"""),
    ],
    "53-2": [
        ("return sikl ichida, faqat birinchi shakl", r"""class Square:
    def __init__(self, a):
        self.a = a
    def area(self):
        return self.a ** 2
class Rect:
    def __init__(self, a, b):
        self.a = a
        self.b = b
    def area(self):
        return self.a * self.b
def total(shapes):
    s = 0
    for x in shapes:
        s += x.area()
        return s"""),
        ("total faqat birinchi ikki shaklni qo'shadi", r"""class Square:
    def __init__(self, a):
        self.a = a
    def area(self):
        return self.a ** 2
class Rect:
    def __init__(self, a, b):
        self.a = a
        self.b = b
    def area(self):
        return self.a * self.b
def total(shapes):
    return shapes[0].area() + shapes[1].area()"""),
        ("kvadrat yuzasi a * 3", r"""class Square:
    def __init__(self, a):
        self.a = a
    def area(self):
        return self.a * 3
class Rect:
    def __init__(self, a, b):
        self.a = a
        self.b = b
    def area(self):
        return self.a * self.b
def total(shapes):
    return sum(s.area() for s in shapes)"""),
    ],
    "53-3": [
        ("meros olinmagan", r"""class Bird:
    def move(self):
        return "uchadi"
class Penguin:
    def move(self):
        return "suzadi" """),
        ("Bird ning o'zi o'zgartirilgan", r"""class Bird:
    def move(self):
        return "suzadi"
class Penguin(Bird):
    pass"""),
        ("klass nomi ota klassda tekshirilgan", r"""class Bird:
    def move(self):
        if type(self).__name__ == "Penguin":
            return "suzadi"
        return "uchadi"
class Penguin(Bird):
    pass"""),
    ],
    "53-4": [
        ("1% emas, doim 2 qo'shiladi", r"""class Cash:
    def pay(self, x):
        return x
class Card:
    def pay(self, x):
        return x + 2.0"""),
        ("1% emas, 1 qo'shiladi", r"""class Cash:
    def pay(self, x):
        return x
class Card:
    def pay(self, x):
        return x + 1"""),
        ("natija butun songa yaxlitlangan", r"""class Cash:
    def pay(self, x):
        return x
class Card:
    def pay(self, x):
        return float(int(x * 1.01))"""),
    ],
    # ---------- 54 ----------
    "54-1": [
        ("_speed klass atributiga yozilgan", r"""class Car:
    def __init__(self, speed):
        Car._speed = speed"""),
        ("pastki chiziq unutilgan", r"""class Car:
    def __init__(self, speed):
        self.speed = speed"""),
        ("speed or 90: 0 yo'qoladi", r"""class Car:
    def __init__(self, speed):
        self._speed = speed or 90"""),
        ("tayyor son yozilgan", r"""class Car:
    def __init__(self, speed):
        self._speed = 90"""),
    ],
    "54-2": [
        ("kod ochiq atributda", r"""class Safe:
    def __init__(self, code):
        self.code = code
    def check(self, x):
        return x == self.code"""),
        ("bitta pastki chiziq", r"""class Safe:
    def __init__(self, code):
        self._code = code
    def check(self, x):
        return x == self._code"""),
        ("== o'rniga in: kodning bir qismi ham o'tadi", r"""class Safe:
    def __init__(self, code):
        self.__code = code
    def check(self, x):
        return x in self.__code"""),
        ("kod klass atributida, hamma seyfga umumiy", r"""class Safe:
    def __init__(self, code):
        Safe.__code = code
    def check(self, x):
        return x == Safe.__code"""),
    ],
    "54-3": [
        ("private atribut yo'q, 50 qo'lda qaytarilgan", r"""class Wallet:
    def get_money(self):
        return 50"""),
        ("bitta pastki chiziq", r"""class Wallet:
    def __init__(self):
        self._money = 50
    def get_money(self):
        return self._money"""),
        ("atribut bor, lekin metod tayyor 50 qaytaradi", r"""class Wallet:
    def __init__(self):
        self.__money = 50
    def get_money(self):
        return 50"""),
        ("get_money() pulni olib, hamyonni bo'shatadi", r"""class Wallet:
    def __init__(self):
        self.__money = 50
    def get_money(self):
        pul = self.__money
        self.__money = 0
        return pul"""),
        ("pul ochiq atributda", r"""class Wallet:
    def __init__(self):
        self.money = 50
    def get_money(self):
        return self.money"""),
    ],
    "54-4": [
        ("qo'shmaydi, ustidan yozadi", r"""class Bank:
    def __init__(self):
        self.__balance = 0
    def add(self, x):
        if x > 0:
            self.__balance = x
    def balance(self):
        return self.__balance"""),
        ("manfiy son ham qo'shiladi", r"""class Bank:
    def __init__(self):
        self.__balance = 0
    def add(self, x):
        self.__balance += x
    def balance(self):
        return self.__balance"""),
        ("__balance faqat add() ichida yaratiladi", r"""class Bank:
    def add(self, x):
        if x > 0:
            self.__balance = getattr(self, "_Bank__balance", 0) + x
    def balance(self):
        return self.__balance"""),
        ("balans klassda, hisoblar umumiy", r"""class Bank:
    __balance = 0
    def add(self, x):
        if x > 0:
            Bank.__balance += x
    def balance(self):
        return Bank.__balance"""),
        ("bitta pastki chiziq", r"""class Bank:
    def __init__(self):
        self._balance = 0
    def add(self, x):
        if x > 0:
            self._balance += x
    def balance(self):
        return self._balance"""),
    ],
    "54-5": [
        ("tell() private metodni chaqirmaydi", r"""class Robot:
    def __secret(self):
        return "42"
    def tell(self):
        return "Kod: 42" """),
        ("bitta pastki chiziq", r"""class Robot:
    def _secret(self):
        return "42"
    def tell(self):
        return "Kod: " + self._secret()"""),
        ("tell() return o'rniga print qiladi", r"""class Robot:
    def __secret(self):
        return "42"
    def tell(self):
        print("Kod: " + self.__secret())"""),
        ("metod emas, private atribut", r"""class Robot:
    def __init__(self):
        self.__secret = "42"
    def tell(self):
        return "Kod: " + self.__secret"""),
        ("matn o'rniga son qaytaradi", r"""class Robot:
    def __secret(self):
        return 42
    def tell(self):
        return f"Kod: {self.__secret()}" """),
    ],
    # ---------- 55 ----------
    "55-1": [
        ("@property unutilgan", r"""class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last
    def full(self):
        return f"{self.first} {self.last}" """),
        ("tayyor javob qaytaradi", r"""class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last
    @property
    def full(self):
        return "Ali Valiyev" """),
    ],
    "55-2": [
        ("> 0: nol ham rad etiladi", r"""class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, v):
        if v > 0:
            self._age = v"""),
        ("tekshiruvsiz setter", r"""class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, v):
        self._age = v"""),
        ("manfiy bo'lsa 15 yoziladi", r"""class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, v):
        if v < 0:
            v = 15
        self._age = v"""),
        ("yosh klass atributida, hammaga umumiy", r"""class Student:
    _age = 10
    @property
    def age(self):
        return Student._age
    @age.setter
    def age(self, v):
        if v >= 0:
            Student._age = v"""),
    ],
    "55-3": [
        ("<= 0: nol ham xato", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, v):
        if v <= 0:
            raise ValueError
        self._price = v"""),
        ("raise o'rniga print('xato')", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, v):
        if v < 0:
            print("xato")
        else:
            self._price = v"""),
        ("avval saqlab, keyin tekshiradi", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, v):
        self._price = v
        if v < 0:
            raise ValueError"""),
        ("__init__ da _price, xossada __price: boshida o'qib bo'lmaydi", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self.__price
    @price.setter
    def price(self, v):
        if v < 0:
            raise ValueError
        self.__price = v"""),
        ("faqat -1 tekshirilgan", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, v):
        if v == -1:
            raise ValueError
        self._price = v"""),
    ],
    "55-4": [
        ("oddiy atribut, o'zgartirsa bo'ladi", r"""class Square:
    def __init__(self, a):
        self.a = a
        self.area = a * a"""),
        ("setter jimgina hech narsa qilmaydi", r"""class Square:
    def __init__(self, a):
        self.a = a
    @property
    def area(self):
        return self.a * self.a
    @area.setter
    def area(self, v):
        pass"""),
        ("a * 6, faqat namunaga mos", r"""class Square:
    def __init__(self, a):
        self.a = a
    @property
    def area(self):
        return self.a * 6"""),
        ("setter avval o'zgartirib, keyin xato beradi", r"""class Square:
    def __init__(self, a):
        self.a = a
        self._area = a * a
    @property
    def area(self):
        return self._area
    @area.setter
    def area(self, v):
        self._area = v
        raise AttributeError"""),
    ],
    # ---------- 56 ----------
    "56-1": [
        ("return o'rniga print", r"""class Book:
    def __init__(self, title):
        self.title = title
    def __str__(self):
        print(f"Kitob: {self.title}")"""),
        ("nom qo'lda yozilgan", r"""class Book:
    def __init__(self, title):
        self.title = title
    def __str__(self):
        return "Kitob: Python" """),
        ("print() ichida bosib, bo'sh matn qaytaradi", r"""class Book:
    def __init__(self, title):
        self.title = title
    def __str__(self):
        print(f"Kitob: {self.title}")
        return "" """),
    ],
    "56-2": [
        ("__repr__ o'rniga __str__", r"""class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __str__(self):
        return f"Point({self.x}, {self.y})" """),
        ("x va y almashib qolgan", r"""class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return f"Point({self.y}, {self.x})" """),
        ("sonlar qo'lda yozilgan", r"""class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return "Point(1, 2)" """),
        ("koordinatalar kichik-katta tartibda chiqariladi", r"""class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return f"Point({min(self.x, self.y)}, {max(self.x, self.y)})" """),
    ],
    "56-3": [
        ("set: takrorlar yo'qoladi", r"""class Playlist:
    def __init__(self, songs):
        self.songs = songs
    def __len__(self):
        return len(set(self.songs))"""),
        ("uzunlik yaratilganda eslab qolingan", r"""class Playlist:
    def __init__(self, songs):
        self.songs = songs
        self.soni = len(songs)
    def __len__(self):
        return self.soni"""),
        ("harflar sanaladi", r"""class Playlist:
    def __init__(self, songs):
        self.songs = songs
    def __len__(self):
        return len("".join(self.songs))"""),
        ("tayyor son", r"""class Playlist:
    def __init__(self, songs):
        self.songs = songs
    def __len__(self):
        return 3"""),
    ],
    "56-4": [
        ("ikkinchi obyekt o'zgartirilib qaytariladi", r"""class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, o):
        o.n += self.n
        return o"""),
        ("birinchi obyekt o'zgartirilib qaytariladi", r"""class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, o):
        self.n += o.n
        return self"""),
        ("Money emas, son qaytaradi", r"""class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, o):
        return self.n + o.n"""),
        ("tayyor javob", r"""class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, o):
        return Money(12)"""),
    ],
    "56-5": [
        ("== o'rniga is", r"""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        return self.id is o.id"""),
        ("doim True", r"""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        return True"""),
        ("return unutilgan", r"""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        self.id == o.id"""),
        ("!= teskari yozilgan", r"""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        return self.id == o.id
    def __ne__(self, o):
        return self.id == o.id"""),
    ],
    # ---------- 57 ----------
    "57-1": [
        ("isqrt kasr qismini tashlab yuboradi", r"""import math
def root(x):
    return float(math.isqrt(int(x)))"""),
        ("return o'rniga print", r"""import math
def root(x):
    print(math.sqrt(x))"""),
        ("natija bir xonaga yaxlitlangan", r"""import math
def root(x):
    return round(math.sqrt(x), 1)"""),
        ("import unutilgan", r"""def root(x):
    return math.sqrt(x)"""),
    ],
    "57-2": [
        ("butun math import qilingan", r"""import math
factorial = math.factorial
def f(n):
    return factorial(n)"""),
        ("import * ishlatilgan", r"""from math import *
def f(n):
    return factorial(n)"""),
        ("factorial qo'lda yozilgan", r"""def factorial(n):
    r = 1
    for i in range(1, n + 1):
        r *= i
    return r
def f(n):
    return factorial(n)"""),
        ("return unutilgan", r"""from math import factorial
def f(n):
    factorial(n)"""),
    ],
    "57-3": [
        ("int(x) + 1: butun son ham oshib ketadi", r"""import math as m
def up(x):
    return int(x) + 1"""),
        ("ceil o'rniga round", r"""import math as m
def up(x):
    return round(x)"""),
        ("taxallus ishlatilmagan", r"""import math
def up(x):
    return math.ceil(x)"""),
        ("round(x + 0.5): butun sonda xato", r"""import math as m
def up(x):
    return round(x + 0.5)"""),
        ("manfiy son noldan uzoqqa yaxlitlanadi", r"""import math as m
def up(x):
    if x < 0:
        return m.floor(x)
    return m.ceil(x)"""),
    ],
    "57-4": [
        ("eng ko'p emas, alifboda birinchi harf", r"""def top(text):
    return sorted(text)[0]"""),
        ("harf emas, juftlik qaytaradi", r"""from collections import Counter
def top(text):
    return Counter(text).most_common(1)[0]"""),
        ("ikkinchi harfni qaytaradi", r"""def top(text):
    return text[1]"""),
        ("oxirgi harfni qaytaradi", r"""def top(text):
    return text[-1]"""),
    ],
    # ---------- 58 ----------
    "58-1": [
        ("tayyor matn yozilgan", r"""def save(text):
    with open("note.txt", "w") as f:
        f.write("Salom")"""),
        ("fayl o'qish uchun ochilgan", r"""def save(text):
    with open("note.txt") as f:
        f.write(text)"""),
        ("faqat birinchi so'z yoziladi", r"""def save(text):
    with open("note.txt", "w") as f:
        f.write(text.split()[0])"""),
        ("fayl nomi boshqa", r"""def save(text):
    with open("notes.txt", "w") as f:
        f.write(text)"""),
    ],
    "58-2": [
        ("yangi qator belgilari sanalgan", r"""def count_lines(path):
    with open(path) as f:
        return f.read().count("\n")"""),
        ("qatorlar emas, so'zlar sanalgan", r"""def count_lines(path):
    with open(path) as f:
        return len(f.read().split())"""),
        ("fayl nomi qo'lda yozilgan", r"""def count_lines(path):
    with open("a.txt") as f:
        return len(f.readlines())"""),
        ("split('\\n') ortiqcha bo'sh qatorni sanaydi", r"""def count_lines(path):
    with open(path) as f:
        return len(f.read().split("\n"))"""),
        ("bo'sh faylda qaytarish unutilgan", r"""def count_lines(path):
    with open(path) as f:
        for i, qator in enumerate(f, 1):
            pass
    return i"""),
    ],
    "58-3": [
        ("'a' o'rniga 'w': eski matn o'chadi", r"""def add(line):
    with open("log.txt", "w") as f:
        f.write(line + "\n")"""),
        ("yangi qator belgisi unutilgan", r"""def add(line):
    with open("log.txt", "a") as f:
        f.write(line)"""),
        ("yangi qator o'rniga bo'sh joy", r"""def add(line):
    with open("log.txt", "a") as f:
        f.write(line + " ")"""),
        ("fayl boshiga qo'shadi", r"""def add(line):
    with open("log.txt") as f:
        eski = f.read()
    with open("log.txt", "w") as f:
        f.write(line + "\n" + eski)"""),
        ("takrorlangan qatorni yozmaydi", r"""def add(line):
    with open("log.txt") as f:
        eski = f.read().split("\n")
    if line not in eski:
        with open("log.txt", "a") as f:
            f.write(line + "\n")"""),
    ],
    "58-4": [
        ("isdigit() manfiy sonlarni tashlab yuboradi", r"""def total(path):
    s = 0
    with open(path) as f:
        for q in f:
            if q.strip().isdigit():
                s += int(q)
    return s"""),
        ("sonlar matn sifatida qo'shilgan", r"""def total(path):
    s = ""
    with open(path) as f:
        for q in f:
            s += q.strip()
    return s"""),
        ("faqat birinchi uch qator o'qilgan", r"""def total(path):
    with open(path) as f:
        return int(f.readline()) + int(f.readline()) + int(f.readline())"""),
        ("fayl nomi qo'lda yozilgan", r"""def total(path):
    with open("n.txt") as f:
        return sum(int(x) for x in f)"""),
    ],
    # ---------- 59 ----------
    "59-1": [
        ("str() JSON emas", r"""def to_json(d):
    return str(d)"""),
        ("qo'shtirnoqlar qo'lda almashtirilgan", r"""def to_json(d):
    return str(d).replace("'", '"')"""),
        ("return o'rniga print", r"""import json
def to_json(d):
    print(json.dumps(d))"""),
    ],
    "59-2": [
        ("matn qo'lda kesilgan, tartibga bog'liq", r"""def get_name(s):
    return s.split('"')[3]"""),
        ("vergulgacha kesib olingan", r"""def get_name(s):
    qism = s.split('"name":')[1]
    return qism.split(",")[0].strip().strip('}').strip('"')"""),
        ("lug'atning o'zi qaytarilgan", r"""import json
def get_name(s):
    return json.loads(s)"""),
        ("tayyor javob", r"""def get_name(s):
    return "Ali" """),
    ],
    "59-3": [
        ("faylsiz, global o'zgaruvchi", r"""xotira = None
def save(d):
    global xotira
    xotira = d
def load():
    return xotira"""),
        ("JSON emas, str() yozilgan", r"""def save(d):
    with open("data.json", "w") as f:
        f.write(str(d))
def load():
    with open("data.json") as f:
        return eval(f.read())"""),
        ("'a' rejimi: ikkinchi saqlashda fayl buziladi", r"""import json
def save(d):
    with open("data.json", "a") as f:
        json.dump(d, f)
def load():
    with open("data.json") as f:
        return json.load(f)"""),
        ("load() matn qaytaradi", r"""import json
def save(d):
    with open("data.json", "w") as f:
        json.dump(d, f)
def load():
    with open("data.json") as f:
        return f.read()"""),
    ],
    "59-4": [
        ("sarlavha ham ro'yxatga tushgan", r"""def names(text):
    return [q.split(",")[0] for q in text.split("\n")]"""),
        ("ismlar alifbo bo'yicha saralangan", r"""import csv, io
def names(text):
    return sorted(r["name"] for r in csv.DictReader(io.StringIO(text)))"""),
        ("takrorlangan ismlar yo'qolgan", r"""def names(text):
    r = []
    for q in text.split("\n")[1:]:
        ism = q.split(",")[0]
        if ism not in r:
            r.append(ism)
    return r"""),
        ("ism o'rniga yosh", r"""def names(text):
    return [q.split(",")[1] for q in text.split("\n")[1:]]"""),
    ],
}

MUQOBIL = {
    "49-1": [("Klass atributi yordamchi metod bilan", r"""class Car(object):
    brand: str = 'BMW'

    def show(self):
        return self.brand""")],
    "49-2": [("Klass atributi keyin berilgan", r"""class Dog:
    pass

Dog.legs = 4
d1, d2 = Dog(), Dog()""")],
    "49-3": [("__init__ orqali", r"""class Book:
    def __init__(self, title):
        self.title = title

b = Book("Python")"""),
             ("setattr", r"""class Book:
    pass
b = Book()
setattr(b, "title", "Python")""")],
    "49-4": [("Klassning o'zida yozilgan", r"""class User:
    role = "teacher" """),
             ("setattr", r"""class User:
    role = "student"
setattr(User, "role", "teacher")""")],
    "49-5": [("bitta obyekt uch marta (shart buni taqiqlamaydi)", r"""class Point:
    pass
points = [Point()] * 3"""), ("append bilan", r"""class Point:
    pass
points = []
for i in range(3):
    points.append(Point())"""),
             ("__init__ li Point", r"""class Point:
    def __init__(self, x=0, y=0):
        self.x = x
        self.y = y
points = [Point(1, 2), Point(3, 4), Point(5, 6)]""")],
    "50-1": [("dataclass", r"""from dataclasses import dataclass

@dataclass
class Student:
    name: str
    age: int"""),
             ("boshqa parametr nomlari va tartib", r"""class Student:
    def __init__(self, n, a):
        self.age = a
        self.name = n
    def info(self):
        return self.name + " " + str(self.age)""")],
    "50-2": [("dataclass", r"""from dataclasses import dataclass

@dataclass
class Phone:
    model: str
    price: int = 100"""),
             ("None orqali", r"""class Phone:
    def __init__(self, model, price=None):
        self.model = model
        if price is None:
            price = 100
        self.price = price""")],
    "50-3": [("yordamchi metod bilan", r"""class Rect:
    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.area = self.hisobla()
    def hisobla(self):
        return self.height * self.width"""),
             ("dataclass __post_init__", r"""from dataclasses import dataclass, field

@dataclass
class Rect:
    w: float
    h: float
    area: float = field(init=False)
    def __post_init__(self):
        self.area = self.w * self.h""")],
    "50-4": [("list() bilan, name saqlanmagan", r"""class Team:
    def __init__(self, name):
        self.members = list()"""),
             ("dataclass", r"""from dataclasses import dataclass, field

@dataclass
class Team:
    name: str
    members: list = field(default_factory=list)""")],
    "50-5": [("type(self) orqali", r"""class Player:
    count = 0
    def __init__(self):
        type(self).count = type(self).count + 1"""),
             ("ixtiyoriy ism bilan", r"""class Player:
    count = 0
    def __init__(self, name="?"):
        self.name = name
        self.__class__.count += 1""")],
    "51-1": [("qo'shish bilan", r"""class Person:
    def __init__(self, name):
        self.name = name
    def hello(self):
        return "Salom, " + self.name"""),
             ("format bilan", r"""class Person:
    def __init__(self, name):
        self.name = name
    def hello(self):
        matn = "Salom, {}".format(self.name)
        return matn""")],
    "51-2": [("klassda 0, inc() qiymat ham qaytaradi", r"""class Counter:
    value = 0
    def inc(self):
        self.value = self.value + 1
        return self.value""")],
    "51-3": [("teskari shart", r"""class Account:
    balance = 0
    def deposit(self, amount):
        self.balance = self.balance + amount
        return self.balance
    def withdraw(self, amount):
        if self.balance >= amount:
            self.balance = self.balance - amount
            return True
        else:
            return False"""),
             ("dataclass", r"""from dataclasses import dataclass

@dataclass
class Account:
    balance: int = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        ok = x <= self.balance
        if ok:
            self.balance -= x
        return ok""")],
    "51-4": [("round() bilan, 78.5 ham qabul qilinadi", r"""class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return 3.14 * self.r * self.r
    def info(self):
        return f"Yuza: {round(self.area(), 2)}" """), ("format() va daraja", r"""class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return self.r ** 2 * 3.14
    def info(self):
        return "Yuza: " + format(self.area(), ".2f")"""),
             ("area() yaxlitlangan", r"""class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return round(3.14 * self.r ** 2, 2)
    def info(self):
        return "Yuza: %.2f" % self.area()""")],
    "51-5": [("Temp nomi bilan", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, f):
        c = 5 / 9 * (f - 32)
        return Temp(c)"""),
             ("1.8 ga bo'lish", r"""class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, fahrenheit):
        return cls(c=(fahrenheit - 32) / 1.8)""")],
    "52-1": [("qo'shimcha metodli Cat", r"""class Animal:
    def eat(self):
        return "yeyapti"

class Cat(Animal):
    def meow(self):
        return "miyov" """)],
    "52-2": [("atributlar teskari tartibda", r"""class Person:
    def __init__(self, name):
        self.name = name

class Student(Person):
    def __init__(self, ism, sinf):
        self.grade = sinf
        super(Student, self).__init__(ism)""")],
    "52-3": [("super() li __init__ bilan", r"""class Vehicle:
    def move(self):
        return "yuryapti"

class Truck(Vehicle):
    def __init__(self):
        super().__init__()
        self.xabar = "yuk ortildi"
    def load(self):
        return self.xabar""")],
    "52-4": [("o'zgaruvchi bilan", r"""class Employee:
    def salary(self):
        return 1000

class Manager(Employee):
    bonus = 500
    def salary(self):
        asosiy = super(Manager, self).salary()
        return self.bonus + asosiy""")],
    "52-5": [("teskari tartib", r"""class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer:
    def swim(self):
        return "suzadi"
class Duck(Swimmer, Flyer):
    def __init__(self):
        self.name = "Donald" """)],
    "53-1": [("umumiy ota klass", r"""class Animal:
    ovoz = ""
    def sound(self):
        return self.ovoz
class Dog(Animal):
    ovoz = "Vov"
class Cat(Animal):
    ovoz = "Miyov" """)],
    "53-2": [("Square Rect dan meros, sikl bilan", r"""class Rect:
    def __init__(self, a, b):
        self.a = a
        self.b = b
    def area(self):
        return self.b * self.a
class Square(Rect):
    def __init__(self, a):
        super().__init__(a, a)
def total(shapes):
    s = 0
    for shape in shapes:
        s += shape.area()
    return s"""),
             ("isinstance bilan", r"""class Square:
    def __init__(self, tomon):
        self.tomon = tomon
    def area(self):
        return self.tomon * self.tomon
class Rect:
    def __init__(self, eni, boyi):
        self.eni = eni
        self.boyi = boyi
    def area(self):
        return self.eni * self.boyi
def total(shapes):
    s = 0
    for x in shapes:
        if isinstance(x, Square):
            s += x.tomon ** 2
        else:
            s += x.eni * x.boyi
    return s""")],
    "53-3": [("o'zgaruvchi bilan", r"""class Bird:
    def move(self):
        return "uchadi"

class Penguin(Bird):
    harakat = "suzadi"
    def move(self):
        return self.harakat""")],
    "53-4": [("1.01 ga ko'paytirish, umumiy ota", r"""class Payment:
    def pay(self, x):
        return x
class Cash(Payment):
    pass
class Card(Payment):
    def pay(self, x):
        return x * 1.01"""),
             ("100 ga bo'lish", r"""class Cash:
    def pay(self, x):
        return x
class Card:
    def pay(self, x):
        foiz = x / 100
        return x + foiz""")],
    "54-1": [("xossa va metod bilan", r"""class Car:
    def __init__(self, tezlik):
        self._speed = tezlik
    @property
    def speed(self):
        return self._speed""")],
    "54-2": [("if / else bilan", r"""class Safe:
    def __init__(self, kod):
        self.__code = kod
    def check(self, urinish):
        if self.__code == urinish:
            return True
        else:
            return False""")],
    "54-3": [("private klass atributi", r"""class Wallet:
    __money = 50
    def get_money(self):
        return self.__money"""),
             ("xossa bilan", r"""class Wallet:
    def __init__(self, pul=50):
        self.__money = pul
    def get_money(self):
        natija = self.__money
        return natija""")],
    "54-4": [("private klass atributi, erta return", r"""class Bank:
    __balance = 0
    def add(self, x):
        if x <= 0:
            return
        self.__balance = self.__balance + x
    def balance(self):
        return self.__balance"""),
             ("add() natija qaytaradi", r"""class Bank:
    def __init__(self):
        self.__balance = 0
    def add(self, x):
        self.__balance += max(x, 0)
        return x > 0
    def balance(self):
        return self.__balance""")],
    "54-5": [("staticmethod va f-string", r"""class Robot:
    @staticmethod
    def __secret():
        return "42"
    def tell(self):
        kod = self.__secret()
        return f"Kod: {kod}" """)],
    "55-1": [("__init__ da oddiy atribut", r"""class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last
        self.full = first + " " + last"""), ("join bilan", r"""class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last

    def _full(self):
        return " ".join([self.first, self.last])

    full = property(_full)""")],
    "55-2": [("erta return", r"""class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, value):
        if value < 0:
            return
        self._age = value"""),
             ("manfiyda xabar chiqarmaydi, max emas, private nom", r"""class Student:
    def __init__(self):
        self.__age = 10
    def get_age(self):
        return self.__age
    def set_age(self, v):
        self.__age = self.__age if v < 0 else v
    age = property(get_age, set_age)""")],
    "55-3": [("xabarli ValueError", r"""class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, value):
        if value >= 0:
            self._price = value
        else:
            raise ValueError("Narx manfiy bo'lmaydi")""")],
    "55-4": [("setter o'zi AttributeError chiqaradi", r"""class Square:
    def __init__(self, a):
        self.a = a
    @property
    def area(self):
        return self.a ** 2
    @area.setter
    def area(self, v):
        raise AttributeError("faqat o'qiladi")"""),
             ("yuza oldindan hisoblangan", r"""class Square:
    def __init__(self, a):
        self.a = a
        self.__area = a * a
    @property
    def area(self):
        return self.__area""")],
    "56-1": [("qo'shish bilan", r"""class Book:
    def __init__(self, title):
        self.title = title
    def __str__(self):
        return "Kitob: " + self.title"""),
             ("faqat __repr__", r"""class Book:
    def __init__(self, title):
        self.title = title
    def __repr__(self):
        return "Kitob: %s" % self.title""")],
    "56-2": [("qo'shish bilan, __str__ ham bor", r"""class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return "Point(" + str(self.x) + ", " + str(self.y) + ")"
    def __str__(self):
        return repr(self)""")],
    "56-3": [("sikl bilan, ro'yxat nusxalangan", r"""class Playlist:
    def __init__(self, songs):
        self.songs = list(songs)
    def __len__(self):
        soni = 0
        for s in self.songs:
            soni += 1
        return soni""")],
    "56-4": [("type(self) bilan", r"""class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, other):
        yigindi = other.n + self.n
        return type(self)(yigindi)""")],
    "56-5": [("isinstance tekshiruvi va __hash__", r"""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, other):
        if not isinstance(other, User):
            return NotImplemented
        if self.id == other.id:
            return True
        return False
    def __hash__(self):
        return hash(self.id)"""),
             ("dataclass", r"""from dataclasses import dataclass

@dataclass
class User:
    id: int""")],
    "57-1": [("from import", r"""from math import sqrt
def root(x):
    return sqrt(x)"""),
             ("math.pow", r"""def root(x):
    import math
    natija = math.pow(x, 0.5)
    return natija""")],
    "57-2": [("lambda bilan", r"""from math import factorial
f = lambda n: factorial(n)""")],
    "57-3": [("-floor(-x)", r"""import math as m
def up(x):
    return -m.floor(-x)"""),
             ("o'zgaruvchi bilan", r"""import math as m

def up(son):
    natija = m.ceil(son)
    return natija""")],
    "57-4": [("max va key bilan", r"""from collections import Counter
def top(text):
    c = Counter(text)
    return max(c, key=c.get)"""),
             ("sikl bilan", r"""import collections
def top(text):
    eng, soni = "", 0
    for harf, n in collections.Counter(text).items():
        if n > soni:
            eng, soni = harf, n
    return eng""")],
    "58-1": [("print(file=) bilan", r"""def save(text):
    with open("note.txt", "w") as f:
        print(text, file=f)"""),
             ("pathlib bilan ochish", r"""from pathlib import Path
def save(text):
    with Path("note.txt").open(mode="w", encoding="utf-8") as fayl:
        fayl.write(text)""")],
    "58-2": [("sikl bilan", r"""def count_lines(path):
    soni = 0
    with open(path, encoding="utf-8") as f:
        for qator in f:
            soni += 1
    return soni"""),
             ("splitlines", r"""def count_lines(path):
    with open(path, "r") as f:
        return len(f.read().splitlines())"""),
             ("bo'sh qatorlarni sanamaydi", r"""def count_lines(path):
    with open(path) as f:
        return len([q for q in f if q.strip()])""")],
    "58-3": [("yangi qator belgisi oldinda", r"""def add(line):
    with open("log.txt", "a") as f:
        f.write("\n" + line)"""),
             ("o'qib, qayta yozish", r"""def add(line):
    with open("log.txt") as f:
        eski = f.read()
    with open("log.txt", "w") as f:
        f.write(eski + line + "\n")"""),
             ("print bilan", r"""def add(line):
    with open("log.txt", mode="a") as f:
        print(line, file=f)""")],
    "58-4": [("sikl va strip", r"""def total(path):
    s = 0
    with open(path) as f:
        for qator in f:
            s += int(qator.strip())
    return s"""),
             ("split bilan", r"""def total(path):
    with open(path) as f:
        return sum(map(int, f.read().split()))""")],
    "59-1": [("ensure_ascii=False", r"""from json import dumps
def to_json(d):
    matn = dumps(d, ensure_ascii=False)
    return matn""")],
    "59-2": [("get bilan", r"""from json import loads
def get_name(s):
    d = loads(s)
    return d.get("name")""")],
    "59-3": [("dumps/loads, indent bilan", r"""import json
def save(d):
    with open("data.json", "w", encoding="utf-8") as f:
        f.write(json.dumps(d, ensure_ascii=False, indent=2))
def load():
    with open("data.json", encoding="utf-8") as f:
        return json.loads(f.read())""")],
    "59-4": [("split bilan", r"""def names(text):
    natija = []
    for qator in text.split("\n")[1:]:
        ism, yosh = qator.split(",")
        natija.append(ism)
    return natija"""),
             ("csv.reader", r"""import csv
def names(text):
    qatorlar = list(csv.reader(text.splitlines()))
    return [q[0] for q in qatorlar[1:]]""")],
}
