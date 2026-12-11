/**
 * Sanitizer for PII and secrets redaction and prompt delimitation.
 */

export class Sanitizer {
  private static readonly EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  // Matches Indian (+91 XXXXX XXXXX, 98765 43210, 09876543210) and international phone numbers (10-15 digits)
  private static readonly PHONE_REGEX = /(?<![a-zA-Z0-9_])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?(?:\d[\s.-]?){6,14}\d(?![a-zA-Z0-9_])/g;
  private static readonly JWT_REGEX = /\beyJ[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\b/g;
  private static readonly BEARER_REGEX = /Bearer\s+[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+/gi;
  private static readonly API_KEY_REGEX = /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-(?:proj-|live-|test-)?[0-9A-Za-z_-]{16,})\b/g;
  private static readonly PASSWORD_JSON_REGEX = /"(password|rawPassword|passwordHash|secret|token|apiKey|authorization|otp|email|userEmail|phone|contactNumber|patientName|medicalNotes|regNumber|licenseNumber)"\s*:\s*"[^"]+"/gi;

  /**
   * Redacts sensitive PII (emails, Indian & international phone numbers, clinical notes)
   * and credentials (JWTs, API keys, passwords, OTPs) before entering prompt context,
   * conversation memory, or logs.
   */
  static redactSensitive(text: string): string {
    if (!text) return text;

    // Temporarily preserve domain reference IDs and ISO dates so phone regex cannot corrupt them
    const preservedRefs: string[] = [];
    const reserve = (match: string) => {
      preservedRefs.push(match);
      return `__HAEMA_REF_${preservedRefs.length - 1}__`;
    };

    let preserved = text
      .replace(/\b(?:TKT|DNR|HOSP|DOC|BATCH|INV|REQ)-[a-zA-Z0-9-]+\b/g, reserve)
      .replace(/\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?\b/g, reserve);

    preserved = preserved
      .replace(this.BEARER_REGEX, 'Bearer [REDACTED_JWT]')
      .replace(this.JWT_REGEX, '[REDACTED_JWT]')
      .replace(this.API_KEY_REGEX, '[REDACTED_API_KEY]')
      .replace(this.PASSWORD_JSON_REGEX, '"$1":"[REDACTED]"')
      .replace(this.EMAIL_REGEX, '[PROTECTED_EMAIL]')
      .replace(this.PHONE_REGEX, (match) => {
        const digitCount = match.replace(/[^0-9]/g, '').length;
        return digitCount >= 10 && digitCount <= 15 ? '[PROTECTED_PHONE]' : match;
      });

    for (let i = 0; i < preservedRefs.length; i++) {
      preserved = preserved.replace(`__HAEMA_REF_${i}__`, preservedRefs[i]);
    }

    return preserved;
  }

  /**
   * Wraps system rules in strict delimiter tags to prevent prompt injection.
   */
  static wrapSystemPolicy(policy: string): string {
    return `<system_policy>\n${policy.trim()}\n</system_policy>`;
  }

  /**
   * Wraps user messages in isolated delimiter tags.
   */
  static wrapUserTurn(userMessage: string): string {
    const cleaned = this.redactSensitive(userMessage.trim());
    return `<user_turn>\n${cleaned}\n</user_turn>`;
  }

  /**
   * Wraps tool observation results in isolated delimiter tags.
   */
  static wrapToolResult(toolName: string, result: string): string {
    const cleaned = this.redactSensitive(result.trim());
    return `<tool_result name="${toolName}">\n${cleaned}\n</tool_result>`;
  }
}
