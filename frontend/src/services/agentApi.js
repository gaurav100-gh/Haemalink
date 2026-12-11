/**
 * HaemaLink Agent Service API & SSE Client (Phase 6.4)
 * Connects to Agent Service at /api/agent/chat via Server-Sent Events (SSE)
 */

import { getAccessToken } from './api.js';

const AGENT_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_AGENT_BASE_URL) || '/api/agent';

/**
 * Standardized mapping of agent error codes to user-friendly messages.
 */
export const AGENT_ERROR_MAP = {
  AUTHENTICATION_FAILED: 'Please sign in again.',
  AUTHORIZATION_DENIED: 'You are not authorized to perform this action.',
  TOOL_NOT_ALLOWED: 'This operation is not available for your account.',
  TOOL_ARGUMENT_VALIDATION_FAILED: 'The requested operation could not be processed.',
  TOOL_EXECUTION_FAILED: 'HaemaLink could not complete the requested lookup.',
  LLM_TIMEOUT: 'The assistant took too long to respond.',
  REQUEST_TIMEOUT: 'The request timed out. Please try again.',
  AGENT_STEP_LIMIT: 'The assistant reached its execution limit safely.',
  REPEATED_TOOL_CALL: 'The assistant detected an operational loop and safely stopped.',
  INPUT_TOO_LARGE: 'Your message exceeds the maximum allowed length.',
  TOOL_LIMIT_EXCEEDED: 'The assistant reached the maximum tool operations limit for this query.',
  RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait a moment before trying again.',
  HITL_PENDING: 'Human approval is required to continue.',
  INTERNAL_ERROR: 'An unexpected internal error occurred. Please try again.',
};

/**
 * Formats a friendly error message from error code and raw message.
 */
export function getFriendlyErrorMessage(errorCode, rawMessage) {
  if (errorCode === 'LLM_PROVIDER_ERROR' || errorCode === 'TOOL_EXECUTION_FAILED') {
    return rawMessage || (errorCode === 'LLM_PROVIDER_ERROR'
      ? 'The AI provider is unconfigured or unavailable.'
      : 'HaemaLink could not complete the requested lookup.');
  }
  if (errorCode && AGENT_ERROR_MAP[errorCode]) {
    return AGENT_ERROR_MAP[errorCode];
  }
  return rawMessage || 'An unexpected error occurred while communicating with the assistant.';
}

/**
 * Queries Agent Service provider health & mode metadata (never exposes secrets).
 */
export async function getAgentHealth() {
  const response = await fetch(`${AGENT_BASE_URL}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Agent health check failed (HTTP ${response.status}).`);
  }
  return response.json();
}

/**
 * Translates internal tool names into user-friendly clinical activity labels.
 */
export function formatToolActivity(toolName, args = {}) {
  switch (toolName) {
    case 'get_approved_hospitals':
    case 'get_public_hospitals':
      return 'Looking up accredited medical centers...';
    case 'get_public_inventory_summary':
    case 'get_public_blood_availability':
      return 'Checking live blood bank availability...';
    case 'get_hospital_public_inventory':
      return 'Inspecting accredited hospital public blood units...';
    case 'get_eligible_donors':
      return 'Searching verified eligible blood donors...';
    case 'get_public_requests':
    case 'get_active_emergency_requests':
      return 'Scanning active emergency blood requests...';
    case 'get_public_dashboard_stats':
    case 'get_public_stats':
      return 'Retrieving platform network metrics...';
    case 'get_system_health':
      return 'Checking HaemaLink system health...';
    case 'check_blood_compatibility':
      return 'Evaluating ABO/Rh clinical compatibility rules...';
    case 'get_hospital_inventory_summary':
      return 'Querying facility inventory summary...';
    case 'get_current_user_profile':
      return 'Retrieving authenticated user profile...';
    case 'get_my_donor_profile':
      return 'Accessing donor health profile...';
    case 'get_my_donation_history':
      return 'Loading donation history records...';
    case 'get_donor_verification_status':
      return 'Checking clinical verification credentials...';
    case 'request_donor_availability_update':
      return 'Staging donor availability status update...';
    case 'get_doctor_verification_queue':
      return 'Loading clinical verification review queue...';
    case 'get_doctor_profile':
      return 'Loading clinician verification profile...';
    case 'request_doctor_verify_donor':
    case 'doctor_verify_donor':
      return 'Staging donor medical verification decision...';
    case 'get_hospital_profile':
      return 'Retrieving hospital clinical facility profile...';
    case 'get_hospital_inventory':
      return 'Loading hospital blood bank batches...';
    case 'get_hospital_blood_requests':
      return 'Loading facility emergency transfusion requests...';
    case 'get_hospital_activity_log':
      return 'Loading facility activity logs...';
    case 'request_hospital_add_inventory_batch':
    case 'hospital_add_inventory_batch':
      return 'Staging new blood inventory batch...';
    case 'request_hospital_adjust_stock':
    case 'hospital_adjust_stock':
      return 'Staging stock adjustment...';
    case 'request_hospital_update_inventory_status':
    case 'hospital_update_inventory_status':
      return 'Staging inventory batch status update...';
    case 'request_hospital_discard_inventory':
    case 'hospital_discard_inventory':
      return 'Staging biohazard discard record...';
    case 'request_hospital_update_request_status':
    case 'hospital_update_request_status':
      return 'Staging emergency request status update...';
    case 'admin_reveal_donor_contact':
      return 'Staging privileged donor contact reveal...';
    default:
      return `Processing query with ${toolName.replace(/_/g, ' ')}...`;
  }
}

/**
 * Parses an SSE text block into event name and JSON data.
 */
export function parseSseBlock(block) {
  if (!block || !block.trim()) return null;
  const lines = block.split(/\r?\n/);
  let event = 'message';
  let dataStr = '';

  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      const chunk = line.slice(5).trim();
      dataStr += (dataStr ? '\n' : '') + chunk;
    }
  }

  if (!dataStr) return null;

  try {
    const data = JSON.parse(dataStr);
    return { event, data };
  } catch {
    // Malformed JSON fallback
    return { event, data: { raw: dataStr } };
  }
}

/**
 * Sends a chat message to the Agent Service via SSE stream.
 * 
 * Supports progressive delta streaming, tool activity tracking,
 * HITL pending ticket card rendering, and abort cancellation.
 */
export async function sendAgentChatMessage({
  message,
  conversationId,
  token = null,
  signal = null,
  onMessageStart,
  onDelta,
  onToolStart,
  onToolResult,
  onHitlPending,
  onComplete,
  onError,
}) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
  };

  // Pass in-memory JWT if available
  const authToken = token || getAccessToken();
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken.trim()}`;
  }

  let response;
  try {
    response = await fetch(`${AGENT_BASE_URL}/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
      }),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      return; // Clean cancellation
    }
    const netError = {
      code: 'NETWORK_ERROR',
      message: 'Network connection failed. Please ensure the agent service is running.',
      retryable: true,
    };
    onError?.(netError);
    return;
  }

  // Handle non-200 HTTP statuses cleanly without auto-retrying loops
  if (!response.ok) {
    let errBody = null;
    try {
      errBody = await response.json();
    } catch {
      errBody = null;
    }

    if (response.status === 401) {
      onError?.({
        code: 'AUTHENTICATION_FAILED',
        message: errBody?.message || AGENT_ERROR_MAP.AUTHENTICATION_FAILED,
        retryable: false,
      });
      return;
    }

    if (response.status === 403) {
      onError?.({
        code: 'AUTHORIZATION_DENIED',
        message: errBody?.message || AGENT_ERROR_MAP.AUTHORIZATION_DENIED,
        retryable: false,
      });
      return;
    }

    if (response.status === 429) {
      onError?.({
        code: 'RATE_LIMIT_EXCEEDED',
        message: errBody?.message || AGENT_ERROR_MAP.RATE_LIMIT_EXCEEDED,
        retryable: true,
      });
      return;
    }

    onError?.({
      code: errBody?.code || 'SERVER_ERROR',
      message: errBody?.message || `Agent Service responded with HTTP ${response.status}`,
      retryable: false,
    });
    return;
  }

  // Process SSE response stream
  const reader = response.body?.getReader();
  if (!reader) {
    onError?.({
      code: 'STREAM_UNAVAILABLE',
      message: 'Response stream body is unavailable in this environment.',
      retryable: false,
    });
    return;
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || ''; // Keep trailing incomplete block in buffer

      for (const block of blocks) {
        if (!block.trim()) continue;
        const parsed = parseSseBlock(block);
        if (!parsed) continue;

        const { event, data } = parsed;
        switch (event) {
          case 'message_start':
            onMessageStart?.(data);
            break;
          case 'assistant_delta':
            if (data?.delta) {
              onDelta?.(data.delta);
            }
            break;
          case 'tool_start':
            onToolStart?.(data);
            break;
          case 'tool_result':
            onToolResult?.(data);
            break;
          case 'hitl_pending':
            onHitlPending?.(data);
            break;
          case 'message_complete':
            onComplete?.(data);
            break;
          case 'error':
            onError?.(data);
            break;
          default:
            // Ignore unrecognized event names safely
            break;
        }
      }
    }

    // Flush any remaining complete block
    if (buffer.trim()) {
      const parsed = parseSseBlock(buffer);
      if (parsed) {
        const { event, data } = parsed;
        if (event === 'assistant_delta' && data?.delta) {
          onDelta?.(data.delta);
        } else if (event === 'message_complete') {
          onComplete?.(data);
        } else if (event === 'error') {
          onError?.(data);
        }
      }
    }
  } catch (streamErr) {
    if (streamErr.name === 'AbortError') {
      return; // User cancelled
    }
    onError?.({
      code: 'STREAM_ERROR',
      message: streamErr.message || 'Stream connection interrupted.',
      retryable: false,
    });
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore reader cleanup errors
    }
  }
}
