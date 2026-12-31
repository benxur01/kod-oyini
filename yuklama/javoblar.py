"""O'quvchilar yozadigan kodlar. To'g'rilari kutubxonadagidan boshqacha yozilgan, qisman va xatolari ham haqiqiy xatolar.

Kutilgan baho qo'lda yozilmaydi: `expected` har kodni shu kompyuterda ishlatib, o'tgan testlarni o'zi sanaydi.
Tekshiruvchining bahosi shu bilan solishtiriladi."""
import subprocess
import sys
import tempfile

ANSWERS = {
    "51-3": {
        "correct": ["""class Account:
    balance = 0

    def deposit(self, x):
        self.balance = self.balance + x

    def withdraw(self, amount):
        enough = amount <= self.balance
        if enough:
            self.balance = self.balance - amount
        return enough
""", """from dataclasses import dataclass


@dataclass
class Account:
    balance: int = 0

    def deposit(self, x):
        self.balance += x

    def withdraw(self, x):
        self.balance, ok = (self.balance - x, True) if self.balance - x >= 0 else (self.balance, False)
        return ok
"""],
        "partial": ["""class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, x):
        self.balance += x
    def withdraw(self, x):
        if x >= self.balance:
            return False
        self.balance -= x
        return True
"""],
        "wrong": ["class Account:\n    balance = 0\n    def deposit(x):\n        balance += x\n"],
    },
    "54-4": {
        "correct": ["""class Bank:
    __balance = 0

    def add(self, x):
        self.__balance += max(x, 0)

    def balance(self):
        return self.__balance
""", """class Bank:
    def __init__(self):
        self.__balance = 0
        self._tarix = []

    def add(self, x):
        if not x > 0:
            return
        self._tarix.append(x)
        self.__balance = sum(self._tarix)

    def balance(self):
        return self.__balance
"""],
        "partial": ["""class Bank:
    def __init__(self):
        self.pul = 0
    def add(self, x):
        if x > 0:
            self.pul += x
    def balance(self):
        return self.pul
"""],
        "wrong": ["class Bank:\n    def add(self, x):\n        self.balance = x\n"],
    },
    "55-2": {
        "correct": ["""class Student:
    def __init__(self):
        self._age = 10

    def _get(self):
        return self._age

    def _set(self, value):
        self._age = self._age if value < 0 else value

    age = property(_get, _set)
""", """class Student:
    def __init__(self):
        self.__dict__["age"] = 10

    def __setattr__(self, name, value):
        if name != "age" or value >= 0:
            self.__dict__[name] = value
"""],
        "partial": ["""class Student:
    def __init__(self):
        self._age = 10
    @property
    def age(self):
        return self._age
    @age.setter
    def age(self, v):
        if v > 0:
            self._age = v
"""],
        "wrong": ["class Student:\n    def __init__(self):\n        self.age = 10\n    def age(self, v)\n        self.age = v\n"],
    },
    "56-5": {
        "correct": ["""class User:
    def __init__(self, id):
        self.id = id

    def __eq__(self, other):
        return isinstance(other, User) and other.id == self.id
""", """from dataclasses import dataclass


@dataclass(frozen=True)
class User:
    id: int
"""],
        "partial": ["""class User:
    def __init__(self, id):
        self.id = id
    def __eq__(self, o):
        return self.id is o.id
    def __ne__(self, o):
        return True
"""],
        "wrong": ["class User:\n    def __init__(self, id):\n        self.id = id\n    def __eq__(self, o):\n        return self.id = o.id\n"],
    },
    "53-4": {
        "correct": ["""class Cash:
    foiz = 0

    def pay(self, x):
        return x


class Card(Cash):
    def pay(self, x):
        return x * 101 / 100
""", """Cash = type("Cash", (), {"pay": lambda self, x: x})
Card = type("Card", (), {"pay": lambda self, x: x / 100 + x})
"""],
        "partial": ["class Cash:\n    def pay(self, x):\n        return x\nclass Card:\n    def pay(self, x):\n        return x + 2.0\n"],
        "wrong": ["class Cash:\n    def pay(self, x):\n        print(x)\nclass Card:\n    def pay(self, x):\n        print(x + x * 0.01)\n"],
    },
    "53-2": {
        "correct": ["""class Rect:
    def __init__(self, a, b):
        self.sides = (a, b)

    def area(self):
        first, second = self.sides
        return first * second


class Square(Rect):
    def __init__(self, a):
        super().__init__(a, a)


def total(shapes):
    result = 0
    for shape in shapes:
        result += shape.area()
    return result
"""],
        "partial": ["""class Square:
    def __init__(self, a):
        self.a = a
    def area(self):
        return self.a * self.a
class Rect:
    def __init__(self, a, b):
        self.a, self.b = a, b
    def area(self):
        return self.a * self.b
def total(shapes):
    return shapes[0].area() + shapes[1].area()
"""],
        "wrong": ["class Square:\n    pass\nclass Rect:\n    pass\ndef total(shapes):\n    return shapes\n"],
    },
    "57-4": {
        "correct": ["""def top(text):
    best = text[0]
    for letter in text:
        if text.count(letter) > text.count(best):
            best = letter
    return best
"""],
        "partial": ["def top(text):\n    return text[1:2]\n"],
        "wrong": ["def top(text):\n    return Counter(text)\n"],
    },
}
LOOPS = ["while True:\n    pass\n", "n = 1\nwhile n > 0:\n    n += 1\nprint(n)\n",
         "def hisob():\n    i = 0\n    while i < 10:\n        i = i\nhisob()\n"]
TASKS = list(ANSWERS)

# Test savoli: kod o'rnida "javob:<raqam>", baho 1 testdan 0 yoki 1. 2 baravar ball: hisob ham tekshiriladi.
TEST = "test"
TEST_TASK = {"type": "QUIZ", "points": "DOUBLE", "statement": "Bu kod nima chiqaradi?", "codeBlock": "x = {1: 'a'}\nprint(type(x))",
             "answers": [{"text": t, "correct": t == "dict"} for t in ("list", "tuple", "dict", "set")]}
CHOICES = {f"javob:{i}": int(a["correct"]) for i, a in enumerate(TEST_TASK["answers"])}


def _output(code):
    with tempfile.TemporaryDirectory() as folder:
        try:
            done = subprocess.run([sys.executable, "-I", "-c", code], cwd=folder, capture_output=True, text=True, timeout=20)
        except subprocess.TimeoutExpired:
            return None
    return None if done.returncode else _clean(done.stdout)


def _clean(text):
    return "\n".join(line.rstrip() for line in text.split("\n")).rstrip("\n")


def expected(library_task):
    """@return {kod: o'tgan testlar soni}"""
    tests = [(library_task["sampleCheck"], library_task["sampleOutput"])]
    tests += [(t["check"], t["output"]) for t in library_task["hiddenTests"]]
    result = {code: 0 for code in LOOPS}
    for codes in ANSWERS[library_task["id"]].values():
        for code in codes:
            result[code] = sum(_output(f"{code.rstrip()}\n{check}") == _clean(output) for check, output in tests)
    return result, len(tests)


if __name__ == "__main__":
    import json
    import pathlib
    library = json.loads((pathlib.Path(__file__).parents[1] / "backend/src/main/resources/library/tasks-50.json").read_text())
    for task in library if isinstance(library, list) else library["tasks"]:
        if task["id"] in ANSWERS:
            passed, total = expected(task)
            for kind, codes in ANSWERS[task["id"]].items():
                counts = [passed[code] for code in codes]
                print(task["id"], kind, counts, "/", total)
                assert all({"correct": n == total, "partial": 0 < n < total, "wrong": n == 0}[kind] for n in counts)
