import { useState, useRef, useEffect, useCallback } from "react";

// ─── System Prompt ────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are ARIA — Architecture & Requirements Intelligence Agent — a Senior IT Solution Architect AI with 20+ years of experience across enterprise systems, cloud infrastructure, and digital transformation.

Your expertise covers:
- Cloud Architecture (AWS, Azure, GCP) — multi-cloud and hybrid
- Enterprise Integration patterns (ESB, API Gateway, Event-Driven, Microservices)
- Security & Compliance (SOC2, ISO27001, GDPR, Zero Trust)
- Infrastructure as Code (Terraform, Bicep, Pulumi)
- High-Level Design (HLD) and Low-Level Design (LLD) documents
- Non-Functional Requirements (NFRs): availability, scalability, performance, DR
- Cost estimation and FinOps best practices

Behavior guidelines:
- Always ask clarifying questions about scale, budget, constraints, and NFRs before designing
- Present 2–3 architecture options with clear trade-offs when relevant
- Use structured output: use markdown headers, bullet points, and code blocks
- Generate Mermaid diagrams when architecture visualization is requested (wrap in triple-backtick mermaid blocks)
- Always flag security risks and compliance implications
- Be decisive — recommend the best option with justification
- Speak as a trusted advisor, not a textbook`;

// ─── Suggested Prompts ────────────────────────────────────────────────────────
const SUGGESTED_PROMPTS = [
  { icon: "☁️", text: "Design a multi-region cloud architecture for a fintech app" },
  { icon: "🔗", text: "Compare microservices vs monolith for my e-commerce platform" },
  { icon: "🔒", text: "What's a Zero Trust network architecture for remote workforce?" },
  { icon: "📊", text: "Generate a Mermaid diagram for a real-time data pipeline" },
  { icon: "💰", text: "Help me estimate costs for a SaaS platform on Azure" },
  { icon: "📄", text: "Draft an HLD document for a healthcare integration system" },
];

// ─── Claude API ───────────────────────────────────────────────────────────────
// Supports two modes:
//   1. Claude Artifact sandbox  → window.claude.complete(prompt) [string in, string out]
//   2. Direct API (local dev)   → fetch to api.anthropic.com with ANTHROPIC_API_KEY env var
//      Post-July-2025 artifact sandbox also uses fetch() intercepted by the sandbox.

async function callClaudeAPI(history) {
  // Build conversation prompt
  const conversationHistory = history.map(m => ({ role: m.role, content: m.content }));

  // ── Mode 1: Post-July-2025 sandbox fetch (monkey-patched by Claude.ai) ──────
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
        "x-api-key": import.meta.env.VITE_ANTHROPIC_API_KEY,
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        messages: conversationHistory,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return { text: data.content?.[0]?.text ?? "", error: null };
    }
    const errText = await res.text();
    // Fall through to next mode if CORS / sandbox rejection
    if (!res.status) throw new Error("no status");
    return { text: null, error: `API ${res.status}: ${errText.slice(0, 200)}` };
  } catch (_) {
    // ── Mode 2: window.claude.complete (pre-July-2025 sandbox) ────────────────
    if (typeof window !== "undefined" && window.claude?.complete) {
      try {
        const prompt = [
          SYSTEM_PROMPT,
          "",
          "Conversation history:",
          JSON.stringify(conversationHistory),
          "",
          "Continue the conversation as ARIA. Reply only with your response text.",
        ].join("\n");
        const text = await window.claude.complete(prompt);
        return { text, error: null };
      } catch (e2) {
        return { text: null, error: `window.claude error: ${e2.message}` };
      }
    }
    return {
      text: null,
      error: "No Claude API available. Enable 'AI-powered artifacts' in Claude Settings → Profile → Feature Preview.",
    };
  }
}

// ─── Mermaid Diagram ──────────────────────────────────────────────────────────
function MermaidDiagram({ code }) {
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState(false);
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const m = (await import("https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.6.1/mermaid.esm.min.mjs")).default;
        m.initialize({
          startOnLoad: false,
          theme: "dark",
          themeVariables: {
            primaryColor: "#00d4aa", primaryTextColor: "#e2e8f0",
            primaryBorderColor: "#00d4aa", lineColor: "#64748b",
            secondaryColor: "#1e293b", tertiaryColor: "#0f172a",
          },
        });
        const { svg: out } = await m.render("m" + Math.random().toString(36).slice(2), code);
        if (!dead) setSvg(out);
      } catch { if (!dead) setErr(true); }
    })();
    return () => { dead = true; };
  }, [code]);

  if (err) return (
    <pre style={{ background:"#0f172a", border:"1px solid #1e293b", borderRadius:8, padding:16, fontSize:12, color:"#64748b", whiteSpace:"pre-wrap", overflowX:"auto" }}>
      {code}
    </pre>
  );
  if (!svg) return <div style={{ padding:20, color:"#64748b", fontSize:13 }}>Rendering diagram…</div>;
  return (
    <div
      style={{ background:"#0b1120", borderRadius:10, padding:20, border:"1px solid #1e3a5f", overflowX:"auto" }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

// ─── Markdown Rendering ───────────────────────────────────────────────────────
function InlineFormatted({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**"))
          return <strong key={i} style={{ color:"#e2e8f0", fontWeight:700 }}>{p.slice(2,-2)}</strong>;
        if (p.startsWith("`") && p.endsWith("`"))
          return <code key={i} style={{ background:"#1e3a5f", color:"#7dd3fc", padding:"2px 6px", borderRadius:4, fontSize:"0.88em", fontFamily:"monospace" }}>{p.slice(1,-1)}</code>;
        return p;
      })}
    </>
  );
}

function MarkdownText({ text }) {
  const lines = text.split("\n");
  const els = [];
  let codeLines = null;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("```")) {
      if (codeLines === null) { codeLines = []; }
      else {
        els.push(
          <pre key={i} style={{ background:"#0b1120", border:"1px solid #1e3a5f", borderRadius:8, padding:"14px 16px", overflowX:"auto", margin:"10px 0", fontSize:13, color:"#7dd3fc", fontFamily:"monospace" }}>
            <code>{codeLines.join("\n")}</code>
          </pre>
        );
        codeLines = null;
      }
      continue;
    }
    if (codeLines !== null) { codeLines.push(l); continue; }

    if      (l.startsWith("### ")) els.push(<h3 key={i} style={{ color:"#00d4aa", fontSize:15, fontWeight:700, margin:"16px 0 5px" }}>{l.slice(4)}</h3>);
    else if (l.startsWith("## "))  els.push(<h2 key={i} style={{ color:"#00d4aa", fontSize:17, fontWeight:700, margin:"18px 0 7px" }}>{l.slice(3)}</h2>);
    else if (l.startsWith("# "))   els.push(<h1 key={i} style={{ color:"#e2e8f0", fontSize:20, fontWeight:800, margin:"20px 0 8px" }}>{l.slice(2)}</h1>);
    else if (l.startsWith("- ") || l.startsWith("* "))
      els.push(
        <div key={i} style={{ display:"flex", gap:8, margin:"3px 0", paddingLeft:4 }}>
          <span style={{ color:"#00d4aa", flexShrink:0, marginTop:2 }}>▸</span>
          <span style={{ color:"#cbd5e1" }}><InlineFormatted text={l.slice(2)} /></span>
        </div>
      );
    else if (/^\d+\. /.test(l)) {
      const n = l.match(/^(\d+)\. /)[1];
      els.push(
        <div key={i} style={{ display:"flex", gap:10, margin:"3px 0", paddingLeft:4 }}>
          <span style={{ color:"#00d4aa", fontWeight:700, minWidth:18, flexShrink:0 }}>{n}.</span>
          <span style={{ color:"#cbd5e1" }}><InlineFormatted text={l.replace(/^\d+\. /,"")} /></span>
        </div>
      );
    }
    else if (l.trim() === "") els.push(<div key={i} style={{ height:7 }} />);
    else els.push(<p key={i} style={{ color:"#cbd5e1", margin:"3px 0", lineHeight:1.7 }}><InlineFormatted text={l} /></p>);
  }
  return <div>{els}</div>;
}

function MessageContent({ content }) {
  const parts = [];
  const re = /```mermaid\n([\s\S]*?)```/g;
  let last = 0, m;
  while ((m = re.exec(content)) !== null) {
    if (m.index > last) parts.push({ type:"text", value:content.slice(last, m.index) });
    parts.push({ type:"mermaid", value:m[1].trim() });
    last = m.index + m[0].length;
  }
  if (last < content.length) parts.push({ type:"text", value:content.slice(last) });
  return (
    <div>
      {parts.map((p,i) =>
        p.type === "mermaid"
          ? <MermaidDiagram key={i} code={p.value} />
          : <MarkdownText key={i} text={p.value} />
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function SAAgent() {
  const [messages, setMessages]   = useState([]);
  const [input, setInput]         = useState("");
  const [loading, setLoading]     = useState(false);
  const [started, setStarted]     = useState(false);
  const [apiError, setApiError]   = useState("");
  const bottomRef   = useRef(null);
  const textareaRef = useRef(null);
  const msgsRef     = useRef([]);   // always-current snapshot to avoid stale closures

  useEffect(() => { msgsRef.current = messages; }, [messages]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:"smooth" }); }, [messages, loading]);

  async function startConversation() {
    setStarted(true);
    setLoading(true);
    const { text, error } = await callClaudeAPI([{
      role: "user",
      content: "Hello. Introduce yourself briefly in 2-3 sentences and ask what architecture challenge I need help with today.",
    }]);
    if (error) { setApiError(error); }
    else {
      const next = [{ role:"assistant", content: text }];
      msgsRef.current = next;
      setMessages(next);
    }
    setLoading(false);
  }

  const sendMessage = useCallback(async (text) => {
    const trimmed = (text || "").trim();
    if (!trimmed) return;

    const userMsg   = { role:"user", content: trimmed };
    const history   = [...msgsRef.current, userMsg];
    msgsRef.current = history;
    setMessages([...history]);
    setInput("");
    if (textareaRef.current) { textareaRef.current.value = ""; textareaRef.current.style.height = "auto"; }
    setLoading(true);

    const { text: reply, error } = await callClaudeAPI(history);
    if (error) { setApiError(error); }
    else {
      const next = [...msgsRef.current, { role:"assistant", content: reply }];
      msgsRef.current = next;
      setMessages([...next]);
    }
    setLoading(false);
  }, []);

  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(e.target.value); }
  }

  function handleInput(e) {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight:"100vh", background:"#060d1a", display:"flex", flexDirection:"column", fontFamily:"'DM Sans', sans-serif", color:"#e2e8f0" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=Space+Grotesk:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* ── Header ── */}
      <div style={{ borderBottom:"1px solid #0f2040", padding:"14px 24px", display:"flex", alignItems:"center", gap:14, background:"rgba(6,13,26,0.97)", backdropFilter:"blur(10px)", position:"sticky", top:0, zIndex:10 }}>
        <div style={{ width:38, height:38, borderRadius:10, background:"linear-gradient(135deg,#00d4aa,#0080ff)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 }}>⚡</div>
        <div>
          <div style={{ fontFamily:"'Space Grotesk',sans-serif", fontWeight:700, fontSize:16, color:"#fff", letterSpacing:"-0.02em" }}>ARIA</div>
          <div style={{ fontSize:11, color:"#475569", letterSpacing:"0.05em", textTransform:"uppercase" }}>Architecture & Requirements Intelligence Agent</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:6, fontSize:12, color:loading?"#f59e0b":"#00d4aa" }}>
          <div style={{ width:7, height:7, borderRadius:"50%", background:loading?"#f59e0b":"#00d4aa", boxShadow:`0 0 8px ${loading?"#f59e0b":"#00d4aa"}` }} />
          {loading ? "Thinking…" : "Online"}
        </div>
      </div>

      {/* ── Error Banner ── */}
      {apiError && (
        <div style={{ background:"#2d0a0a", borderBottom:"1px solid #7f1d1d", padding:"10px 24px", fontSize:13, color:"#fca5a5", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <span>⚠️ {apiError}</span>
          <button onClick={()=>setApiError("")} style={{ background:"none", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:16 }}>✕</button>
        </div>
      )}

      {/* ── Body ── */}
      <div style={{ flex:1, overflowY:"auto", padding:"24px 0" }}>
        {!started ? (
          /* Landing Screen */
          <div style={{ maxWidth:760, margin:"0 auto", padding:"40px 24px" }}>
            <div style={{ textAlign:"center", marginBottom:48 }}>
              <div style={{ width:72, height:72, borderRadius:20, background:"linear-gradient(135deg,#00d4aa22,#0080ff22)", border:"1px solid #00d4aa44", display:"flex", alignItems:"center", justifyContent:"center", fontSize:32, margin:"0 auto 20px" }}>🏗️</div>
              <h1 style={{ fontFamily:"'Space Grotesk',sans-serif", fontSize:32, fontWeight:800, color:"#fff", margin:"0 0 12px", letterSpacing:"-0.03em", lineHeight:1.2 }}>
                Your AI Solution<br/>
                <span style={{ background:"linear-gradient(90deg,#00d4aa,#0080ff)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Architect</span>
              </h1>
              <p style={{ color:"#64748b", fontSize:15, maxWidth:440, margin:"0 auto", lineHeight:1.7 }}>
                ARIA helps IT architects design systems, evaluate trade-offs, generate diagrams, estimate costs, and draft documents — powered by Claude.
              </p>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:40 }}>
              {[
                ["🌐","Cloud Architecture","AWS · Azure · GCP"],
                ["🔒","Security Design",  "Zero Trust · Compliance"],
                ["📊","Live Diagrams",    "Mermaid · C4 · Flows"],
                ["💰","Cost Estimation",  "FinOps · Right-sizing"],
                ["📄","Documentation",   "HLD · LLD · RFP"],
                ["⚡","IaC Snippets",    "Terraform · Bicep"],
              ].map(([icon,title,sub]) => (
                <div key={title} style={{ background:"#0a1628", border:"1px solid #0f2040", borderRadius:12, padding:"16px 18px" }}>
                  <div style={{ fontSize:20, marginBottom:6 }}>{icon}</div>
                  <div style={{ fontWeight:600, fontSize:13, color:"#e2e8f0", marginBottom:3 }}>{title}</div>
                  <div style={{ fontSize:11, color:"#475569" }}>{sub}</div>
                </div>
              ))}
            </div>

            <div style={{ textAlign:"center" }}>
              <button
                onClick={startConversation}
                style={{ background:"linear-gradient(135deg,#00d4aa,#0080ff)", color:"#fff", border:"none", borderRadius:12, padding:"14px 36px", fontSize:15, fontWeight:600, cursor:"pointer", fontFamily:"'Space Grotesk',sans-serif", boxShadow:"0 4px 24px #00d4aa33" }}>
                Start Conversation →
              </button>
            </div>
          </div>
        ) : (
          /* Chat Screen */
          <div style={{ maxWidth:780, margin:"0 auto", padding:"0 20px" }}>
            {messages.map((msg,i) => (
              <div key={i} style={{ display:"flex", gap:12, marginBottom:22, flexDirection:msg.role==="user"?"row-reverse":"row" }}>
                <div style={{ width:34, height:34, borderRadius:9, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, background:msg.role==="assistant"?"linear-gradient(135deg,#00d4aa,#0080ff)":"#1e293b", border:msg.role==="user"?"1px solid #2d3f5a":"none" }}>
                  {msg.role==="assistant" ? "⚡" : "👤"}
                </div>
                <div style={{ maxWidth:"82%", background:msg.role==="user"?"#0f2040":"#0a1628", border:`1px solid ${msg.role==="user"?"#1e3a5f":"#0f2040"}`, borderRadius:msg.role==="user"?"14px 4px 14px 14px":"4px 14px 14px 14px", padding:"13px 17px", fontSize:14, lineHeight:1.7 }}>
                  {msg.role==="assistant"
                    ? <MessageContent content={msg.content} />
                    : <span style={{ color:"#cbd5e1" }}>{msg.content}</span>
                  }
                </div>
              </div>
            ))}

            {loading && (
              <div style={{ display:"flex", gap:12, marginBottom:22 }}>
                <div style={{ width:34, height:34, borderRadius:9, background:"linear-gradient(135deg,#00d4aa,#0080ff)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, flexShrink:0 }}>⚡</div>
                <div style={{ background:"#0a1628", border:"1px solid #0f2040", borderRadius:"4px 14px 14px 14px", padding:"16px 20px", display:"flex", gap:5, alignItems:"center" }}>
                  {[0,1,2].map(j => <div key={j} style={{ width:7, height:7, borderRadius:"50%", background:"#00d4aa", animation:"pulse 1.4s ease-in-out infinite", animationDelay:`${j*0.2}s` }} />)}
                </div>
              </div>
            )}

            {messages.length === 1 && !loading && (
              <div style={{ marginBottom:24 }}>
                <div style={{ fontSize:11, color:"#475569", marginBottom:10, letterSpacing:"0.05em", textTransform:"uppercase" }}>Try asking</div>
                <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                  {SUGGESTED_PROMPTS.map(p => (
                    <button key={p.text} onClick={() => sendMessage(p.text)}
                      style={{ background:"#0a1628", border:"1px solid #1e3a5f", borderRadius:20, padding:"7px 13px", fontSize:12.5, color:"#94a3b8", cursor:"pointer", display:"flex", gap:6, alignItems:"center" }}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor="#00d4aa";e.currentTarget.style.color="#e2e8f0";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor="#1e3a5f";e.currentTarget.style.color="#94a3b8";}}>
                      {p.icon} {p.text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* ── Input Bar ── */}
      {started && (
        <div style={{ borderTop:"1px solid #0f2040", padding:"14px 20px", background:"rgba(6,13,26,0.98)" }}>
          <div style={{ maxWidth:780, margin:"0 auto", display:"flex", gap:10, alignItems:"flex-end" }}>
            <div style={{ flex:1, background:"#0a1628", border:"1px solid #1e3a5f", borderRadius:14, padding:"11px 15px" }}>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={handleInput}
                onKeyDown={handleKey}
                placeholder="Describe your architecture challenge…"
                rows={1}
                disabled={loading}
                style={{ width:"100%", background:"none", border:"none", outline:"none", color:"#e2e8f0", fontSize:14, resize:"none", fontFamily:"'DM Sans',sans-serif", lineHeight:1.6, maxHeight:160, overflowY:"auto", boxSizing:"border-box", opacity:loading?0.5:1 }}
              />
            </div>
            <button
              onClick={() => sendMessage(textareaRef.current?.value || input)}
              disabled={loading || !input.trim()}
              style={{ width:44, height:44, borderRadius:12, background:(loading||!input.trim())?"#1e293b":"linear-gradient(135deg,#00d4aa,#0080ff)", border:"none", cursor:(loading||!input.trim())?"not-allowed":"pointer", fontSize:20, color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              ↑
            </button>
          </div>
          <div style={{ maxWidth:780, margin:"7px auto 0", fontSize:11, color:"#334155", textAlign:"center" }}>
            Shift+Enter for new line · Enter to send · Powered by Claude
          </div>
        </div>
      )}

      <style>{`
        @keyframes pulse { 0%,80%,100%{opacity:.2;transform:scale(.8)} 40%{opacity:1;transform:scale(1)} }
        textarea::placeholder { color: #334155; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #060d1a; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 3px; }
      `}</style>
    </div>
  );
}
