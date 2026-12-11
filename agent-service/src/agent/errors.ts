/**
 * Normalized Agent Error Codes
 */
export enum AgentErrorCode {
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  AUTHORIZATION_DENIED = 'AUTHORIZATION_DENIED',
  TOOL_NOT_ALLOWED = 'TOOL_NOT_ALLOWED',
  TOOL_ARGUMENT_VALIDATION_FAILED = 'TOOL_ARGUMENT_VALIDATION_FAILED',
  TOOL_EXECUTION_FAILED = 'TOOL_EXECUTION_FAILED',
  TOOL_TIMEOUT = 'TOOL_TIMEOUT',
  LLM_TIMEOUT = 'LLM_TIMEOUT',
  LLM_RATE_LIMITED = 'LLM_RATE_LIMITED',
  LLM_PROVIDER_ERROR = 'LLM_PROVIDER_ERROR',
  AGENT_STEP_LIMIT = 'AGENT_STEP_LIMIT',
  REPEATED_TOOL_CALL = 'REPEATED_TOOL_CALL',
  INPUT_TOO_LARGE = 'INPUT_TOO_LARGE',
  REQUEST_TIMEOUT = 'REQUEST_TIMEOUT',
  HITL_PENDING = 'HITL_PENDING',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export class AgentError extends Error {
  constructor(
    public readonly code: AgentErrorCode,
    message: string,
    public readonly retryable: boolean = false,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AgentError';
  }
}
