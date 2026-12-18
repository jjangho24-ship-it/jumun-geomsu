// 비밀번호를 계속 넣어 보는 일을 막는다. 접속한 곳(IP)마다 틀린 횟수를 센다.
// 서버 메모리에만 세므로 서버가 새로 켜지면 처음부터 센다. 그래서 비밀번호도 길어야 한다.

export const MAX_TRIES = 10;
export const LOCK_MS = 15 * 60 * 1000;
const MAX_VISITORS = 10_000;

export class LoginLimit {
  private tries = new Map<string, { count: number; until: number }>();

  /** 한 번 시도한다. 한도를 넘었으면 false */
  tryOnce(visitor: string, now = Date.now()): boolean {
    const last = this.tries.get(visitor);
    const count = last && last.until > now ? last.count : 0;
    if (count >= MAX_TRIES) return false;

    if (this.tries.size >= MAX_VISITORS) {
      for (const [key, { until }] of this.tries) if (until <= now) this.tries.delete(key);
    }
    this.tries.set(visitor, { count: count + 1, until: now + LOCK_MS });
    return true;
  }

  /** 맞게 로그인하면 틀린 횟수를 지운다 */
  reset(visitor: string): void {
    this.tries.delete(visitor);
  }
}
