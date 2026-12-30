50 ta kod masalasi (49–59-darslar). Har birida: shart, boshlang'ich kod, tekshiruv kodi, kutilgan natija. Tekshiruv kodi o'quvchi kodining ostiga qo'shib ishga tushiriladi. Barcha yechimlar Python'da ishlatib tekshirilgan (2026-12-29).

## 49-dars: Class va Object
### 1. Birinchi klass
Car klassini yarating, unda brand = "BMW" klass atributi bo'lsin.

Boshlang'ich kod:
```python
class Car:
    pass
```
Tekshiruv:
```python
c = Car()
print(c.brand)
```
Kutilgan natija:
```plain text
BMW
```
### 2. Ikki obyekt
Dog klassida legs = 4 atributi bo'lsin. d1 va d2 obyektlarini yarating.

Boshlang'ich kod:
```python
class Dog:
    pass
```
Tekshiruv:
```python
print(d1.legs, d2.legs, d1 is d2)
```
Kutilgan natija:
```plain text
4 4 False
```
### 3. Obyektga atribut
Book klassidan b obyektini yarating va unga title = "Python" atributini bering.

Boshlang'ich kod:
```python
class Book:
    pass
```
Tekshiruv:
```python
print(b.title)
```
Kutilgan natija:
```plain text
Python
```
### 4. Klass atributini o'zgartirish
User klassida role = "student". Klass atributini "teacher" ga o'zgartiring.

Boshlang'ich kod:
```python
class User:
    role = "student"
```
Tekshiruv:
```python
print(User().role)
```
Kutilgan natija:
```plain text
teacher
```
### 5. Obyektlar ro'yxati
Point klassi berilgan. points ro'yxatida 3 ta Point obyekti bo'lsin.

Boshlang'ich kod:
```python
class Point:
    pass
```
Tekshiruv:
```python
print(len(points), all(isinstance(p, Point) for p in points))
```
Kutilgan natija:
```plain text
3 True
```
## 50-dars: __init__ va self
### 6. Konstruktor
Student klassi name va age ni qabul qilib, atribut sifatida saqlasin.

Boshlang'ich kod:
```python
class Student:
    pass
```
Tekshiruv:
```python
s = Student("Ali", 15)
print(s.name, s.age)
```
Kutilgan natija:
```plain text
Ali 15
```
### 7. Standart qiymat
Phone(model, price=100): price berilmasa 100 bo'lsin.

Boshlang'ich kod:
```python
class Phone:
    pass
```
Tekshiruv:
```python
a = Phone("A1")
b = Phone("B2", 250)
print(a.price, b.price, b.model)
```
Kutilgan natija:
```plain text
100 250 B2
```
### 8. Hisoblangan atribut
Rect(w, h) obyekt yaratilganda area = w * h atributini ham saqlasin.

Boshlang'ich kod:
```python
class Rect:
    pass
```
Tekshiruv:
```python
print(Rect(3, 4).area, Rect(5, 5).area)
```
Kutilgan natija:
```plain text
12 25
```
### 9. Bo'sh ro'yxat
Team(name): har bir obyektda o'zining bo'sh members ro'yxati bo'lsin.

Boshlang'ich kod:
```python
class Team:
    pass
```
Tekshiruv:
```python
a = Team("A")
b = Team("B")
a.members.append("Vali")
print(a.members, b.members)
```
Kutilgan natija:
```plain text
['Vali'] []
```
### 10. Obyektlarni sanash
Player yaratilgan sari Player.count klass atributi 1 taga oshsin.

Boshlang'ich kod:
```python
class Player:
    count = 0
```
Tekshiruv:
```python
Player(); Player(); Player()
print(Player.count)
```
Kutilgan natija:
```plain text
3
```
## 51-dars: Klass metodlari
### 11. Salomlashish
Person(name) klassiga hello() metodini yozing: "Salom, Ali" qaytarsin.

Boshlang'ich kod:
```python
class Person:
    def __init__(self, name):
        self.name = name
```
Tekshiruv:
```python
print(Person("Ali").hello())
```
Kutilgan natija:
```plain text
Salom, Ali
```
### 12. Hisoblagich
Counter klassi: value 0 dan boshlanadi, inc() uni 1 ga oshiradi.

Boshlang'ich kod:
```python
class Counter:
    pass
```
Tekshiruv:
```python
c = Counter()
c.inc(); c.inc()
print(c.value)
```
Kutilgan natija:
```plain text
2
```
### 13. Bank hisobi
Account: balance = 0. deposit(x) qo'shadi; withdraw(x) pul yetsa ayirib True, aks holda False qaytaradi.

Boshlang'ich kod:
```python
class Account:
    pass
```
Tekshiruv:
```python
a = Account()
a.deposit(100)
print(a.withdraw(150), a.withdraw(40), a.balance)
```
Kutilgan natija:
```plain text
False True 60
```
### 14. Metod ichida metod
Circle(r): area() = 3.14 * r * r; info() "Yuza: 12.56" ko'rinishida qaytarsin (2 xona).

Boshlang'ich kod:
```python
class Circle:
    def __init__(self, r):
        self.r = r
```
Tekshiruv:
```python
print(Circle(2).info())
```
Kutilgan natija:
```plain text
Yuza: 12.56
```
### 15. @classmethod
Temp klassida from_f(f) klass metodi Farengeytdan Temp(c) obyekt yaratsin: c = (f-32)*5/9.

Boshlang'ich kod:
```python
class Temp:
    def __init__(self, c):
        self.c = c
```
Tekshiruv:
```python
print(Temp.from_f(212).c)
```
Kutilgan natija:
```plain text
100.0
```
## 52-dars: Vorislik
### 16. Meros olish
Animal klassidan Cat klassini yarating (bo'sh bo'lsa ham eat() ishlasin).

Boshlang'ich kod:
```python
class Animal:
    def eat(self):
        return "yeyapti"
```
Tekshiruv:
```python
print(Cat().eat(), issubclass(Cat, Animal))
```
Kutilgan natija:
```plain text
yeyapti True
```
### 17. super()
Student(Person): name va grade saqlasin, name uchun super().\_\_init\_\_ ishlating.

Boshlang'ich kod:
```python
class Person:
    def __init__(self, name):
        self.name = name
```
Tekshiruv:
```python
s = Student("Lola", 9)
print(s.name, s.grade, isinstance(s, Person))
```
Kutilgan natija:
```plain text
Lola 9 True
```
### 18. Metod qo'shish
Vehicle dan Truck yarating va unga load() metodini qo'shing: "yuk ortildi".

Boshlang'ich kod:
```python
class Vehicle:
    def move(self):
        return "yuryapti"
```
Tekshiruv:
```python
x = Truck()
print(x.move())
print(x.load())
```
Kutilgan natija:
```plain text
yuryapti
yuk ortildi
```
### 19. Ota metodini kengaytirish
Manager(Employee): salary() ota natijasiga 500 qo'shib qaytarsin (super()).

Boshlang'ich kod:
```python
class Employee:
    def salary(self):
        return 1000
```
Tekshiruv:
```python
print(Manager().salary(), Employee().salary())
```
Kutilgan natija:
```plain text
1500 1000
```
### 20. Ikki ota klass
Duck klassi Flyer va Swimmer dan meros olsin.

Boshlang'ich kod:
```python
class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer:
    def swim(self):
        return "suzadi"
```
Tekshiruv:
```python
d = Duck()
print(d.fly(), d.swim())
```
Kutilgan natija:
```plain text
uchadi suzadi
```
## 53-dars: Polimorfizm
### 21. Turli ovozlar
Dog va Cat klasslarida sound() metodi: "Vov" va "Miyov".

Boshlang'ich kod:
```python
class Dog:
    pass
class Cat:
    pass
```
Tekshiruv:
```python
for a in [Dog(), Cat()]:
    print(a.sound())
```
Kutilgan natija:
```plain text
Vov
Miyov
```
### 22. Yuzalar yig'indisi
Square(a) va Rect(a, b) da area() yozing. total(shapes) yuzalar yig'indisini qaytarsin.

Boshlang'ich kod:
```python
class Square:
    pass
class Rect:
    pass
def total(shapes):
    pass
```
Tekshiruv:
```python
print(total([Square(3), Rect(2, 5)]))
```
Kutilgan natija:
```plain text
19
```
### 23. Metodni qayta yozish
Penguin(Bird): move() "suzadi" qaytarsin.

Boshlang'ich kod:
```python
class Bird:
    def move(self):
        return "uchadi"
```
Tekshiruv:
```python
print(Bird().move(), Penguin().move())
```
Kutilgan natija:
```plain text
uchadi suzadi
```
### 24. To'lov turlari
Cash va Card klasslarida pay(x) yozing: Cash x ni, Card x + 1% ni qaytarsin.

Boshlang'ich kod:
```python
class Cash:
    pass
class Card:
    pass
```
Tekshiruv:
```python
print(*[p.pay(200) for p in (Cash(), Card())])
```
Kutilgan natija:
```plain text
200 202.0
```
## 54-dars: Inkapsulyatsiya
### 25. Protected atribut
Car(speed) tezlikni _speed atributida saqlasin.

Boshlang'ich kod:
```python
class Car:
    pass
```
Tekshiruv:
```python
print(Car(90)._speed)
```
Kutilgan natija:
```plain text
90
```
### 26. Private atribut
Safe(code): kod \_\_code da saqlansin. check(x) to'g'ri bo'lsa True qaytarsin.

Boshlang'ich kod:
```python
class Safe:
    pass
```
Tekshiruv:
```python
s = Safe("12")
print(s.check("12"), s.check("00"), hasattr(s, "__code"))
```
Kutilgan natija:
```plain text
True False False
```
### 27. Faqat o'qish metodi
Wallet: \_\_money = 50. get_money() uni qaytarsin.

Boshlang'ich kod:
```python
class Wallet:
    pass
```
Tekshiruv:
```python
w = Wallet()
print(w.get_money(), 'money' in w.__dict__)
```
Kutilgan natija:
```plain text
50 False
```
### 28. Himoyalangan balans
Bank: \_\_balance = 0. add(x) faqat x > 0 bo'lsa qo'shsin. balance() qaytarsin.

Boshlang'ich kod:
```python
class Bank:
    pass
```
Tekshiruv:
```python
b = Bank()
b.add(100)
b.add(-30)
print(b.balance())
```
Kutilgan natija:
```plain text
100
```
### 29. Private metod
Robot: \_\_secret() "42" qaytarsin; tell() uni chaqirib "Kod: 42" qaytarsin.

Boshlang'ich kod:
```python
class Robot:
    pass
```
Tekshiruv:
```python
r = Robot()
print(r.tell())
print(hasattr(r, "__secret"))
```
Kutilgan natija:
```plain text
Kod: 42
False
```
## 55-dars: Getter va Setter
### 30. @property
Person(first, last): full xossasi "Ali Valiyev" qaytarsin (qavssiz chaqiriladi).

Boshlang'ich kod:
```python
class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last
```
Tekshiruv:
```python
print(Person("Ali", "Valiyev").full)
```
Kutilgan natija:
```plain text
Ali Valiyev
```
### 31. Setter bilan tekshirish
Student.age: manfiy qiymat berilsa o'zgarmasin.

Boshlang'ich kod:
```python
class Student:
    def __init__(self):
        self._age = 10
```
Tekshiruv:
```python
s = Student()
s.age = 15
s.age = -3
print(s.age)
```
Kutilgan natija:
```plain text
15
```
### 32. ValueError
Product.price setter: 0 dan kichik bo'lsa ValueError chiqarsin.

Boshlang'ich kod:
```python
class Product:
    def __init__(self):
        self._price = 0
```
Tekshiruv:
```python
p = Product()
p.price = 20
try:
    p.price = -1
except ValueError:
    print('xato')
print(p.price)
```
Kutilgan natija:
```plain text
xato
20
```
### 33. Faqat o'qiladigan xossa
Square(a): area xossasi a*a qaytarsin, uni o'zgartirib bo'lmasin.

Boshlang'ich kod:
```python
class Square:
    def __init__(self, a):
        self.a = a
```
Tekshiruv:
```python
s = Square(6)
print(s.area)
try:
    s.area = 1
except AttributeError:
    print('mumkin emas')
```
Kutilgan natija:
```plain text
36
mumkin emas
```
## 56-dars: Dunder metodlar
### 34. \_\_str\_\_
Book(title): print(book) "Kitob: Python" chiqarsin.

Boshlang'ich kod:
```python
class Book:
    def __init__(self, title):
        self.title = title
```
Tekshiruv:
```python
print(Book("Python"))
```
Kutilgan natija:
```plain text
Kitob: Python
```
### 35. \_\_repr\_\_
Point(x, y): ro'yxatda chiqarilganda Point(1, 2) ko'rinsin.

Boshlang'ich kod:
```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
```
Tekshiruv:
```python
print([Point(1, 2)])
```
Kutilgan natija:
```plain text
[Point(1, 2)]
```
### 36. \_\_len\_\_
Playlist(songs): len(playlist) qo'shiqlar sonini qaytarsin.

Boshlang'ich kod:
```python
class Playlist:
    def __init__(self, songs):
        self.songs = songs
```
Tekshiruv:
```python
print(len(Playlist(["a", "b", "c"])))
```
Kutilgan natija:
```plain text
3
```
### 37. \_\_add\_\_
Money(n): ikki obyektni + qilganda yangi Money hosil bo'lsin.

Boshlang'ich kod:
```python
class Money:
    def __init__(self, n):
        self.n = n
```
Tekshiruv:
```python
a = Money(5)
b = Money(7)
c = a + b
print(c.n, type(c).__name__, a.n)
```
Kutilgan natija:
```plain text
12 Money 5
```
### 38. \_\_eq\_\_
User(id): id lari bir xil obyektlar == bo'lsin.

Boshlang'ich kod:
```python
class User:
    def __init__(self, id):
        self.id = id
```
Tekshiruv:
```python
print(User(1) == User(1), User(1) == User(2))
```
Kutilgan natija:
```plain text
True False
```
## 57-dars: Modullar
### 39. import math
root(x) funksiyasi math modulidan foydalanib ildiz qaytarsin.

Boshlang'ich kod:
```python
def root(x):
    pass
```
Tekshiruv:
```python
print(root(49), root(2.25))
```
Kutilgan natija:
```plain text
7.0 1.5
```
### 40. from ... import
math modulidan faqat factorial ni import qiling va f(n) da ishlating.

Boshlang'ich kod:
```python
def f(n):
    pass
```
Tekshiruv:
```python
print(f(5))
print(factorial(3))
```
Kutilgan natija:
```plain text
120
6
```
### 41. Taxallus (as)
math modulini m nomi bilan import qiling. up(x) sonni yuqoriga yaxlitlasin.

Boshlang'ich kod:
```python
def up(x):
    pass
```
Tekshiruv:
```python
print(up(4.2), m.floor(4.9))
```
Kutilgan natija:
```plain text
5 4
```
### 42. collections.Counter
top(text) eng ko'p uchragan harfni qaytarsin (Counter).

Boshlang'ich kod:
```python
def top(text):
    pass
```
Tekshiruv:
```python
print(top("banana"))
```
Kutilgan natija:
```plain text
a
```
## 58-dars: Fayllar
### 43. Faylga yozish
save(text) matnni note.txt fayliga yozsin (with open).

Boshlang'ich kod:
```python
def save(text):
    pass
```
Tekshiruv:
```python
save("Salom")
print(open("note.txt").read())
```
Kutilgan natija:
```plain text
Salom
```
### 44. Qatorlarni sanash
count_lines(path) fayldagi qatorlar sonini qaytarsin.

Boshlang'ich kod:
```python
def count_lines(path):
    pass
```
Tekshiruv:
```python
with open("a.txt", "w") as f:
    f.write("1\n2\n3\n")
print(count_lines("a.txt"))
```
Kutilgan natija:
```plain text
3
```
### 45. Oxiriga qo'shish
add(line) log.txt oxiriga yangi qator qo'shsin (eski matn o'chmasin).

Boshlang'ich kod:
```python
def add(line):
    pass
```
Tekshiruv:
```python
open("log.txt", "w").close()
add("bir")
add("ikki")
print(open("log.txt").read().split())
```
Kutilgan natija:
```plain text
['bir', 'ikki']
```
### 46. Sonlar yig'indisi
total(path): har qatorida bitta son bor fayldagi sonlar yig'indisini qaytarsin.

Boshlang'ich kod:
```python
def total(path):
    pass
```
Tekshiruv:
```python
with open("n.txt", "w") as f:
    f.write("10\n20\n5")
print(total("n.txt"))
```
Kutilgan natija:
```plain text
35
```
## 59-dars: JSON va CSV
### 47. dict -> JSON
to_json(d) lug'atni JSON matniga aylantirsin.

Boshlang'ich kod:
```python
def to_json(d):
    pass
```
Tekshiruv:
```python
s = to_json({"a": 1})
print(type(s).__name__, s)
```
Kutilgan natija:
```plain text
str {"a": 1}
```
### 48. JSON -> dict
get_name(s) JSON matnidan "name" qiymatini qaytarsin.

Boshlang'ich kod:
```python
def get_name(s):
    pass
```
Tekshiruv:
```python
print(get_name('{"name": "Ali", "age": 12}'))
```
Kutilgan natija:
```plain text
Ali
```
### 49. JSON fayl
save(d) lug'atni data.json ga yozsin, load() uni o'qib qaytarsin.

Boshlang'ich kod:
```python
def save(d):
    pass
def load():
    pass
```
Tekshiruv:
```python
save({"ball": 90})
print(load()["ball"])
```
Kutilgan natija:
```plain text
90
```
### 50. CSV o'qish
names(text): "name,age" sarlavhali CSV matnidan ismlar ro'yxatini qaytarsin.

Boshlang'ich kod:
```python
def names(text):
    pass
```
Tekshiruv:
```python
print(names("name,age\nAli,12\nLola,13"))
```
Kutilgan natija:
```plain text
['Ali', 'Lola']
```

## Yechimlar (o'qituvchi uchun)

**1. Birinchi klass**
```python
class Car:
    brand = "BMW"
```
**2. Ikki obyekt**
```python
class Dog:
    legs = 4
d1 = Dog()
d2 = Dog()
```
**3. Obyektga atribut**
```python
class Book:
    pass
b = Book()
b.title = "Python"
```
**4. Klass atributini o'zgartirish**
```python
class User:
    role = "student"
User.role = "teacher"
```
**5. Obyektlar ro'yxati**
```python
class Point:
    pass
points = [Point() for _ in range(3)]
```
**6. Konstruktor**
```python
class Student:
    def __init__(self, name, age):
        self.name = name
        self.age = age
```
**7. Standart qiymat**
```python
class Phone:
    def __init__(self, model, price=100):
        self.model = model
        self.price = price
```
**8. Hisoblangan atribut**
```python
class Rect:
    def __init__(self, w, h):
        self.w = w
        self.h = h
        self.area = w * h
```
**9. Bo'sh ro'yxat**
```python
class Team:
    def __init__(self, name):
        self.name = name
        self.members = []
```
**10. Obyektlarni sanash**
```python
class Player:
    count = 0
    def __init__(self):
        Player.count += 1
```
**11. Salomlashish**
```python
class Person:
    def __init__(self, name):
        self.name = name
    def hello(self):
        return f"Salom, {self.name}"
```
**12. Hisoblagich**
```python
class Counter:
    def __init__(self):
        self.value = 0
    def inc(self):
        self.value += 1
```
**13. Bank hisobi**
```python
class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        if x > self.balance:
            return False
        self.balance -= x
        return True
```
**14. Metod ichida metod**
```python
class Circle:
    def __init__(self, r):
        self.r = r
    def area(self):
        return 3.14 * self.r * self.r
    def info(self):
        return f"Yuza: {self.area():.2f}"
```
**15. @classmethod**
```python
class Temp:
    def __init__(self, c):
        self.c = c
    @classmethod
    def from_f(cls, f):
        return cls((f - 32) * 5 / 9)
```
**16. Meros olish**
```python
class Animal:
    def eat(self):
        return "yeyapti"
class Cat(Animal):
    pass
```
**17. super()**
```python
class Person:
    def __init__(self, name):
        self.name = name
class Student(Person):
    def __init__(self, name, grade):
        super().__init__(name)
        self.grade = grade
```
**18. Metod qo'shish**
```python
class Vehicle:
    def move(self):
        return "yuryapti"
class Truck(Vehicle):
    def load(self):
        return "yuk ortildi"
```
**19. Ota metodini kengaytirish**
```python
class Employee:
    def salary(self):
        return 1000
class Manager(Employee):
    def salary(self):
        return super().salary() + 500
```
**20. Ikki ota klass**
```python
class Flyer:
    def fly(self):
        return "uchadi"
class Swimmer:
    def swim(self):
        return "suzadi"
class Duck(Flyer, Swimmer):
    pass
```
**21. Turli ovozlar**
```python
class Dog:
    def sound(self):
        return "Vov"
class Cat:
    def sound(self):
        return "Miyov"
```
**22. Yuzalar yig'indisi**
```python
class Square:
    def __init__(self, a):
        self.a = a
    def area(self):
        return self.a ** 2
class Rect:
    def __init__(self, a, b):
        self.a, self.b = a, b
    def area(self):
        return self.a * self.b
def total(shapes):
    return sum(s.area() for s in shapes)
```
**23. Metodni qayta yozish**
```python
class Bird:
    def move(self):
        return "uchadi"
class Penguin(Bird):
    def move(self):
        return "suzadi"
```
**24. To'lov turlari**
```python
class Cash:
    def pay(self, x):
        return x
class Card:
    def pay(self, x):
        return x + x * 0.01
```
**25. Protected atribut**
```python
class Car:
    def __init__(self, speed):
        self._speed = speed
```
**26. Private atribut**
```python
class Safe:
    def __init__(self, code):
        self.__code = code
    def check(self, x):
        return x == self.__code
```
**27. Faqat o'qish metodi**
```python
class Wallet:
    def __init__(self):
        self.__money = 50
    def get_money(self):
        return self.__money
```
**28. Himoyalangan balans**
```python
class Bank:
    def __init__(self):
        self.__balance = 0
    def add(self, x):
        if x > 0:
            self.__balance += x
    def balance(self):
        return self.__balance
```
**29. Private metod**
```python
class Robot:
    def __secret(self):
        return "42"
    def tell(self):
        return "Kod: " + self.__secret()
```
**30. @property**
```python
class Person:
    def __init__(self, first, last):
        self.first = first
        self.last = last
    @property
    def full(self):
        return f"{self.first} {self.last}"
```
**31. Setter bilan tekshirish**
```python
class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, v):
        if v >= 0:
            self._age = v
```
**32. ValueError**
```python
class Product:
    def __init__(self):
        self._price = 0
    @property
    def price(self):
        return self._price
    @price.setter
    def price(self, v):
        if v < 0:
            raise ValueError
        self._price = v
```
**33. Faqat o'qiladigan xossa**
```python
class Square:
    def __init__(self, a):
        self.a = a
    @property
    def area(self):
        return self.a * self.a
```
**34. \_\_str\_\_**
```python
class Book:
    def __init__(self, title):
        self.title = title
    def __str__(self):
        return f"Kitob: {self.title}"
```
**35. \_\_repr\_\_**
```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return f"Point({self.x}, {self.y})"
```
**36. \_\_len\_\_**
```python
class Playlist:
    def __init__(self, songs):
        self.songs = songs
    def __len__(self):
        return len(self.songs)
```
**37. \_\_add\_\_**
```python
class Money:
    def __init__(self, n):
        self.n = n
    def __add__(self, o):
        return Money(self.n + o.n)
```
**38. \_\_eq\_\_**
```python
class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        return self.id == o.id
```
**39. import math**
```python
import math
def root(x):
    return math.sqrt(x)
```
**40. from ... import**
```python
from math import factorial
def f(n):
    return factorial(n)
```
**41. Taxallus (as)**
```python
import math as m
def up(x):
    return m.ceil(x)
```
**42. collections.Counter**
```python
from collections import Counter
def top(text):
    return Counter(text).most_common(1)[0][0]
```
**43. Faylga yozish**
```python
def save(text):
    with open("note.txt", "w") as f:
        f.write(text)
```
**44. Qatorlarni sanash**
```python
def count_lines(path):
    with open(path) as f:
        return len(f.readlines())
```
**45. Oxiriga qo'shish**
```python
def add(line):
    with open("log.txt", "a") as f:
        f.write(line + "\n")
```
**46. Sonlar yig'indisi**
```python
def total(path):
    with open(path) as f:
        return sum(int(x) for x in f)
```
**47. dict -> JSON**
```python
import json
def to_json(d):
    return json.dumps(d)
```
**48. JSON -> dict**
```python
import json
def get_name(s):
    return json.loads(s)["name"]
```
**49. JSON fayl**
```python
import json
def save(d):
    with open("data.json", "w") as f:
        json.dump(d, f)
def load():
    with open("data.json") as f:
        return json.load(f)
```
**50. CSV o'qish**
```python
import csv, io
def names(text):
    return [r["name"] for r in csv.DictReader(io.StringIO(text))]
```
