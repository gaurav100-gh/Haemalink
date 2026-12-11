import { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Bot, 
  Send, 
  Sparkles, 
  User, 
  RefreshCw, 
  ShieldAlert, 
  ShieldCheck, 
  Square, 
  AlertTriangle, 
  Loader2, 
  CheckCircle2, 
  Wrench, 
  Lock,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAccessToken } from '../services/api';
import { 
  sendAgentChatMessage, 
  getAgentHealth,
  formatToolActivity, 
  getFriendlyErrorMessage 
} from '../services/agentApi';
import AgentHitlCard from '../components/AgentHitlCard';

function generateConversationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `conv-${crypto.randomUUID()}`;
  }
  return `conv-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Safe markdown text formatter without dangerouslySetInnerHTML.
 * Formats **bold**, `code`, bullet points, and paragraphs cleanly.
 */
function FormattedAssistantText({ text }) {
  if (!text) return null;

  const lines = text.split('\n');

  return (
    <div className="agent-text-content" style={{ lineHeight: 1.6, fontSize: '0.92rem', color: '#1e293b' }}>
      {lines.map((line, lineIdx) => {
        if (!line.trim()) {
          return <div key={lineIdx} style={{ height: '8px' }} />;
        }

        // Bullet points
        const isBullet = line.trim().startsWith('•') || line.trim().startsWith('-') || line.trim().startsWith('* ');
        const cleanLine = isBullet ? line.trim().replace(/^[•\-\*]\s*/, '') : line;

        // Parse bold segments **...**
        const parts = cleanLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);

        const renderedSegments = parts.map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={partIdx} style={{ color: '#0f172a', fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code 
                key={partIdx} 
                style={{ 
                  background: '#f1f5f9', 
                  padding: '2px 6px', 
                  borderRadius: '4px', 
                  fontSize: '0.84rem', 
                  color: '#c51636',
                  fontFamily: 'monospace' 
                }}
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return part;
        });

        if (isBullet) {
          return (
            <div key={lineIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '4px', paddingLeft: '4px' }}>
              <span style={{ color: '#c51636', fontSize: '1.1rem', lineHeight: '1.2' }}>•</span>
              <span style={{ flex: 1 }}>{renderedSegments}</span>
            </div>
          );
        }

        return (
          <p key={lineIdx} style={{ marginBottom: '6px' }}>
            {renderedSegments}
          </p>
        );
      })}
    </div>
  );
}

export default function AIAssistantPage({ onNavigate }) {
  const { currentUser, isSuperAdmin, isDoctor, isHospital, isDonor } = useAuth();

  const [conversationId, setConversationId] = useState(generateConversationId);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Hello! I am the **HaemaLink Clinical AI Assistant**, an agentic intelligence gateway connected directly to our clinical database and accreditation network.

I can assist you with:
• **Blood Compatibility Rules:** Evaluating ABO/Rh forward & reverse transfusion match matrices.
• **Live Blood Bank Inventory:** Searching accredited hospitals and real-time component availability.
• **Emergency Transfusion Triage:** Inspecting urgent requests and active donor standby pools.
• **Clinical Operations & HITL Staging:** Initiating clinical inventory operations under Human-in-the-Loop review.

*Type your question below or click one of the suggested clinical queries.*`,
      time: 'Just now',
    },
  ]);

  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeToolActivity, setActiveToolActivity] = useState(null);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [providerStatus, setProviderStatus] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const abortControllerRef = useRef(null);
  const chatContainerRef = useRef(null);
  const chatBottomRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAgentHealth()
      .then((health) => {
        if (!active) return;
        setProviderStatus(health);
        setHealthError(null);
      })
      .catch((err) => {
        if (!active) return;
        setProviderStatus(null);
        setHealthError(err?.message || 'Unable to verify AI assistant provider status.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Determine user role banner label
  const getRoleLabel = () => {
    if (!currentUser) return 'Guest Mode (Public Read-Only)';
    if (isSuperAdmin()) return `Super Admin (${currentUser.username})`;
    if (isHospital()) return `Hospital Staff (${currentUser.username})`;
    if (isDoctor()) return `Accredited Doctor (${currentUser.username})`;
    if (isDonor()) return `Registered Donor (${currentUser.username})`;
    return `Authenticated (${currentUser.username})`;
  };

  // Scroll to bottom smoothly when new tokens arrive, unless user scrolled up
  useEffect(() => {
    if (!userScrolledUp && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeToolActivity, userScrolledUp]);

  // Handle user scroll detection
  const handleScroll = () => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    setUserScrolledUp(distanceToBottom > 80);
  };

  // Reset / New conversation handler
  const handleNewConversation = () => {
    if (isStreaming && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const newId = generateConversationId();
    setConversationId(newId);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'ai',
        text: `Started a new chat session. How can I assist you with clinical transfusion operations today?`,
        time: 'Just now',
      },
    ]);
    setActiveToolActivity(null);
    setIsStreaming(false);
  };

  // Stop active streaming generation
  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setActiveToolActivity(null);
  };

  // Send message to Agent Service via SSE
  const handleSend = async (customText = null) => {
    const textToSend = (customText || inputValue).trim();
    if (!textToSend || isStreaming) return;

    if (!customText) {
      setInputValue('');
    }

    const userMessageId = `usr-${Date.now()}`;
    const aiMessageId = `ai-${Date.now()}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Append user message immediately
    const userMsg = {
      id: userMessageId,
      sender: 'user',
      text: textToSend,
      time: nowTime,
    };

    // Create placeholder for assistant response
    const aiMsg = {
      id: aiMessageId,
      sender: 'ai',
      text: '',
      toolActivity: null,
      toolResults: [],
      hitlPending: null,
      error: null,
      time: nowTime,
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setIsStreaming(true);
    setUserScrolledUp(false);
    setActiveToolActivity(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // In-memory token from api.js
    const token = getAccessToken();

    await sendAgentChatMessage({
      message: textToSend,
      conversationId,
      token,
      signal: controller.signal,

      onMessageStart: (startData) => {
        if (startData?.mode || startData?.provider) {
          setProviderStatus((prev) => ({
            ...(prev || {}),
            mode: startData.mode || prev?.mode,
            provider: startData.provider || prev?.provider,
            configured: startData.mode !== 'unconfigured',
          }));
        }
      },

      onDelta: (delta) => {
        setMessages((prev) => {
          return prev.map((msg) => {
            if (msg.id === aiMessageId) {
              return { ...msg, text: msg.text + delta };
            }
            return msg;
          });
        });
      },

      onToolStart: (toolData) => {
        const activityLabel = formatToolActivity(toolData.toolName, toolData.args);
        setActiveToolActivity(activityLabel);
        setMessages((prev) => {
          return prev.map((msg) => {
            if (msg.id === aiMessageId) {
              return { ...msg, toolActivity: activityLabel };
            }
            return msg;
          });
        });
      },

      onToolResult: (resultData) => {
        setActiveToolActivity(null);
        setMessages((prev) => {
          return prev.map((msg) => {
            if (msg.id === aiMessageId) {
              const updatedResults = [
                ...(msg.toolResults || []),
                {
                  toolName: resultData.toolName,
                  isError: resultData.isError,
                  label: formatToolActivity(resultData.toolName).replace('...', ' completed.'),
                },
              ];
              return { ...msg, toolActivity: null, toolResults: updatedResults };
            }
            return msg;
          });
        });
      },

      onHitlPending: (envelope) => {
        setActiveToolActivity(null);
        setMessages((prev) => {
          return prev.map((msg) => {
            if (msg.id === aiMessageId) {
              return { ...msg, hitlPending: envelope, toolActivity: null };
            }
            return msg;
          });
        });
      },

      onComplete: () => {
        setIsStreaming(false);
        setActiveToolActivity(null);
        abortControllerRef.current = null;
      },

      onError: (err) => {
        setIsStreaming(false);
        setActiveToolActivity(null);
        abortControllerRef.current = null;

        const friendlyMsg = getFriendlyErrorMessage(err?.code, err?.message);
        setMessages((prev) => {
          return prev.map((msg) => {
            if (msg.id === aiMessageId) {
              return {
                ...msg,
                error: {
                  code: err?.code || 'ERROR',
                  message: friendlyMsg,
                },
                toolActivity: null,
              };
            }
            return msg;
          });
        });
      },
    });
  };

  const samplePrompts = [
    'What blood types can safely receive O- red blood cells?',
    'What are the universal plasma transfusion rules?',
    'Show accredited hospitals and facility types',
    'What is the standard cooling-off interval between donations?',
    'Check hospital blood inventory availability',
  ];

  return (
    <div style={{ maxWidth: '1040px', margin: '30px auto 80px', padding: '0 20px' }}>
      {/* Top Header Card */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '20px',
        padding: '16px 24px',
        borderRadius: '16px',
        background: 'rgba(255, 255, 255, 0.95)',
        boxShadow: '0 4px 20px -2px rgba(197, 22, 54, 0.08)',
        border: '1px solid rgba(197, 22, 54, 0.12)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'var(--grad-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(197, 22, 54, 0.35)',
          }}>
            <Bot size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                HaemaLink AI Assistant
              </h1>
              {(() => {
                const mode = healthError ? 'offline' : (providerStatus?.mode || 'checking');
                const badge =
                  mode === 'live'
                    ? { bg: 'rgba(16, 185, 129, 0.1)', color: '#059669', dot: '#10b981', text: 'Live AI' }
                    : mode === 'mock'
                      ? { bg: '#fffbeb', color: '#b45309', dot: '#f59e0b', text: 'Mock / Dev Mode' }
                      : mode === 'unconfigured' || mode === 'offline'
                        ? { bg: '#fef2f2', color: '#b91c1c', dot: '#ef4444', text: mode === 'offline' ? 'Service Offline' : 'LLM Unconfigured' }
                        : { bg: '#f1f5f9', color: '#475569', dot: '#94a3b8', text: 'Checking...' };
                return (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: badge.bg,
                    color: badge.color,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: badge.dot }} />
                    {badge.text}
                  </span>
                );
              })()}
            </div>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '2px 0 0 0' }}>
              Autonomous clinical tool orchestration &amp; human-in-the-loop review
            </p>
          </div>
        </div>

        {/* Right Header Status & Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: '8px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            fontSize: '0.78rem',
            color: '#475569',
          }}>
            {currentUser ? <ShieldCheck size={14} color="#059669" /> : <Lock size={14} color="#94a3b8" />}
            <span style={{ fontWeight: 600 }}>{getRoleLabel()}</span>
          </div>

          <button
            type="button"
            onClick={handleNewConversation}
            className="btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              color: '#334155',
            }}
            title="Start a new chat session"
          >
            <RefreshCw size={13} />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Honest Provider Configuration / Mode Notice */}
      {(healthError || providerStatus?.mode === 'mock' || providerStatus?.mode === 'unconfigured') && (
        <div
          role="status"
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '12px',
            background: healthError || providerStatus?.mode === 'unconfigured' ? '#fef2f2' : '#fffbeb',
            border: `1px solid ${healthError || providerStatus?.mode === 'unconfigured' ? '#fecaca' : '#fde68a'}`,
            color: healthError || providerStatus?.mode === 'unconfigured' ? '#991b1b' : '#92400e',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>
              {healthError
                ? 'AI Service Unreachable:'
                : providerStatus?.mode === 'unconfigured'
                  ? 'Live LLM Provider Not Configured:'
                  : 'Explicit Mock / Development Mode Active:'}
            </strong>{' '}
            {healthError || providerStatus?.message}
          </div>
        </div>
      )}

      {/* Main Chat Conversation Container */}
      <div 
        ref={chatContainerRef}
        onScroll={handleScroll}
        style={{
          background: 'rgba(255, 255, 255, 0.95)',
          borderRadius: '16px',
          boxShadow: '0 4px 24px -2px rgba(15, 23, 42, 0.06)',
          border: '1px solid rgba(0, 0, 0, 0.06)',
          height: '560px',
          overflowY: 'auto',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        {messages.map((msg) => {
          const isAi = msg.sender === 'ai';

          return (
            <div 
              key={msg.id}
              style={{
                display: 'flex',
                justifyContent: isAi ? 'flex-start' : 'flex-end',
                gap: '12px',
                alignItems: 'flex-start',
              }}
            >
              {/* AI Avatar */}
              {isAi && (
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: 'var(--grad-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  flexShrink: 0,
                  marginTop: '2px',
                  boxShadow: '0 2px 8px rgba(197, 22, 54, 0.25)',
                }}>
                  <Bot size={18} />
                </div>
              )}

              {/* Message Bubble */}
              <div style={{
                maxWidth: '82%',
                minWidth: '160px',
                borderRadius: isAi ? '4px 16px 16px 16px' : '16px 4px 16px 16px',
                padding: '14px 18px',
                background: isAi ? '#f8fafc' : 'var(--grad-primary)',
                color: isAi ? '#0f172a' : '#ffffff',
                border: isAi ? '1px solid #e2e8f0' : 'none',
                boxShadow: isAi ? '0 2px 8px rgba(0,0,0,0.03)' : '0 4px 14px rgba(197, 22, 54, 0.25)',
              }}>
                {/* User Message */}
                {!isAi && (
                  <div style={{ fontSize: '0.92rem', lineHeight: 1.5, wordBreak: 'break-word' }}>
                    {msg.text}
                  </div>
                )}

                {/* Assistant Message */}
                {isAi && (
                  <>
                    {/* Tool Completed Chips */}
                    {msg.toolResults && msg.toolResults.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                        {msg.toolResults.map((tr, trIdx) => (
                          <span 
                            key={trIdx}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              background: tr.isError ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                              color: tr.isError ? '#dc2626' : '#059669',
                            }}
                          >
                            {tr.isError ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                            {tr.label}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Active Tool Execution Indicator */}
                    {msg.toolActivity && (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        background: 'rgba(197, 22, 54, 0.08)',
                        color: 'var(--crimson-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        marginBottom: '10px',
                        animation: 'pulse 2s infinite',
                      }}>
                        <Loader2 size={13} className="animate-spin" />
                        <span>{msg.toolActivity}</span>
                      </div>
                    )}

                    {/* Formatted Text */}
                    {msg.text ? (
                      <FormattedAssistantText text={msg.text} />
                    ) : (
                      isStreaming && !msg.error && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '0.84rem' }}>
                          <Loader2 size={14} className="animate-spin" />
                          <span>HaemaLink AI is reasoning...</span>
                        </div>
                      )
                    )}

                    {/* Inline HITL Pending Ticket Card */}
                    {msg.hitlPending && (
                      <AgentHitlCard ticket={msg.hitlPending} />
                    )}

                    {/* Structured Error Banner */}
                    {msg.error && (
                      <div style={{
                        marginTop: '10px',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#b91c1c',
                        fontSize: '0.82rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}>
                        <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                        <div>
                          <strong>{msg.error.code}:</strong> {msg.error.message}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Timestamp */}
                <div style={{
                  fontSize: '0.68rem',
                  color: isAi ? '#94a3b8' : 'rgba(255, 255, 255, 0.75)',
                  marginTop: '8px',
                  textAlign: 'right',
                }}>
                  {msg.time}
                </div>
              </div>

              {/* User Avatar */}
              {!isAi && (
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  flexShrink: 0,
                  marginTop: '2px',
                }}>
                  <User size={18} />
                </div>
              )}
            </div>
          );
        })}

        <div ref={chatBottomRef} />
      </div>

      {/* Suggested Prompt Chips */}
      <div style={{ marginTop: '14px', marginBottom: '12px' }}>
        <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600, marginBottom: '6px' }}>
          Suggested Clinical Queries:
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {samplePrompts.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isStreaming}
              onClick={() => handleSend(prompt)}
              style={{
                fontSize: '0.78rem',
                padding: '6px 12px',
                borderRadius: '20px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                color: '#334155',
                cursor: isStreaming ? 'not-allowed' : 'pointer',
                opacity: isStreaming ? 0.6 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s',
              }}
              onMouseOver={(e) => { if (!isStreaming) e.currentTarget.style.borderColor = 'var(--crimson-primary)'; }}
              onMouseOut={(e) => { if (!isStreaming) e.currentTarget.style.borderColor = '#e2e8f0'; }}
            >
              <Sparkles size={11} color="var(--crimson-primary)" />
              <span>{prompt}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Input Chat Box & Controls */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'rgba(255, 255, 255, 0.98)',
          padding: '10px 14px',
          borderRadius: '16px',
          boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.08)',
          border: '1px solid rgba(197, 22, 54, 0.2)',
        }}
      >
        <input
          type="text"
          value={inputValue}
          disabled={isStreaming}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={isStreaming ? 'HaemaLink AI is processing request...' : 'Ask about blood compatibility, hospital availability, or clinical records...'}
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            fontSize: '0.92rem',
            background: 'transparent',
            color: '#0f172a',
            padding: '8px 6px',
          }}
          aria-label="Ask HaemaLink AI Assistant"
        />

        {/* Streaming Stop Button */}
        {isStreaming ? (
          <button
            type="button"
            onClick={handleStopGeneration}
            aria-label="Stop generation"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 16px',
              borderRadius: '10px',
              background: '#fef2f2',
              color: '#dc2626',
              border: '1px solid #fecaca',
              fontWeight: 600,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <Square size={14} fill="#dc2626" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputValue.trim()}
            aria-label="Send message to HaemaLink AI Assistant"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 18px',
              borderRadius: '10px',
              background: inputValue.trim() ? 'var(--grad-primary)' : '#e2e8f0',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
              fontSize: '0.84rem',
              cursor: inputValue.trim() ? 'pointer' : 'not-allowed',
              boxShadow: inputValue.trim() ? '0 4px 12px rgba(197, 22, 54, 0.3)' : 'none',
              transition: 'all 0.2s',
            }}
          >
            <span>Send</span>
            <Send size={14} />
          </button>
        )}
      </form>
    </div>
  );
}
