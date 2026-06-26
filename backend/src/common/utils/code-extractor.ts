const KEYWORDS = ['验证码', '校验码', '动态码', 'code', 'verification', 'otp', 'pin', 'passcode'];

export function extractVerificationCode(message: string): string | null {
  if (!message) return null;
  const normalized = message.replace(/\s+/g, ' ');
  const candidates = [...normalized.matchAll(/(?<!\d)(\d{4,8})(?!\d)/g)]
    .map((match) => ({ value: match[1], index: match.index ?? 0 }))
    .filter((item) => !looksLikeDateOrPhoneFragment(item.value));

  if (candidates.length === 0) return null;
  const lowered = normalized.toLowerCase();
  const scored = candidates.map((candidate) => {
    let score = 0;
    for (const keyword of KEYWORDS) {
      const idx = lowered.indexOf(keyword.toLowerCase());
      if (idx >= 0) {
        const distance = Math.abs(candidate.index - idx);
        score += Math.max(0, 100 - distance);
      }
    }
    if (candidate.value.length === 6) score += 10;
    return { ...candidate, score };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored[0].value;
}

function looksLikeDateOrPhoneFragment(value: string): boolean {
  if (/^(19|20)\d{2}$/.test(value)) return true;
  if (/^1[3-9]\d{5,7}$/.test(value)) return true;
  if (/^0000+$/.test(value)) return true;
  return false;
}
