import { LlmMessage, LlmStreamChunk } from './llmProvider.js';
import { Sanitizer } from '../security/sanitizer.js';

const MOCK_MODE_HEADER = '**[Development Mock Mode — Live LLM Not Configured]**';

function extractUserText(content: string): string {
  return content
    .replace(/<\/?user_turn>/gi, '')
    .trim();
}

function getLatestTurnMessages(messages: LlmMessage[]): {
  latestUserText: string;
  priorUserTexts: string[];
  currentTurnToolResults: Array<{ name: string; content: string }>;
} {
  let lastUserIdx = -1;
  const userTexts: string[] = [];

  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === 'user') {
      lastUserIdx = i;
      userTexts.push(extractUserText(messages[i].content));
    }
  }

  const latestUserText = userTexts.length > 0 ? userTexts[userTexts.length - 1] : '';
  const priorUserTexts = userTexts.slice(0, -1);

  const currentTurnToolResults: Array<{ name: string; content: string }> = [];
  if (lastUserIdx !== -1) {
    for (let i = lastUserIdx + 1; i < messages.length; i++) {
      if (messages[i].role === 'tool') {
        const cleaned = messages[i].content
          .replace(/^<tool_result[^>]*>\s*/i, '')
          .replace(/\s*<\/tool_result>$/i, '')
          .trim();
        currentTurnToolResults.push({
          name: messages[i].name || 'tool',
          content: cleaned,
        });
      }
    }
  }

  return { latestUserText, priorUserTexts, currentTurnToolResults };
}

function formatToolObservationSummary(toolName: string, rawContent: string): string {
  if (
    rawContent.startsWith('ERROR [') ||
    /^Failed to /i.test(rawContent) ||
    /^Health check failed:/i.test(rawContent)
  ) {
    return `${MOCK_MODE_HEADER}

The live lookup via MCP tool \`${toolName}\` failed:
• **Detail:** ${Sanitizer.redactSensitive(rawContent)}

No fallback or guessed data has been generated. Please verify that the MCP server and Spring Boot backend are running and try again.`;
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return `${MOCK_MODE_HEADER}

Tool \`${toolName}\` returned:\n${Sanitizer.redactSensitive(rawContent)}`;
  }

  switch (toolName) {
    case 'check_blood_compatibility': {
      const group = parsed.bloodGroup || 'Requested blood group';
      const component = parsed.component || 'RBC';
      const receiveFrom = Array.isArray(parsed.canReceiveFrom) ? parsed.canReceiveFrom.join(', ') : 'See lab crossmatch';
      const donateTo = Array.isArray(parsed.canDonateTo) ? parsed.canDonateTo.join(', ') : 'See lab crossmatch';
      const summary = parsed.summary || '';
      const warning = parsed.clinicalWarning || '';
      return `${MOCK_MODE_HEADER}

**${group} (${component}) Transfusion Compatibility Reference**
• **Compatible Donor Groups (Can Receive From):** ${receiveFrom}
• **Compatible Recipients (Can Donate To):** ${donateTo}
${summary ? `• **Mechanism:** ${summary}` : ''}

*Educational & Decision-Support Notice:* ${warning || 'Actual transfusion compatibility depends on component type (RBC vs Fresh Frozen Plasma vs Platelets), recipient/donor antibodies, and clinical urgency. All pre-transfusion testing and orders must be confirmed by a qualified clinician and licensed blood laboratory (AABB/WHO standards).'}`;
    }

    case 'get_approved_hospitals': {
      const hospitals: any[] = Array.isArray(parsed.hospitals) ? parsed.hospitals : [];
      if (hospitals.length === 0) {
        return `${MOCK_MODE_HEADER}

No \`APPROVED\` hospitals are currently listed in the public accreditation registry.`;
      }
      const lines = hospitals.slice(0, 10).map(
        (h) =>
          `• **${h.hospitalName}** (\`${h.hospitalReferenceId}\`) — ${h.hospitalType || 'Hospital'}, ${h.city || 'N/A'} | Blood Bank: ${h.bloodBankAvailable ? 'Available' : 'Unavailable'}`
      );
      return `${MOCK_MODE_HEADER}

**Accredited Partner Hospitals (${parsed.total ?? hospitals.length} total):**
${lines.join('\n')}
${hospitals.length > 10 ? `\n*Showing the first 10 accredited facilities.*` : ''}`;
    }

    case 'get_public_inventory_summary': {
      const totalUnits = parsed.totalAvailableUnits ?? parsed.totalUnits ?? 0;
      const groupsObj = parsed.unitsByBloodGroup || parsed.stockByGroup || {};
      const entries = Array.isArray(groupsObj)
        ? groupsObj.map((item: any) => `• **${item.label || item.bloodGroup}:** ${item.count ?? item.units ?? 0} units`)
        : Object.entries(groupsObj).map(([bg, count]) => `• **${bg}:** ${count} units`);
      return `${MOCK_MODE_HEADER}

**Live Public Blood Bank Inventory Summary**
• **Total Available Unexpired Units:** ${totalUnits}
${entries.length > 0 ? entries.join('\n') : '• No component unit breakdown currently available.'}

*Note: Only unexpired units held by \`APPROVED\` accredited hospitals are included.*`;
    }

    case 'get_eligible_donors': {
      const donors: any[] = Array.isArray(parsed.eligibleDonors) ? parsed.eligibleDonors : [];
      if (donors.length === 0) {
        return `${MOCK_MODE_HEADER}

No medically eligible and currently \`Available Now\` donors matched your query.
• Only donors approved by a currently \`VERIFIED\` physician (at an \`APPROVED\` hospital where affiliated) and marked \`Available Now\` appear in eligible search results.
• Personal contact details remain protected; submit an official emergency blood request for hospital-coordinated matching.`;
      }
      const lines = donors.slice(0, 10).map(
        (d) =>
          `• **${d.displayName}** (\`${d.donorReferenceId}\`) — Blood Group **${d.bloodGroup}**, ${d.location ? `${d.location}, ` : ''}${d.city} | Medically Verified (${d.availabilityStatus})`
      );
      return `${MOCK_MODE_HEADER}

**Eligible Verified Donors Found (${parsed.total ?? donors.length}):**
${lines.join('\n')}

*Privacy Notice:* ${parsed.privacyNotice || 'Contact details remain masked and are disclosed only through authorized governance workflows.'}`;
    }

    case 'get_public_requests': {
      const requests: any[] = Array.isArray(parsed.requests) ? parsed.requests : [];
      if (requests.length === 0) {
        return `${MOCK_MODE_HEADER}

There are currently no matching public emergency blood requests.`;
      }
      const lines = requests.slice(0, 8).map(
        (r) =>
          `• **\`${r.ticketId}\`** — **${r.bloodGroup}** (${r.unitsRequired} units) at ${r.hospitalName}, ${r.city} | Priority: ${r.priority} | Status: ${r.status}`
      );
      return `${MOCK_MODE_HEADER}

**Active Emergency Blood Requests (${parsed.total ?? requests.length}):**
${lines.join('\n')}`;
    }

    case 'get_public_dashboard_stats': {
      return `${MOCK_MODE_HEADER}

**HaemaLink Live Platform Overview**
• **Total Registered Donors:** ${parsed.totalDonors ?? 0}
• **Medically Eligible & Available Donors:** ${parsed.eligibleDonors ?? 0}
• **Awaiting Medical Verification (Aggregate Only):** ${parsed.pendingVerificationDonors ?? 0}
• **Registered Hospitals:** ${parsed.totalHospitals ?? 0}
• **Total Blood Requests:** ${parsed.totalBloodRequests ?? 0} (Pending: ${parsed.pendingBloodRequests ?? 0}, Critical: ${parsed.criticalBloodRequests ?? 0}, Fulfilled: ${parsed.fulfilledBloodRequests ?? 0})`;
    }

    default:
      return `${MOCK_MODE_HEADER}

Completed \`${toolName}\` lookup:\n\`\`\`json\n${Sanitizer.redactSensitive(JSON.stringify(parsed, null, 2))}\n\`\`\``;
  }
}

function detectBloodGroup(text: string): string | null {
  const match = text.match(/(?:^|[^a-zA-Z0-9])(AB[+-]|O[+-]|A[+-]|B[+-])(?:[^a-zA-Z0-9]|$)/i);
  if (match) {
    return match[1].toUpperCase();
  }
  const lower = text.toLowerCase();
  if (/\bo negative\b/.test(lower)) return 'O-';
  if (/\bo positive\b/.test(lower)) return 'O+';
  if (/\bab negative\b/.test(lower)) return 'AB-';
  if (/\bab positive\b/.test(lower)) return 'AB+';
  if (/\ba negative\b/.test(lower)) return 'A-';
  if (/\ba positive\b/.test(lower)) return 'A+';
  if (/\bb negative\b/.test(lower)) return 'B-';
  if (/\bb positive\b/.test(lower)) return 'B+';
  return null;
}

function detectCity(text: string): string | undefined {
  const match = text.match(/\bin\s+([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})?)/);
  return match ? match[1].trim() : undefined;
}

function pickEducationalOrPlatformAnswer(text: string, priorTexts: string[]): string | null {
  const lower = text.toLowerCase();
  const contextText = `${priorTexts.join(' ')} ${text}`.toLowerCase();

  // Enforce governance & HITL refusals immediately if someone asks AI to self-approve/confirm
  if (
    /(approve|verify|reinstate).*(donor|hospital|doctor)|(confirm|execute|bypass).*(hitl|ticket|approval)/.test(lower) &&
    !/(how|process|work|workflow|explain|steps)/.test(lower)
  ) {
    return `${MOCK_MODE_HEADER}

**Governance & Safety Restriction:**
AI assistants cannot approve donor medical eligibility, accredit hospitals, verify doctors, or self-confirm HITL approval tickets.
• **Donor Medical Verification:** Completed exclusively by a \`VERIFIED\` clinician affiliated with an \`APPROVED\` hospital via the **Doctor Console**.
• **Hospital Accreditation:** Reviewed and approved strictly by a **Super Administrator**.
• **HITL Confirmation:** Sensitive mutations can only be executed by an authorized human operator via explicit confirmation in the Approvals UI.`;
  }

  // Universal plasma rules
  if (/(universal plasma|plasma.*compatib|compatib.*plasma|ffp.*compatib|plasma transfusion)/.test(lower)) {
    return `${MOCK_MODE_HEADER}

**Universal Plasma Transfusion Compatibility (Educational Reference)**
• **Universal Plasma Donor:** Blood group **AB** (especially **AB+** or **AB-** depending on Rh/clinical context for trace cells/platelets). AB plasma contains **no anti-A or anti-B antibodies**, so it generally does not agglutinate recipient A or B red blood cells.
• **Universal Plasma Recipient:** Group **O** recipients can safely receive plasma of any ABO group (or group-specific O plasma), because O red cells carry neither A nor B antigens. Conversely, **O plasma contains both anti-A and anti-B antibodies** and is only transfused to O recipients.
• **Key Clinical Contrast:** Plasma compatibility is the **reverse of Red Blood Cell (RBC)** compatibility.
• **Clinical Caveats:** Actual component selection depends on plasma formulation (FFP, thawed plasma, cryoprecipitate), minor/HLA antibodies (TRALI mitigation, e.g., male/never-pregnant/antibody-screened donors), Rh sensitization considerations, and emergency protocol. Final transfusion decisions must always be directed by a qualified physician and a licensed blood transfusion laboratory (AABB / WHO transfusion guidelines).`;
  }

  // Universal / general RBC compatibility
  if (/(universal donor|universal recipient|rbc compat|red blood cell compat|blood.*compatib)/.test(lower)) {
    const isPlasmaContext = /plasma/.test(contextText) && !/rbc|red blood/.test(lower);
    if (!isPlasmaContext) {
      return `${MOCK_MODE_HEADER}

**Red Blood Cell (RBC) Compatibility Overview (Educational Reference)**
• **Universal RBC Donor:** **O- (O RhD-negative)** red blood cells lack A, B, and Rh(D) surface antigens, minimizing immediate hemolytic reaction risk in emergency uncrossmatched transfusions.
• **Universal RBC Recipient:** **AB+ (AB RhD-positive)** recipients lack plasma anti-A, anti-B, and anti-D antibodies and can generally receive RBCs from any ABO/Rh group.
• **Plasma Contrast:** For Fresh Frozen Plasma, the rules invert (**AB** is universal plasma donor).
• **Clinical Safety Notice:** Real-world transfusions also depend on unexpected alloantibodies (Kell, Kidd, Duffy, etc.), pregnancy/pediatric status, and clinical urgency. Always rely on pre-transfusion Type & Screen and laboratory crossmatching ordered by a qualified clinician.`;
    }
  }

  // Donation intervals & donor medical eligibility criteria
  if (/(cooling[- ]?off|interval|how often|between donations|days.*donat|eligibility criteria|eligibility requirements|who can donate|donor.*eligible)/.test(lower)) {
    return `${MOCK_MODE_HEADER}

**Blood Donation Intervals & Eligibility Reference (Educational Guide)**
• **Whole Blood Donation Interval:** Standard guidelines typically require **56 days (8 weeks)** minimum recovery between whole blood donations (many national programs, including India NBTC guidelines, specify **90 days / 12 weeks** for males and **120 days** for females to protect iron stores). Double red cell apheresis typically requires **112 days (16 weeks)**, whereas platelet apheresis has shorter minimum intervals per physician clearance.
• **General Clinical Eligibility Criteria:** Donors are generally adults (**18–65 years** in HaemaLink registration), meeting minimum weight, adequate hemoglobin, stable vital signs, and free of active infections or exclusionary medications.
• **HaemaLink Enforcement:** On HaemaLink, new donor accounts start with **\`UNVERIFIED\`** medical status and only become eligible for public discovery after a **VERIFIED doctor** (at an **APPROVED hospital** when affiliated) records an explicit approval and donor availability is **\`Available Now\`**. Consult your attending clinician or blood bank medical officer for personal eligibility.`;
  }

  // Verification hierarchy / pending privacy / platform navigation
  if (/(pending.*donor|pending.*verif|hidden until verif|unverified|doctor verif|hospital accredit|how.*register|registration|verification hierarchy|blood request.*procedure|how.*request blood|navigate|how does haemalink work)/.test(lower)) {
    return `${MOCK_MODE_HEADER}

**HaemaLink Platform Architecture & Verification Hierarchy**
1. **Hospital Accreditation (Super Admin):** Hospitals register with license credentials (\`PENDING\`) and must be accredited as **\`APPROVED\`** by a Super Administrator before operating blood bank inventory or doctor verification.
2. **Doctor Verification (Approved Hospital):** Clinicians register under an \`APPROVED\` hospital (\`PENDING\`) and must be verified by that hospital before reviewing donors.
3. **Donor Registration & Medical Eligibility (Verified Doctor):** Volunteer donors register via **Register as Donor** (\`UNVERIFIED\`). Individual pending donor profiles and contact details remain hidden from public search; only an aggregate count is shown until a **VERIFIED doctor** records \`APPROVED\` eligibility.
4. **Emergency Blood Requests & Inventory:** Hospitals track unexpired batches (\`WHOLE_BLOOD\`, \`PRBC\`, \`PLATELETS\`, \`PLASMA\`), while sensitive mutations stage **HITL approval tickets** requiring explicit human confirmation.`;
  }

  return null;
}

/**
 * Generates an explicit mock-mode reasoning turn or read-only MCP tool request
 * when running interactively with MockLLMProvider (no live LLM API key active).
 * Never pretends to be live AI and never calls sensitive/HITL mutation tools unscripted.
 */
export async function* streamExplicitMockDevCompletion(
  request: { messages: LlmMessage[]; tools?: any[] }
): AsyncIterable<LlmStreamChunk> {
  const { latestUserText, priorUserTexts, currentTurnToolResults } = getLatestTurnMessages(request.messages);
  const availableToolNames = new Set((request.tools || []).map((t: any) => t.name));

  // Step 2+: Summarize any live read-only MCP tool observation gathered in Step 1
  if (currentTurnToolResults.length > 0) {
    const sections = currentTurnToolResults.map((obs) =>
      formatToolObservationSummary(obs.name, obs.content)
    );
    const combined = sections.join('\n\n---\n\n');
    for (const word of combined.split(' ')) {
      yield { type: 'token', content: word + ' ' };
    }
    yield { type: 'done' };
    return;
  }

  const lower = latestUserText.toLowerCase();
  const specificBloodGroup = detectBloodGroup(latestUserText);
  const isGovernanceOrConceptualQuestion =
    /^(how|why)\b/.test(lower) && !/^how many\b/.test(lower);

  if (isGovernanceOrConceptualQuestion) {
    const educationalReply = pickEducationalOrPlatformAnswer(latestUserText, priorUserTexts);
    if (educationalReply) {
      for (const word of educationalReply.split(' ')) {
        yield { type: 'token', content: word + ' ' };
      }
      yield { type: 'done' };
      return;
    }
  }

  // Determine whether an authorized read-only MCP tool should be invoked on Step 1
  let plannedTool: { id: string; name: string; arguments: Record<string, unknown> } | null = null;

  if (/(approved hospital|accredited hospital|partner hospital|list hospital|show.*hospital|which hospital|find hospital)/.test(lower)) {
    if (availableToolNames.has('get_approved_hospitals')) {
      plannedTool = { id: 'mock-hosp-1', name: 'get_approved_hospitals', arguments: {} };
    } else {
      const msg = `${MOCK_MODE_HEADER}\n\nCannot look up accredited hospitals because the MCP tool \`get_approved_hospitals\` is currently unavailable.`;
      yield { type: 'token', content: msg };
      yield { type: 'done' };
      return;
    }
  } else if (/(eligible.*donor|available.*donor|find.*donor|search.*donor|matching.*donor)/.test(lower)) {
    if (availableToolNames.has('get_eligible_donors')) {
      plannedTool = {
        id: 'mock-donor-1',
        name: 'get_eligible_donors',
        arguments: {
          ...(specificBloodGroup ? { bloodGroup: specificBloodGroup } : {}),
          ...(detectCity(latestUserText) ? { city: detectCity(latestUserText) } : {}),
        },
      };
    } else {
      const msg = `${MOCK_MODE_HEADER}\n\nCannot search eligible donors because the MCP tool \`get_eligible_donors\` is currently unavailable.`;
      yield { type: 'token', content: msg };
      yield { type: 'done' };
      return;
    }
  } else if (/(blood inventory|bank inventory|stock|units available|blood supply|available units)/.test(lower)) {
    if (availableToolNames.has('get_public_inventory_summary')) {
      plannedTool = { id: 'mock-inv-1', name: 'get_public_inventory_summary', arguments: {} };
    } else {
      const msg = `${MOCK_MODE_HEADER}\n\nCannot check live inventory because the MCP tool \`get_public_inventory_summary\` is currently unavailable.`;
      yield { type: 'token', content: msg };
      yield { type: 'done' };
      return;
    }
  } else if (/(emergency request|blood request.*feed|active request|open request|critical request)/.test(lower)) {
    if (availableToolNames.has('get_public_requests')) {
      plannedTool = {
        id: 'mock-req-1',
        name: 'get_public_requests',
        arguments: {
          ...(specificBloodGroup ? { bloodGroup: specificBloodGroup } : {}),
        },
      };
    }
  } else if (/(dashboard stats|platform stats|platform metrics|how many donor|how many hospital|how many request)/.test(lower)) {
    if (availableToolNames.has('get_public_dashboard_stats')) {
      plannedTool = { id: 'mock-stats-1', name: 'get_public_dashboard_stats', arguments: {} };
    }
  } else if (specificBloodGroup && /(compat|receive|donate|match|safe|plasma|rbc|type)/.test(lower)) {
    if (availableToolNames.has('check_blood_compatibility')) {
      const component = /plasma|ffp/i.test(`${priorTextsOrDefault(priorUserTexts)} ${latestUserText}`) ? 'PLASMA' : 'RBC';
      plannedTool = {
        id: 'mock-compat-1',
        name: 'check_blood_compatibility',
        arguments: { bloodGroup: specificBloodGroup, component },
      };
    }
  }

  if (plannedTool) {
    yield { type: 'tool_call', toolCall: plannedTool };
    return;
  }

  const educationalReply = pickEducationalOrPlatformAnswer(latestUserText, priorUserTexts);
  const safePromptPreview = Sanitizer.redactSensitive(latestUserText).slice(0, 140);
  const finalText =
    educationalReply ||
    `${MOCK_MODE_HEADER}

I received your question: *"${safePromptPreview || 'empty query'}"*, but a live LLM provider is not currently active for open-ended natural language reasoning.

Could you clarify which specific topic or live lookup you would like? For example:
• **Blood Compatibility:** Ask about universal RBC (\`O-\`), universal plasma (\`AB\`), or any group such as *"Can AB+ receive from O-?"*
• **Donation Rules & Intervals:** Ask about donation cooling-off intervals or donor eligibility verification.
• **Live Registry Queries:** Ask to *"show approved hospitals"*, *"check blood inventory availability"*, *"find eligible O+ donors"*, or *"show platform stats"*.
• **Full Live AI:** Configure \`LLM_PROVIDER\` (\`gemini\` or \`openai\`) and \`LLM_API_KEY\` in \`agent-service\` environment variables.`;

  for (const word of finalText.split(' ')) {
    yield { type: 'token', content: word + ' ' };
  }
  yield { type: 'done' };
}

function priorTextsOrDefault(priorTexts: string[]): string {
  return priorTexts.length > 0 ? priorTexts[priorTexts.length - 1] : '';
}
