// 개인 주택분 종합부동산세법 제8·9조, 시행령 제2조의4.
// https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7735&mi=2353
const eok = 100_000_000;
// 과세표준 상한(억 원), 2주택 이하와 3주택 이상 각 구간의 세율(천분율)
const brackets = [
  [3, 5, 5], [6, 7, 7], [12, 10, 10], [25, 13, 20],
  [50, 15, 30], [94, 20, 40], [Infinity, 27, 50],
] as const;

export function housingTax(price: number, mode: string, share = 50) {
  const deduction = (mode === 'single' ? 12 : 9) * eok;
  const first = Math.round(price * share / 100);
  const prices = mode === 'joint' ? [first, price - first] : [price];
  return prices.map(value => {
    const base = Math.floor(Math.max(0, value - deduction) * 60 / 100);
    let lower = 0;
    let tax = 0;
    for (const [limit, standard, higher] of brackets) {
      const upper = Math.min(base, limit * eok);
      tax += (upper - lower) * (mode === 'three' ? higher : standard);
      if (upper === base) break;
      lower = upper;
    }
    return { base, beforeCredits: Math.floor(tax / 1000) };
  });
}

// 소득세법 제59조의3. 근로소득만 있는 경우, 개인지방소득세 효과 포함.
// https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1030454707
export function pensionCredit(salary: number, savings: number, irp: number) {
  // Employment income only. The credit is non-refundable (소득세법 제61조).
  if (salary <= 0) return 0;
  const eligible = Math.min(Math.min(savings, 6_000_000) + irp, 9_000_000);
  return Math.round(eligible * (salary <= 55_000_000 ? 165 : 132) / 1000);
}

export function needsYouthCheck(year: number, salary: number) {
  return year === 2027 && salary > 55_000_000;
}

// All amounts are in won. Only the increase over existing contributions is shown.
export function comparePension({ year, salary, savings, irp, extra, youth }: {
  year: number; salary: number; savings: number; irp: number; extra: number; youth: boolean | null;
}) {
  if (salary <= 0 || ![salary, savings, irp, extra].every(n => Number.isSafeInteger(n) && n >= 0)) {
    return { status: 'invalid' } as const;
  }
  if (needsYouthCheck(year, salary)) {
    if (youth === true) return { status: 'youth' } as const;
    if (youth !== false) return { status: 'pending' } as const;
  }
  if (extra === 0) return { status: 'none' } as const;

  const before = pensionCredit(salary, savings, irp);
  const fill = Math.min(extra, Math.max(0, 6_000_000 - savings));
  const rows = [extra, fill, 0].map(toSavings => {
    const toIrp = extra - toSavings;
    const reduction = pensionCredit(salary, savings + toSavings, irp + toIrp) - before;
    return { toSavings, toIrp, reduction };
  });
  return { status: 'ready', rows } as const;
}

// 조세특례제한법 제91조의18. 해지 시 계좌 전체의 과세대상 순소득 기준.
// https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1024359131
export function isaTax(netIncome: number, preferential: boolean) {
  const exemption = preferential ? 4_000_000 : 2_000_000;
  return Math.round(Math.max(0, netIncome - exemption) * 99 / 1000);
}

// New account, January start, ordinary personal deposits only. ISA unused room
// carries forward. Pension savings and IRP share a yearly contribution limit.
export function contributionRoom(account: string, year: number, total: number, thisYear: number) {
  if (account === 'pension') return Math.max(0, 18_000_000 - thisYear);
  if (account === 'isa' || account === 'preferential') {
    return Math.max(0, Math.min(year * 20_000_000, 100_000_000) - total);
  }
  return Infinity;
}
