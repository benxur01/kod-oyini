/**
 * Server soati. Qurilma soati noto'g'ri bo'lsa ham taymer hammada bir xil tugashi uchun `endsAt` shu soat bilan
 * solishtiriladi.
 */
export class ServerClock {
  private offset: number | null = null;

  constructor(private readonly local: () => number = Date.now) {}

  now(): number {
    return this.local() + (this.offset ?? 0);
  }

  /**
   * So'rov `sentAt` da ketib, javob `receivedAt` da keldi (qurilma vaqti). Server vaqti shu oraliqda olingan, demak
   * haqiqiy farq [server - receivedAt, server - sentAt] ichida. Bor qiymat shu oraliqqa to'g'ri kelsa o'zgarmaydi:
   * taymer har so'rovda sakramaydi.
   */
  sample(serverTime: string, sentAt: number, receivedAt: number): void {
    const server = Date.parse(serverTime);
    const low = server - receivedAt;
    const high = server - sentAt;
    this.offset = this.offset === null ? (low + high) / 2 : Math.min(high, Math.max(low, this.offset));
  }

  /** Hodisa yo'lda qancha yurgani noma'lum, u faqat quyi chegarani beradi. */
  sampleEvent(serverTime: string, receivedAt: number): void {
    const low = Date.parse(serverTime) - receivedAt;
    if (this.offset === null || low > this.offset) this.offset = low;
  }
}
