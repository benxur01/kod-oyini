import { describe, expect, it } from 'vitest';
import { ServerClock } from './clock';

const at = (ms: number) => new Date(ms).toISOString();

describe('ServerClock', () => {
  it("qurilma soati 1 soatga xato bo'lsa ham server vaqtini beradi", () => {
    const clock = new ServerClock(() => 1_000);
    clock.sample(at(3_601_000), 900, 1_100);
    expect(clock.now()).toBe(3_601_000);
  });

  it("aniqroq o'lchov eskisini toraytiradi, sekin so'rov esa buzmaydi", () => {
    const clock = new ServerClock(() => 0);
    clock.sample(at(10_000), 0, 2_000); // farq 8000..10000
    expect(clock.now()).toBe(9_000);
    clock.sample(at(10_000), 0, 100); // 9900..10000
    expect(clock.now()).toBe(9_900);
    clock.sample(at(10_000), 0, 5_000); // 5000..10000 ichida, o'zgarmaydi
    expect(clock.now()).toBe(9_900);
  });

  it("hodisa faqat quyi chegara: kechikkani soatni orqaga surmaydi", () => {
    const clock = new ServerClock(() => 0);
    clock.sampleEvent(at(5_000), 100);
    expect(clock.now()).toBe(4_900);
    clock.sampleEvent(at(5_000), 3_000);
    expect(clock.now()).toBe(4_900);
    clock.sampleEvent(at(5_000), 20);
    expect(clock.now()).toBe(4_980);
  });

  it("o'yin paytida qurilma soati o'zgartirilsa keyingi so'rov tuzatadi", () => {
    let local = 1_000;
    const clock = new ServerClock(() => local);
    clock.sample(at(1_000), 1_000, 1_000);
    local += 60_000;
    clock.sample(at(2_000), local, local + 100);
    expect(clock.now()).toBeGreaterThanOrEqual(1_900);
    expect(clock.now()).toBeLessThanOrEqual(2_000);
  });
});
